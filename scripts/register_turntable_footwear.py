"""Extract and register reviewed three-panel footwear art to the same base pose."""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


ROOT = Path(__file__).resolve().parents[1]
HD = ROOT / "frontend/assets/ai-wardrobe/turntable-hd"
SRC = ROOT / "assets/fit-sources/turntable"
OUT = ROOT / "output/turntable-footwear"
ANGLES = (90, 180, 270)
SIZE = (1024, 1536)
SHOE_KEYS = {"shoes0", "shoes1", "shoes3", "shoes6", "shoes7", "shoes9", "shoes13", "shoes15", "shoes16"}
SOCK_KEYS = {"socks0", "socks3", "socks6", "socks7", "socks10", "socks12", "socks14", "socks15"}
# Preserve the registered crop bounds for plates already referenced in the atlas.
EXISTING_RECTS = {
    ("socks3", 90): (402, 1206, 643, 1512),
    ("socks3", 180): (367, 1221, 657, 1512),
    ("socks3", 270): (415, 1232, 638, 1512),
    ("socks6", 90): (402, 1284, 624, 1512),
    ("socks6", 180): (376, 1274, 649, 1512),
    ("socks6", 270): (420, 1271, 638, 1512),
    ("socks12", 90): (398, 1266, 628, 1511),
    ("socks12", 180): (374, 1264, 651, 1511),
    ("socks12", 270): (416, 1266, 642, 1511),
    ("shoes0", 180): (376, 1427, 648, 1512),
    ("shoes1", 180): (376, 1411, 648, 1512),
    ("shoes3", 90): (399, 1390, 635, 1512),
    ("shoes9", 180): (376, 1438, 647, 1512),
    ("shoes15", 90): (395, 1417, 630, 1512),
    ("shoes15", 180): (369, 1420, 653, 1512),
    ("shoes15", 270): (415, 1417, 657, 1512),
    ("shoes16", 180): (376, 1422, 648, 1512),
}
REAR_HEEL_FIT = {
    "shoes0": ((2, .12), (-10, .15)),
    "shoes1": ((-1, .04), (-7, .12)),
    "shoes9": ((0, .17), (-7, .18)),
    "shoes15": ((0, 0), (-6, .085)),
    "shoes16": ((3, .13), (-11, .13)),
}
CORK = {
    90: [[(299, 977), (308, 980), (319, 979), (328, 976), (329, 988),
          (326, 990), (307, 992), (288, 991)]],
    180: [
        [(167, 971), (182, 971), (187, 978), (193, 983), (202, 985), (213, 984),
         (222, 981), (225, 974), (228, 976), (227, 992), (222, 998), (195, 999),
         (182, 992), (172, 983)],
        [(282, 977), (288, 980), (298, 985), (308, 986), (320, 983), (330, 979),
         (340, 971), (346, 972), (345, 980), (335, 990), (322, 998), (298, 999),
         (287, 996), (283, 991)],
    ],
    270: [[(184, 977), (191, 980), (203, 979), (215, 975), (227, 990),
           (202, 992), (187, 990), (184, 988)]],
}


def extent(mask, row, half):
    if half is None:
        lo, hi = 0, len(mask[row])
    else:
        middle = len(mask[row]) // 2
        lo, hi = (0, middle) if half == 0 else (middle, len(mask[row]))
    seen = np.flatnonzero(mask[row, lo:hi]) + lo
    return (int(seen[0]), int(seen[-1])) if len(seen) >= 3 else None


def spans(mask, row, half):
    values = [bounds for i in range(max(0, row - 4), min(len(mask), row + 5))
              if (bounds := extent(mask, i, half))]
    return np.median(values, axis=0) if values else None


def rail_profile(mask, half, first, last, radius):
    points = [(row, *bounds) for row in range(max(0, first), min(last, len(mask)))
              if (bounds := extent(mask, row, half))]
    if not points:
        raise ValueError("Missing profile for sock registration")
    anchors = np.asarray(points).T
    rows = np.arange(anchors[0, 0], anchors[0, -1]+1, dtype=float)
    weights = np.hanning(2*radius+1)
    weights /= weights.sum()
    contours = []
    for bound in anchors[1:]:
        values = np.interp(rows, anchors[0], bound)
        contours.append(np.convolve(np.pad(values, radius, mode="edge"), weights, mode="valid"))
    return rows, contours


def profile_at(profile, row):
    rows, bounds = profile
    return [np.interp(row, rows, edge) for edge in bounds]


def fill_mask(candidate, smooth=.55, enclosed=True):
    image = Image.fromarray(candidate.astype(np.uint8)*255, "L")
    image = image.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))
    if not enclosed:
        return image.filter(ImageFilter.GaussianBlur(smooth))
    border = Image.new("L", (image.width + 2, image.height + 2))
    border.paste(image, (1, 1))
    ImageDraw.floodfill(border, (0, 0), 127)
    filled = Image.fromarray(np.uint8(np.asarray(border)[1:-1, 1:-1] != 127) * 255, "L")
    return filled.filter(ImageFilter.GaussianBlur(smooth))


def remove_noise(alpha, halves):
    """Keep each substantial component connected to the sole of a foot."""
    m = np.asarray(alpha) > 100
    chosen = np.zeros_like(m)
    h, w = m.shape
    for half in halves:
        bounds = (0, w) if half is None else ((0, w//2) if half == 0 else (w//2, w))
        rows, cols = np.nonzero(m[:, bounds[0]:bounds[1]])
        if not len(rows):
            raise ValueError(f"Missing product silhouette in panel half {half}")
        bottom = int(np.percentile(rows, 97))
        seeds = [(int(y), int(x + bounds[0])) for y, x in zip(rows, cols) if y >= bottom - 2]
        stack = seeds[:]
        while stack:
            y, x = stack.pop()
            if chosen[y, x] or not m[y, x]:
                continue
            chosen[y, x] = True
            if x > bounds[0]:
                stack.append((y, x-1))
            if x + 1 < bounds[1]:
                stack.append((y, x+1))
            if y:
                stack.append((y-1, x))
            if y + 1 < h:
                stack.append((y+1, x))
        if np.count_nonzero(chosen[:, bounds[0]:bounds[1]]) < 350:
            raise ValueError("The largest connected product is too small to review")
    kernel = Image.fromarray(np.uint8(chosen)*255).filter(ImageFilter.MaxFilter(3))
    return Image.fromarray(np.minimum(np.asarray(kernel), np.asarray(alpha)), "L")


def trim_cuff_fringes(alpha, halves):
    # A narrow highlight on the source model can extend beyond the knit cuff.
    # Begin the matte at the first substantial cuff row.
    matte = np.array(alpha)
    for half in halves:
        middle = matte.shape[1] // 2
        x0, x1 = ((0, matte.shape[1]) if half is None else
                  (0, middle) if half == 0 else (middle, matte.shape[1]))
        counts = np.count_nonzero(matte[:, x0:x1] > 140, axis=1)
        rows = np.flatnonzero(counts)
        if not len(rows):
            continue
        threshold = max(14, .58 * np.percentile(counts[rows[:95]], 75))
        stable = np.flatnonzero((counts[:-2] >= threshold) & (counts[1:-1] >= threshold)
                                & (counts[2:] >= threshold))
        if len(stable):
            matte[:max(0,stable[0]-3), x0:x1] = 0
    return matte


def threshold(panel, key, angle, halves):
    rgb = np.array(panel)
    red, green, blue = rgb.astype(float).transpose(2, 0, 1)
    row = np.linspace(0, 1024, panel.height, endpoint=False)[:, None]
    if key == "socks12":
        candidate = (row > 812) & (red < 119) & (green < 107) & (blue < 111)
    elif key == "shoes13":
        yellow = ((red-green > 10) & (green-blue > 25) &
                  (green-blue > (red-green) * 1.10) & (red > 110))
        sole = (row > 949) & (red < 157) & (red-blue > 24) & (green > blue + 10)
        candidate = (row > 906) & (yellow | sole)
        mask = Image.new("L", panel.size)
        draw = ImageDraw.Draw(mask)
        for polygon in CORK[angle]:
            draw.polygon([(round(x * panel.width / 512), round(y * panel.height / 1024))
                          for x, y in polygon], fill=255)
        cork = (red-blue > 18) & (green-blue > 5) & (red < 208)
        candidate |= (np.asarray(mask) > 0) & cork
    elif key == "shoes1":
        patent = (red < 151) & (green < 148) & (blue < 148)
        welt = (row > 951) & (row < 994) & (red < 201) & (green < 158) & (red-blue > 22)
        candidate = (row > 907) & (patent | welt)
    elif key == "shoes16":
        upper = (red < 188) & (red-green > 27) & (green < red * .76) & (blue < 137)
        if angle == 180:
            upper &= (green-blue) < .39*(red-green)+1
        sole = (row > 954) & (red < 114) & (green < 111) & (blue < 106)
        candidate = (row > 907) & (upper | sole)
    elif key in {"shoes0", "shoes3", "shoes9"}:
        # Matte black or espresso leather, including their dark straps.
        candidate = (row > 900) & (red < 156) & (green < 137) & (blue < 138)
    elif key == "shoes6":
        canvas = (red > 146) & (red-green > 1) & (red-green < 43) & (green-blue > 4)
        cork = (row > 958) & (red < 201) & (green < 172) & (red-blue > 24)
        sole = (row > 946) & (red < 151) & (green < 131) & (blue < 130)
        candidate = (row > 909) & (canvas | cork | sole)
    elif key == "shoes7":
        suede = (red < 184) & (green < 158) & (blue < 145) & (red-green < 60)
        candidate = (row > 906) & suede
    elif key == "shoes15":
        weave = (blue-green > -1) & (blue-red > 2) & (green-red > -6)
        if angle == 180:
            highlights = (red > 162) & (green-red < 10) & (red-blue < 10) & (green-blue < 2)
        else:
            highlights = (red > 162) & (green-red < 12) & (red-blue < 10) & (green-blue < 8)
        sole = (red < 154) & (green < 163) & (blue < 181) & (row > 946)
        candidate = (row > 907) & (weave | highlights | sole)
    elif key in SOCK_KEYS:
        dark = (red < 132) & (green < 132) & (blue < 136)
        neutral = (green - red <= 6) & (red - green < 23) & (green - blue < 18)
        pale = (green - red <= 11) & (red - green < 25) & (green - blue < 22)
        crimson = (red > green + 28) & (green-blue < 24)
        yellow = (green-blue > 31) & (green-blue > 1.25*(red-green)) & (red > 105)
        pink = (red > green+13) & (blue > green-10)
        grass = (green > red+10) & (green > blue+9) & (green < 175)
        denim = (blue > red+9) & (blue > green+5)
        if key == "socks0":
            yarn, cuff = pink | (neutral & (red > 153)), 780
        elif key == "socks3":
            yarn, cuff = dark | neutral | crimson | yellow, 770
        elif key == "socks6":
            yarn, cuff = neutral | dark, 780
        elif key == "socks7":
            yarn, cuff = denim | dark, 878
        elif key == "socks10":
            yarn, cuff = pale | crimson | denim, 770
        elif key == "socks14":
            yarn, cuff = pale | grass | yellow, 770
        else:
            yarn, cuff = pale | grass | crimson, 770
        candidate = (row > cuff) & yarn
    else:
        raise ValueError(f"Add and visually review a color profile for {key}")
    if key not in {"shoes1", "shoes13", "shoes16", "socks12"}:
        cutoff = 6 if key in {"shoes15", "socks10", "socks14", "socks15"} else 14
        candidate &= color_foreground(rgb, cutoff=cutoff)
    alpha = remove_noise(fill_mask(candidate, enclosed=key not in {"shoes3", "shoes9", "shoes15"}), halves)
    if key in {"socks3", "socks6", "socks10", "socks14", "socks15"}:
        return trim_cuff_fringes(alpha, halves), rgb
    return np.array(alpha), rgb


def color_foreground(rgb, cutoff=32):
    edge = np.concatenate((rgb[:, :60], rgb[:, -60:]), axis=1)
    background = np.median(edge, axis=1)
    distance = np.abs(rgb.astype(float) - background[:, None]).max(axis=2)
    return distance > cutoff


def ground(alpha, half):
    width = alpha.shape[1]
    w0, w1 = (0, width) if half is None else (0, width//2) if half == 0 else (width//2, width)
    rows, _ = np.nonzero(alpha[:, w0:w1] > 128)
    return int(rows.max())


def source_columns(source_mask, model_mask, yshift, scale, half):
    src_row = round((1372 - yshift) / scale)
    source = spans(source_mask, src_row, half)
    target = spans(model_mask, 1372, half)
    if source is None or target is None:
        raise ValueError("Missing calf alignment reference")
    return target.mean() - source.mean() * scale


def remap_row(row, positions):
    positions = np.clip(positions, 0, len(row)-1)
    column = positions.astype(int)
    amount = (positions - column)[:, None]
    source = row.astype(float)
    source[:, :3] *= source[:, 3:4]/255
    values = source[column]*(1-amount)+source[np.minimum(column+1,len(row)-1)]*amount
    values[:, :3] = np.minimum(255, np.divide(values[:, :3]*255, values[:, 3:4],
                                             out=np.zeros_like(values[:, :3]), where=values[:, 3:4]>1))
    return np.uint8(values+.49)


def fit_straight_heel(fitted, key, half):
    # Preserve the straight rear edge from the original camera shot. Move it
    # toward the target heel gradually above the tread.
    # A row-by-row fit to the bare toes produces a spur at the inner heel.
    shift, growth = REAR_HEEL_FIT[key][half]
    if not (shift or growth):
        return fitted
    pixels = np.array(fitted)
    pivot = (425, 593)[half]
    x = np.arange(pixels.shape[1], dtype=float)
    for y in range(1446, 1512):
        t = min(1, (y-1446)/37)
        blend = t*t*(3-2*t)
        source_x = pivot+(x-pivot-shift*blend)/(1+growth*blend)
        pixels[y] = remap_row(pixels[y], source_x)
    return Image.fromarray(pixels, "RGBA")


def fit_outsole(fitted, bare, half):
    """Keep the lower outsole over the canonical foot and a thin sock."""
    pixels = np.array(fitted)
    body = np.asarray(bare, dtype=float)
    skin = (body[:, :, 3] > 135) & (body[:, :, 0] - body[:, :, 2] > 17)
    shoe = pixels[:, :, 3] > 105
    for y in range(1472, 1509):
        actual = extent(shoe, y, half)
        body_line = spans(skin, min(1504, y), half)
        if actual is None or body_line is None or actual[1] - actual[0] < 30:
            continue
        left, right = actual
        body_left, body_right = body_line
        strength = min(1., (y - 1472)/16, (1513-y)/8)
        new_left = left + (min(left,body_left-6) - left) * strength
        new_right = right + (max(right,body_right+6) - right) * strength
        start = max(0,int(new_left)-4)
        end = min(pixels.shape[1],int(new_right)+5)
        raw = (np.arange(start,end)-new_left) * (right-left) / (new_right-new_left) + left
        pixels[y, start:end] = remap_row(pixels[y], raw)
    return Image.fromarray(pixels, "RGBA")


def register(panel, key, angle, base):
    """Use measured calf anchors for shoes and follow the leg rails for socks."""
    halves = (0, 1) if angle == 180 else (None,)
    alpha, rgb = threshold(panel, key, angle, halves)
    foreground = color_foreground(rgb)
    base_mask = np.asarray(base)[:, :, 3] > 105
    scale = SIZE[1] / panel.height
    image = Image.fromarray(np.dstack((rgb, alpha)), "RGBA")
    overlay = Image.new("RGBA", SIZE)
    width = SIZE[0]
    for half in halves:
        ground_y = ground(alpha, half)
        yshift = 1508 - scale * ground_y
        source_split = panel.width / 2
        target_split = SIZE[0] // 2
        left, right = ((0, width) if half is None else
                       (0, target_split) if half == 0 else (target_split, width))
        if key in SHOE_KEYS:
            xshift = source_columns(foreground, base_mask, yshift, scale, half)
            if key == "shoes13":
                xshift += {90: 2, 180: 0, 270: -2}[angle]
            half_image = image.copy()
            if half == 0:
                half_image.paste(0, (round(source_split), 0, panel.width, panel.height))
            elif half == 1:
                half_image.paste(0, (0, 0, round(source_split), panel.height))
            fitted = half_image.transform(SIZE, Image.Transform.AFFINE,
                                          (1/scale, 0, -xshift/scale, 0, 1/scale, -yshift/scale),
                                          Image.Resampling.BICUBIC)
            if angle == 180 and key in REAR_HEEL_FIT:
                fitted = fit_straight_heel(fitted, key, half)
            elif angle == 180 or (key == "shoes3" and angle == 90):
                fitted = fit_outsole(fitted, base, half)
            overlay.alpha_composite(fitted)
            continue

        # Fitted socks must enclose the base-foot silhouette at the ankle and toe.
        data = np.asarray(image, dtype=float)
        data[:, :, :3] *= data[:, :, 3:4] / 255.
        blend = np.zeros((SIZE[1], width, 4), dtype=np.uint8)
        source_first = np.where(alpha > 100)[0].min() - 4
        source_rails = rail_profile(alpha > 85, half, source_first, ground_y+1, 5)
        target_rails = rail_profile(base_mask, half, 1170, 1500, 8)
        y0 = max(0, int(source_first*scale + yshift))
        for y in range(y0, min(SIZE[1], 1511)):
            sy = (y-yshift)/scale
            if not 0 <= sy < panel.height-1:
                continue
            st, en = profile_at(source_rails, sy)
            dl, dr = profile_at(target_rails, y)
            drift = np.clip(1-(1507-y)/14,0,1)
            src_width = (en-st) * scale
            base_width = dr-dl
            mid = (dl+dr) / 2
            fit_width = min(max(src_width*.80, base_width + 10), src_width*1.45)
            fit_width = (1-drift)*fit_width + drift*max(base_width, src_width)
            if y < y0+13:
                strength = max(.35, (y-y0)/13)
                fit_width = src_width*(1-strength)+strength*fit_width
            start = max(left, int(mid-fit_width/2)-8)
            stop = min(right, int(mid+fit_width/2)+9)
            if start >= stop:
                continue
            x = st+(np.arange(start,stop)-(mid-fit_width/2))*(en-st)/fit_width
            x = np.clip(x, 0 if half is None or half == 0 else source_split,
                        panel.width-1 if half is None or half == 1 else source_split-1.0001)
            floor = x.astype(int)
            frac = (x-floor)[:, None]
            source_rgb = data[int(sy)]*(1-sy%1)+data[int(sy)+1]*(sy%1)
            color = source_rgb[floor]*(1-frac)+source_rgb[np.minimum(panel.width-1,floor+1)]*frac
            color[:, :3] = np.minimum(255, np.divide(color[:, :3]*255, color[:, 3:4],
                                                   out=np.zeros_like(color[:, :3]), where=color[:, 3:4] > 1))
            blend[y, start:stop] = np.uint8(color+.49)
        overlay.alpha_composite(Image.fromarray(blend))
    if key in SOCK_KEYS:
        # Confine the toe and heel fabric to the same footprint as the shoe
        # stack. Registration can otherwise flare at the final few rows when
        # the front of the foot turns out or off the ground.
        red, green, blue, alpha = np.asarray(base, dtype=float).transpose(2,0,1)
        skin = Image.fromarray(np.uint8((alpha > 135) & (red - blue > 17)) * 255, "L")
        cushion = skin.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(.75))
        sole_alpha = np.asarray(cushion, dtype=float) / 255
        coverage = np.asarray(overlay.getchannel("A").filter(ImageFilter.GaussianBlur(.78)), dtype=float)
        blend = np.clip((np.arange(SIZE[1])[:, None] - 1435) / 18, 0, 1)
        coverage *= 1 - blend + blend * sole_alpha
        overlay.putalpha(Image.fromarray(np.uint8(coverage+.49), "L"))
    if key=="shoes16" and angle==180:
        overlay=clean_ballet_heel(overlay)
    return overlay


def clean_ballet_heel(layer):
    """Trace the red binding of each heel where it touches the reference ankle."""
    data=np.array(layer)
    for lo,hi in ((392,465),(561,631)):
        collar=data[1424:1470,lo:hi]
        r,g,b=collar[:,:,:3].astype(np.int16).transpose(2,0,1)
        dyed=(r-g>24)&(g-b<9)&(g<101)&(collar[:,:,3]>155)
        cols=np.flatnonzero(dyed.any(axis=0))
        trace=np.interp(np.arange(hi-lo),cols,np.argmax(dyed[:,cols],axis=0))
        windows=np.lib.stride_tricks.sliding_window_view(np.pad(trace,2,mode="edge"),5)
        edge=np.convolve(np.pad(np.median(windows,axis=1),2,mode="edge"),
                         [1/16,4/16,6/16,4/16,1/16],mode="valid")
        for col,top in enumerate(edge):
            depth=np.arange(len(collar))-top
            collar[:,col,3]=np.minimum(collar[:,col,3],np.rint(255*np.clip(depth+.6,0,1)))
            rim=(depth>=-.6)&(depth<2)&(collar[:,col,3]>0)
            collar[rim,col,:3]=collar[min(len(collar)-1,round(top)+2),col,:3]
    return Image.fromarray(data)


def closed_flat_eraser(layer, angle):
    """Hide bare toes and sock fabric below the rim of the registered red flat."""
    alpha = np.asarray(layer.getchannel('A'))
    y0 = np.flatnonzero(alpha.max(axis=1)>150)[0]
    # Below the deepest part of the opening only the shoe is visible. Read
    # the collar independently for each foot, excluding the fine bow loops.
    closed_row = {90:1469,180:1460,270:1474}[angle]
    first = np.full(SIZE[0],y0,dtype=float)
    for x in np.flatnonzero(alpha.max(axis=0)>150):
        runs = np.flatnonzero(np.diff(np.r_[False,alpha[y0:,x]>150,False]))
        for start,end in zip(runs[::2],runs[1::2]):
            if end-start>=6:
                first[x]=min(y0+start+3,closed_row)
                break
    x0,y1,x1,_=layer.getbbox()
    x0=max(0,x0-54)
    x1=min(SIZE[0],x1+54)
    y1=min(y1,y0)-1
    cols=first[x0:x1][None,:]
    coverage=np.clip(np.arange(y1,SIZE[1])[:,None]-cols+.65,0,1)
    plate=Image.new('RGBA',(x1-x0,SIZE[1]-y1))
    plate.putalpha(Image.fromarray(np.uint8(np.rint(coverage*255))))
    return plate,[x0,y1,plate.width,plate.height]


def build(key, source, output, publish=False):
    from footwear_mattes import CLASSIC, QUADS, SOURCES, quad_layers, studio_layers
    source = source or (SOURCES / f'{key}-views-worn.webp' if key in QUADS else SRC / f'{key}-worn.webp')
    atlas = Image.open(source).convert("RGB")
    quad = key in QUADS and abs(atlas.width/atlas.height - 512/304) < .02
    output.mkdir(parents=True, exist_ok=True)
    sheet = Image.new("RGB", (1020, 630), "#e6e3de")
    draw = ImageDraw.Draw(sheet)
    records = {}
    images = []
    for index, angle in enumerate(ANGLES):
        if quad:
            column, row = (index+1)%2, (index+1)//2
            panel = atlas.crop((column*atlas.width//2, row*atlas.height//2,
                                (column+1)*atlas.width//2, (row+1)*atlas.height//2))
        else:
            left, right = round(index*atlas.width/3), round((index+1)*atlas.width/3)
            panel = atlas.crop((left, 0, right, atlas.height))
        base = Image.open(HD / f"base-{angle:03}.webp").convert("RGBA")
        eraser = None
        if quad:
            layer, eraser = quad_layers(key, angle, source_path=source)
        elif key in CLASSIC:
            layer, eraser = studio_layers(panel,base,key,angle)
        else:
            layer = register(panel, key, angle, base)
        bounds = layer.getbbox()
        if not bounds or bounds[1] < 1085 or bounds[3] > 1520:
            raise ValueError(f"Suspicious garment bounds at {angle}: {bounds}")
        if not quad and key not in CLASSIC:
            bounds = EXISTING_RECTS.get((key,angle), bounds)
        crop = layer.crop(bounds)
        rect = [bounds[0], bounds[1], crop.width, crop.height]
        png_name = f"{key}-{angle:03}.png"
        webp_name = f"{key}-{angle:03}.webp"
        if eraser is not None:
            webp_name = f"{key}-fit2-{angle:03}.webp"
        if key=="shoes16" and angle==180:
            webp_name="shoes16-heel-180.webp"
        crop.save(output / png_name, optimize=True)
        records[str(angle)] = {"file": f"reviewed/{webp_name}", "rect": rect}
        images.append((crop, webp_name))
        if key=="shoes16" or eraser is not None:
            if key=="shoes16":
                eraser,eraser_rect=closed_flat_eraser(layer,angle)
                name=f"{key}-ground-{angle:03}.webp"
            else:
                x0,y0,x1,y1=eraser.getchannel('A').getbbox()
                x0,x1=max(256,x0),min(768,x1)
                eraser=eraser.crop((x0,y0,x1,y1))
                eraser_rect=[x0,y0,eraser.width,eraser.height]
                name=f"{key}-ground-fit2-{angle:03}.webp"
            records[str(angle)]=[{"file":f"reviewed/{name}","rect":eraser_rect,"slot":"shoe-ground"},
                                 records[str(angle)]]
            eraser.save(output/name,lossless=True)
            images.append((eraser,name))
            base.paste((0,0,0,0),tuple(eraser_rect[:2]),eraser.getchannel("A"))
        composite = Image.alpha_composite(base, layer)
        for y, frame in [(38, panel), (225, layer), (420, composite)]:
            area = (110, panel.height*0.78, panel.width-110, panel.height) if y == 38 else (240, 1170, 780, 1530)
            if y == 38 and quad:
                area = (0, panel.height*.4, panel.width, panel.height)
            patch = frame.crop(tuple(map(round,area)))
            patch.thumbnail((330, 184), Image.Resampling.LANCZOS)
            sheet.paste(patch,(index*340+(340-patch.width)//2,y),patch if patch.mode=="RGBA" else None)
        draw.text((index*340 + 7, 10), f"{key} / {angle} deg", fill="black")
    for text,y in [("generated source",27),("cut-out",214),("base + garment",409)]:
        draw.text((10,y),text,fill="black")
    sheet.save(output / f"{key}-review.jpg", quality=96)
    (output / f"{key}-rects.json").write_text(json.dumps(records, indent=2)+"\n", encoding="utf8")
    if publish:
        target = HD / "reviewed"
        target.mkdir(parents=True, exist_ok=True)
        for crop, name in images:
            crop.save(target / name, "WEBP", lossless=True, method=5)
    print(json.dumps(records))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("key", choices=sorted(SHOE_KEYS | SOCK_KEYS))
    parser.add_argument("source", nargs="?", type=Path, help="Defaults to the local worn source for the product")
    parser.add_argument("--output", type=Path, default=OUT)
    parser.add_argument("--publish", action="store_true", help="Save visually approved WebPs into the HD atlas")
    args = parser.parse_args()
    build(args.key, args.source, args.output, args.publish)
