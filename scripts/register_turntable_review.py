"""Register reviewed 90°, 180° and 270° on-model references to movable layers.

Sources are three-panel try-on photographs in assets/fit-sources/turntable.
The reference panel coordinates are in a 320 × 640 crop. The transparent output
is registered to the same 1024 × 1536 canvas as the fixed angular base.
Run with an output directory and inspect the composite previews before using
the layer descriptors in the turntable manifest.
"""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCES = ROOT / 'assets/fit-sources/turntable'
BOARDS = ROOT / 'frontend/assets/ai-wardrobe/turntable-hd'
ANGLES = (90, 180, 270)
# Crop coordinates on the fixed base. Angle registration uses the same scale
# in both directions so a cuff, waistband or cap doesn't widen at the profile.
X, Y = np.meshgrid((np.arange(1024) - 128) / 2.4, np.arange(1536) / 2.4)

GUIDES = {
    'bottom11': (
        [[129,254],[201,250],[208,268],[216,294],[225,324],[239,363],
         [174,365],[113,368],[107,355],[121,309],[131,278]],
        [[109,246],[209,247],[220,279],[230,311],[240,352],
         [191,366],[119,368],[83,355],[91,321],[100,281]],
        [[132,250],[193,257],[196,285],[199,301],[209,326],[213,367],
         [162,368],[85,359],[98,329],[112,285],[124,267]],
    ),
    'dress4': (
        [[185,111],[202,115],[209,142],[211,172],[203,202],[190,236],
         [191,250],[204,272],[219,303],[216,333],[212,350],[128,354],
         [126,269],[120,238],[120,199],[114,172],[128,136],[155,115]],
        [[99,118],[219,115],[233,131],[247,167],[249,244],[253,327],
         [235,332],[228,294],[230,353],[92,354],[91,307],[87,328],
         [66,328],[76,225],[76,155],[85,129]],
        [[116,112],[150,111],[177,122],[195,146],[203,168],[202,206],
         [193,252],[195,276],[191,354],[113,356],[103,342],[97,316],
         [103,281],[117,249],[119,225],[105,191],[100,150]],
    ),
    'acc13': (
        [[109,50],[113,42],[126,38],[132,27],[137,8],[163,9],[193,17],
         [209,24],[216,36],[206,64],[196,65],[162,57],[141,53],[123,55]],
        [[123,31],[125,20],[140,10],[161,6],[185,12],[197,24],[197,37],
         [191,51],[171,61],[145,60],[128,51]],
        [[104,36],[119,23],[144,12],[172,7],[183,7],[192,30],[200,39],
         [213,46],[207,54],[181,54],[145,61],[117,66]],
    ),
    'acc9': (
        [[147,190],[146,179],[146,152],[150,138],[159,123],[171,116],
         [185,114],[197,123],[204,140],[212,163],[222,192],[228,208],
         [232,232],[226,249],[208,261],[184,262],[173,257],[176,235],
         [182,213],[185,194],[210,191],[205,168],[196,140],[190,124],
         [180,120],[166,123],[154,136],[149,156],[150,178],[152,188],
         [154,195],[150,219],[146,220]],
        [[202,185],[202,138],[201,119],[207,119],[212,143],[213,182],
         [220,194],[226,230],[225,245],[216,256],[201,254],[196,250],
         [199,224],[201,197]],
    ),
    'top10': (
        [[173,104],[193,104],[211,113],[225,132],[231,155],[231,183],
         [224,203],[214,220],[219,250],[226,274],[227,299],[184,304],
         [174,323],[140,317],[146,303],[126,305],[120,292],[124,226],
         [122,200],[125,161],[137,142],[151,121]],
        [[117,111],[202,111],[233,119],[244,135],[255,170],[260,239],
         [266,281],[264,319],[246,324],[235,311],[229,300],[88,301],
         [83,324],[62,324],[58,305],[67,261],[75,214],[81,166],[96,132]],
        [[131,104],[150,105],[168,110],[180,126],[188,145],[198,165],
         [203,190],[202,225],[203,270],[200,304],[168,302],[171,317],
         [139,325],[132,301],[96,300],[92,286],[101,253],[112,226],
         [114,214],[104,192],[101,153],[110,123]],
    ),
}


def warp(photo, alpha, src_y, dst_y, corrections):
    """Warp between anatomical rows and move the released alpha with the pixels."""
    x = X + np.interp(Y, dst_y, corrections)
    y = np.interp(Y, dst_y, src_y)
    affine = (X < 0) | (X >= 320) | (Y < dst_y[0]) | (Y > dst_y[-1])
    scale = photo.shape[1] / 320
    plane = np.dstack((photo, alpha))
    layer = cv2.remap(plane, np.float32(x * scale), np.float32(y * scale), cv2.INTER_LINEAR)
    layer[affine] = 0
    return layer


def outline_mask(key, view, shape, scale):
    mask = np.zeros(shape, np.uint8)
    cv2.fillPoly(mask, [np.int32(np.array(GUIDES[key][view]) * scale)], 1)
    return mask > 0


def fill_foundation(layer, base, rows, max_gap):
    r, g, b = base[:, :, :3].astype(np.int16).transpose(2, 0, 1)
    bright = (r < b+18) & (g < b+15) & (r > 146) & (base[:, :, 3] > 230)
    fabric = layer[:, :, 3] > 170
    distance, labels = cv2.distanceTransformWithLabels(
        np.uint8(~fabric), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    holes = bright & rows & ~fabric & (distance < max_gap)
    layer[holes] = layer[fabric][labels[holes] - 1]


def cover_rear_hair_seam(layer, base, fabric=None):
    """Cover the old tank outside the fixed hairline, including its light edge."""
    r, g, b = base[:, :, :3].astype(np.int16).transpose(2, 0, 1)
    area = (X > 113) & (X < 207) & (Y > 109) & (Y < 200) & (base[:, :, 3] > 235)
    hair = (r < 121) & (g < 96) & (b < 81)
    for y in np.flatnonzero(area.any(axis=1)):
        row = layer[y]
        textile = fabric[y] if fabric is not None else np.ones(row.shape[0],bool)
        usable = np.flatnonzero((row[:, 3] > 170) & ~hair[y] & textile)
        gap = np.flatnonzero(area[y] & ~hair[y] & ((row[:, 3] < 190) | ~textile))
        if not usable.size or not gap.size:
            continue
        indices = np.abs(gap[:, None] - usable).argmin(axis=1)
        row[gap] = row[usable[indices]]


def extract(key, photo, base, view):
    scale = photo.shape[1] / 320
    y, x = np.indices(photo.shape[:2], dtype=np.float32) / scale
    r, g, b = photo.astype(np.int16).transpose(2, 0, 1)
    red = (r-g > 24) & (b >= g*.83) & (g < r*.70)
    if key == 'acc13':
        keep = outline_mask(key, view, r.shape, scale) & (r < 70) & (r-g < 18)
        src_y = [4, 16, 45, 67]
        dst_y = [5, 14, 42, 60]
        corrections = ([-5]*4, [0]*4, [5]*4)[view]
    elif key == 'acc9':
        keep = outline_mask(key, view, r.shape, scale) & (r-g < 28) & (g-b < 25)
        if view == 1:
            # The reference's rear panel put the bag on the opposite shoulder.
            # Reflect only this nearly symmetrical bag, retaining the rear pose.
            photo = photo[:, ::-1].copy()
            keep = keep[:, ::-1].copy()
        src_y = [113, 121, 181, 209, 260, 268]
        dst_y = [111, 118, 174, 202, 249, 260]
        corrections = ([-4, -4, -3, -2, -1, -1], [1, 1, 1, 1, 1, 1])[view]
    elif key == 'top6':
        keep = red & (y > 101) & (y < 370) & (x > 50) & (x < 274)
        if view == 0:
            # This profile shows the opposite side from the original tie.
            keep &= ~((y >= 267) & (x < 127))
        src_y = [101, 118, 177, 254, 334, 366]
        dst_y = [104, 120, 177, 254, 333, 351]
        corrections = ([3, 1, -3, -3, 1, 0], [0]*6, [-3, -5, -6, -5, 0, 0])[view]
    elif key == 'bottom11':
        keep = outline_mask(key, view, r.shape, scale) & (b > r-3) & (b > g+1) & (b > 158)
        src_y = [245, 254, 304, 345, 365, 373]
        dst_y = [242, 250, 305, 346, 370, 378]
        corrections = ([1, 1, -1, 0, 0, 0], [0]*6, [-1, -1, -1, 0, 0, 0])[view]
    elif key == 'top10':
        ochre = (r > 135) & (g > 75) & (r-g > 22) & (b < g*.65)
        zone = outline_mask(key, view, r.shape, scale)
        field = ((red & (r < 165) & (g < .61*r)) | ochre) & zone
        kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (3, round(24 * scale)))
        close = cv2.morphologyEx(np.uint8(field), cv2.MORPH_CLOSE, kernel) > 0
        pale = (r > 180) & (r-g < 44) & (g-b > 5)
        keep = zone & (field | (close & pale))
        src_y = [91, 118, 183, 256, 299, 320, 326]
        dst_y = [99, 111, 177, 250, 325, 333, 341]
        corrections = ([6, 6, 0, 0, 1, 1, 1], [0]*7, [-4, -5, 1, 1, -2, -2, -2])[view]
    else:
        # Blank/white stripes between two red stripes belong to the dress.
        close = cv2.getStructuringElement(cv2.MORPH_RECT, (3, round(34 * scale)))
        fabric = cv2.morphologyEx(np.uint8(red), cv2.MORPH_CLOSE, close)
        white = (r > 165) & (r-g < 26) & (g-b < 22)
        shoulder = (view == 1) & (y > 122) & (y < 138)
        keep = outline_mask(key, view, r.shape, scale) & (red | (((fabric > 0) | shoulder) & white))
        src_y = [108, 121, 177, 254, 326, 332, 356]
        dst_y = [106, 121, 177, 254, 330, 339, 375]
        corrections = ([1, 1, -3, -3, 0, 0, 0], [0]*7, [-4, -4, -6, -4, 0, 0, 0])[view]
    alpha = cv2.GaussianBlur(np.uint8(keep) * 255, (3, 3), .55)
    layer = warp(photo, alpha, src_y, dst_y, corrections)
    r, g, b = base[:, :, :3].astype(np.int16).transpose(2, 0, 1)
    skin = (r-g > 23) & (g-b > 9) & (base[:, :, 3] > 130)
    if key == 'acc13':
        return layer
    if key == 'acc9':
        arm = ((X > 151) & (X < 185) & (Y > 140), (X < 121) & (Y > 145))[view]
        layer[arm & skin & (Y > 169)] = 0
        if view == 0:
            # The near arm covers the return strand below the shoulder. The
            # tiny silver fragment visible in the reference belongs behind it.
            layer[(X < 167) & (Y > 146)] = 0
    elif key == 'bottom11':
        fill_foundation(layer, base, (Y > 247) & (Y < 336), 19)
        waist = (258 - (X-132)*.13, Y*0 + 251, 251 + (X-126)*.13)[view]
        band = (Y >= waist) & (Y < 278) & (base[:, :, 3] > 235)
        present = layer[:, :, 3] > 170
        distance, labels = cv2.distanceTransformWithLabels(
            np.uint8(~present), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
        band &= ~present & (distance < 22)
        layer[band] = layer[present][labels[band] - 1]
        layer[Y < waist] = 0
        # The foreground arm/hand stays in front of the skirt as it turns.
        arm = ((X > 134) & (X < 176), (X < 94) | (X > 223), (X > 147) & (X < 183))[view]
        layer[arm & skin & (Y < 365)] = 0
    else:
        fill_foundation(layer, base, (Y > 124) & (Y < (305 if key=='top10' else 333)), 27)
        if view == 1:
            r0,g0,b0=layer[:,:,:3].astype(np.int16).transpose(2,0,1)
            cloth=(r0-g0>30)&(g0<r0*.56)&(b0>=g0*.86)
            if key=='dress4':
                cloth|=(r0>172)&(r0-g0<18)&(g0-b0<13)
            cover_rear_hair_seam(layer, base, fabric=cloth if key in {'dress4','top6'} else None)
        # Keep fixed hair and fingers where the edit shifted them slightly.
        fingers = ((X > 131) & (X < 170), (X < 93) | (X > 224), (X > 149) & (X < 184))[view]
        wrist = (332, 329, 331)[view]
        layer[fingers & skin & (Y >= wrist) & (Y < 366)] = 0
        hair = (r < 112) & (g < 91) & (b < 80) & (base[:, :, 3] > 130)
        layer[hair & (Y < 201)] = 0
    return layer


def register(key, output):
    source = Image.open(SOURCES / (key + '-worn.webp')).convert('RGB')
    frame_width = source.width // 3
    frames = []
    for view, angle in enumerate(ANGLES):
        if key == 'acc9' and angle == 270:
            continue
        path = BOARDS / f'base-{angle:03}.webp'
        base = Image.open(path).convert('RGBA')
        panel = source.crop((view * frame_width, 0, (view + 1) * frame_width, source.height))
        panel = panel.resize((640, 1280), Image.Resampling.LANCZOS)
        layer = Image.fromarray(extract(key, np.asarray(panel), np.asarray(base), view))
        bounds = layer.getbbox()
        if not bounds:
            raise ValueError(f'{key} at {angle}° has an empty garment')
        filename = f'{key}-{angle:03}.webp'
        crop = layer.crop(bounds)
        crop.save(output / filename, lossless=True, method=6)
        preview = Image.new('RGBA', base.size, (230, 227, 222, 255))
        preview.alpha_composite(base)
        preview.alpha_composite(layer)
        preview.thumbnail((400, 600), Image.Resampling.LANCZOS)
        preview.convert('RGB').save(output / f'{key}-{angle:03}-check.jpg', quality=94)
        frames.append({'angle': angle, 'file': filename,
                       'rect': [*bounds[:2], *crop.size]})
        if key in {'top6', 'dress4'}:
            # This cardigan is buttoned in the reviewed sides and rear. The
            # inner knit shows only below the cardigan hem and at the cuffs.
            hem = (726, 706, 702)[view]
            lower = layer.crop((bounds[0], hem, bounds[2], bounds[3]))
            lower_bounds = lower.getbbox()
            if lower_bounds is None:
                raise ValueError(f'{key} at {angle}° has no visible hem')
            lower = lower.crop(lower_bounds)
            lower_name = f'{key}-under-top15-{angle:03}.webp'
            lower.save(output / lower_name, lossless=True, method=6)
            frames[-1]['underTop15'] = {
                'file': lower_name,
                'rect': [bounds[0] + lower_bounds[0], hem + lower_bounds[1], *lower.size],
            }
    return frames


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('items', nargs='+', choices=('top6', 'bottom11', 'dress4', 'acc13', 'acc9', 'top10'))
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    print(json.dumps({key: register(key, args.output) for key in args.items}, indent=2))
