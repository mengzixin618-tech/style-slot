"""Prepare fixed profile hair mattes and targeted garment edge repairs."""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from publish_turntable_layers import MANIFEST, ROOT, TURN, read
from register_turntable_review import SOURCES

ROWS, COLS = np.indices((1536, 1024))
PROFILE_ANGLES = (90, 180, 270)
# Restrict hair to the visible hairstyle on the fixed model, away from skin and straps.
HAIR_GUIDES = {
    90: ((538, 173), (674, 173), (688, 394), (673, 469), (639, 483),
         (617, 466), (617, 413), (619, 356), (612, 315), (579, 267), (547, 248)),
    180: ((410, 173), (621, 173), (624, 259), (605, 332), (594, 397),
          (570, 450), (450, 443), (426, 381), (416, 326), (411, 261)),
    270: ((371, 173), (516, 173), (513, 247), (467, 269), (439, 298),
          (428, 349), (430, 398), (420, 429), (382, 429), (361, 398), (353, 310)),
}
GINGHAM_PROFILE = {
    90: {
        'rows': (230, 260, 295, 350, 382, 410, 460, 520, 580, 640, 690, 720, 745),
        'source_rows': (296, 332, 383, 447, 490, 525, 596, 678, 754, 833, 901, 937, 972),
        'centers': (579, 577, 581, 577, 567, 563, 566, 559, 551, 547, 536, 525, 520),
        'source_centers': (542, 546, 546, 554, 561, 562, 565, 555, 546, 529, 513, 504, 496),
        'outline': ((458,340),(558,307),(590,342),(643,365),(669,465),(650,569),
                    (631,660),(607,731),(630,800),(682,916),(636,929),(549,925),
                    (474,940),(340,955),(342,877),(371,702),(371,620),(353,567),
                    (350,519),(370,477),(398,431),(421,370)),
        'arm_rows': (399, 423, 508, 580, 644, 723),
        'arm_left': (531, 528, 529, 526, 514, 497),
        'arm_right': (617, 613, 599, 587, 574, 546),
    },
    270: {
        'rows': (233, 263, 310, 367, 398, 423, 470, 525, 580, 620, 669, 710, 735, 800),
        'source_rows': (305, 345, 411, 480, 519, 553, 610, 678, 746, 798, 860, 919, 959, 1047),
        'centers': (483, 456, 478, 473, 477, 478, 484, 486, 493, 500, 505, 515, 522, 530),
        'source_centers': (446, 437, 451, 430, 435, 436, 446, 457, 462, 470, 477, 483, 492, 510),
        'outline': ((426,319),(470,336),(529,352),(548,409),(586,486),(614,527),
                    (626,565),(617,634),(617,704),(624,797),(637,902),(636,936),
                    (527,950),(479,938),(441,923),(386,938),(335,938),(331,910),
                    (352,851),(378,791),(398,744),(384,664),(367,595),(346,533),
                    (346,455),(365,395),(407,358)),
        'arm_rows': (401, 424, 485, 525, 590, 650, 725),
        'arm_left': (423, 438, 448, 451, 459, 472, 495),
        'arm_right': (532, 524, 523, 520, 525, 534, 548),
    },
}


def region(points):
    mask = np.zeros(ROWS.shape, np.uint8)
    cv2.fillPoly(mask, [np.array(points, np.int32)], 1)
    return mask != 0


def clean_profile_skin(pixels, angle):
    """Recover the photographed skin edge from the opaque studio matte."""
    # The higher band follows the outside of the bare elbow. The second
    # band stops at the exposed waist, between the white tank and shorts.
    # Keep the white garments and the long hair outside these narrow bands.
    if angle == 90:
        edges = [
            (1, [449,465,482,507,535,554,574,582,589,598,612,624],
                [610,606,604,599,595,593,589,587,587,590,595,599]),
            (-1,[551,564,590,620,637],[442,445,445,441,441]),
        ]
    elif angle == 270:
        edges = [
            (-1,[478,500,530,552,579,592,607,627],[447,451,454,457,460,460,455,447]),
            (1,[544,560,585,612,633],[599,599,599,603,602]),
        ]
    else:
        return
    r,g,b = pixels[:,:,:3].astype(np.int16).transpose(2,0,1)
    solid_skin = (r-g>34) & (g-b>13) & (pixels[:,:,3]>145)
    for direction, rows, anchors in edges:
        for y in range(rows[0],rows[-1]+1):
            x = round(np.interp(y,rows,anchors))
            candidates = np.flatnonzero(solid_skin[y,x-8:x+9]) + x-8
            if not candidates.size:
                continue
            rim = candidates[-1] if direction>0 else candidates[0]
            sample = pixels[y,rim-2*direction,:3].astype(float)
            # Unmix the AA edge with the local skin chroma; the pale
            # donor studio has essentially zero red-to-blue contrast.
            cols = rim + direction*np.arange(-1,16)
            old = pixels[y,cols].astype(float)
            # A separate lock of hair can resume across a transparent gap.
            stop = np.flatnonzero((old[4:,3]<12) | ((old[4:,1]<125) & (old[4:,0]-old[4:,2]>42)))
            if stop.size:
                cols=cols[:4+stop[0]]
                old=old[:len(cols)]
            chroma = old[:,0]-old[:,2]
            alpha = np.clip((chroma-5)/max(1,sample[0]-sample[2]-5),0,1)
            alpha[3:] = 0
            blend = min(1,(y-rows[0])/5,(rows[-1]-y)/4)
            pixels[y,cols,3] = np.rint(old[:,3]*(1-blend+blend*alpha))
            pixels[y,cols,:3] = np.rint(old[:,:3]*(1-blend)+sample*blend)


def clean_sole_matte(pixels):
    """Separate the photographed bare heels and toes from their studio shadow."""
    foot = pixels[1410:]
    rgb = foot[:,:,:3].astype(np.int16)
    alpha = foot[:,:,3]
    warm = ((rgb[:,:,0]-rgb[:,:,1]>25)&(rgb[:,:,0]-rgb[:,:,2]>39)&(alpha>110))
    dist, labels = cv2.distanceTransformWithLabels(np.uint8(~warm),cv2.DIST_L2,5,
                                                    labelType=cv2.DIST_LABEL_PIXEL)
    if not np.any(warm):
        return
    reference = rgb[warm][labels-1]
    chroma = rgb[:,:,0]-rgb[:,:,2]
    ref_chroma = reference[:,:,0]-reference[:,:,2]
    matte = np.clip((chroma-16)/np.maximum(1,ref_chroma-16),0,1)*np.clip(2.1-dist,0,1)
    exterior = (~warm)&(alpha>0)
    fade = np.clip(np.arange(len(foot))[:,None]/7,0,1)
    alpha[exterior] = np.rint((alpha*(1-fade+fade*matte))[exterior])
    foot[exterior,:3] = reference[exterior]


def hair_layers(angle, pixels):
    clean_profile_skin(pixels, angle)
    clean_sole_matte(pixels)
    rgb = pixels[:, :, :3]
    r, g, b = rgb.astype(np.int16).transpose(2, 0, 1)
    a = pixels[:, :, 3]
    guide = region(HAIR_GUIDES[angle])
    dark = guide & (a > 155) & (r < 180) & (g < 138) & (b < 116) & (r-b > 18)
    hair = cv2.morphologyEx(np.uint8(dark), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    outlines, _ = cv2.findContours(hair, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    cv2.drawContours(hair, [line for line in outlines if cv2.contourArea(line) > 12],
                     -1, 1, cv2.FILLED)
    hair = hair != 0
    # Upper-arm shadows can match the hue of brown hair. Limit the matte to
    # the photographed inside edge of the locks as they cross each shoulder.
    if angle == 270:
        seam = np.interp(ROWS, [240,259,276,290,310,329,350,370,390,399,408,418,427],
                         [494,476,452,442,431,424,420,417,417,420,422,418,419])
        hair &= (ROWS < 240) | (COLS <= seam)
    elif angle == 90:
        seam = np.interp(ROWS, [295,310,330,352,380,399,419,430,447],
                         [616,628,632,634,635,633,627,622,614])
        hair &= (ROWS < 295) | (ROWS > 448) | (COLS >= seam)
    distance, labels = cv2.distanceTransformWithLabels(
        np.uint8(~hair), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    edge = cv2.distanceTransform(np.uint8(a > 48), cv2.DIST_L2, 5)
    # Remove pale backdrop caught at the exterior alpha edge while retaining real highlights.
    backdrop = guide & (a > 0) & (edge < 8) & ~hair & (r > 151) & (r-b < 36) & (distance < 14)
    rgb[backdrop] = rgb[hair][labels[backdrop] - 1]
    a[backdrop] = np.uint8(a[backdrop] * np.clip((2.5-distance[backdrop])/1.8, 0, 1))

    if angle == 180:
        # The base cutout included two small transparency holes inside the white tank.
        tank = region(((406,400),(427,395),(444,401),(465,427),(582,427),(599,396),
                       (617,394),(625,442),(612,466),(410,466)))
        fabric = tank & (a > 246) & (r > 168) & (np.abs(r-b) < 18)
        holes = tank & (a < 246) & ~hair
        copy_nearest(pixels, holes, fabric, 25)

    foreground = np.zeros_like(pixels)
    foreground[:, :, :3] = rgb
    matte = cv2.GaussianBlur(np.uint8(hair)*255, (3, 3), .55)
    if angle == 180:
        # The rear curls were photographed against the white tank. Unmix
        # that matte at fine tips, preserving adjacent strands and highlights.
        core = hair & (((g<108) & (r-b>43)) | (g<66))
        proximity = cv2.distanceTransform(np.uint8(~core),cv2.DIST_L2,5)
        richness = np.clip((216-g.astype(float))/143,0,1)
        softness = np.clip((14-proximity)/9,0,1)
        depth = cv2.distanceTransform(np.uint8(hair),cv2.DIST_L2,5)
        edge = guide & (ROWS>269) & (matte>0) & (depth<18)
        coverage = richness*softness
        coverage = np.minimum(coverage,matte/255.)
        color = (rgb.astype(float)-(1-coverage[:,:,None])*[224,218,218])/np.maximum(.05,coverage[:,:,None])
        matte[edge] = np.uint8(255*coverage[edge])
        foreground[edge,:3] = np.uint8(np.clip(color[edge],0,255))
    foreground[:, :, 3] = np.where(a >= 251, matte, 0)
    if angle in (90,270):
        separate_hanging_curls(pixels,foreground,angle)
    return pixels, foreground


def separate_hanging_curls(base, foreground, angle):
    """Unmix studio seen between the hanging locks outside the shoulder."""
    if angle==90:
        inner = np.interp(ROWS,[320,350,390,420,440,455],[674,664,648,638,626,620])
        exterior = (ROWS>320) & (ROWS<485) & (COLS>inner) & (COLS<695)
    else:
        inner = np.interp(ROWS,[317,352,378,407,425],[378,396,407,415,416])
        exterior = (ROWS>317) & (ROWS<431) & (COLS<inner) & (COLS>348)
    rgb=base[:,:,:3].astype(np.float32)
    r,g,b=rgb.transpose(2,0,1)
    hair=(r-b>34) & (g<123) & (b<100) & (base[:,:,3]>180)
    distance,labels=cv2.distanceTransformWithLabels(
        np.uint8(~hair),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
    on_lock=exterior & (base[:,:,3]>0) & (distance<18)
    cloth_free=rgb[on_lock]
    nearby=rgb[hair][labels[on_lock]-1]
    # The source was photographed against a warm off-white backdrop.
    # Use adjacent real strands to recover both coverage and edge color.
    studio=np.array([239,230,225],np.float32)
    direction=studio-nearby
    weight=np.sum((studio-cloth_free)*direction,axis=1)/np.maximum(1,np.sum(direction**2,axis=1))
    weight=np.clip((weight-.065)/.935,0,1)
    alpha=base[on_lock,3]*weight
    ink=(cloth_free-(1-weight[:,None])*studio)/np.maximum(.04,weight[:,None])
    foreground[on_lock,:3]=np.uint8(np.clip(ink,0,255))
    foreground[on_lock,3]=np.uint8(np.rint(alpha))
    # This fringe is painted once, even when the room is empty. An opaque
    # duplicate on the body would bring the source background back.
    base[on_lock,3]=0


def copy_nearest(pixels, target, fabric, max_distance):
    distance, labels = cv2.distanceTransformWithLabels(
        np.uint8(~fabric), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    target = target & (distance < max_distance)
    pixels[target] = pixels[fabric][labels[target] - 1]


def crop_image(pixels, path):
    image = Image.fromarray(pixels)
    x, y, right, bottom = image.getbbox()
    image.crop((x, y, right, bottom)).save(path, lossless=True, method=6)
    return [x, y, right-x, bottom-y]


def gingham_profile(angle, base):
    spec = GINGHAM_PROFILE[angle]
    photo = np.array(Image.open(SOURCES / f'top8-profile-{angle:03}-worn.webp').convert('RGB'))
    guide = np.zeros(photo.shape[:2], np.uint8)
    cv2.fillPoly(guide, [np.array(spec['outline'], np.int32)], 1)
    r, g, b = photo.astype(np.int16).transpose(2, 0, 1)
    grey = cv2.cvtColor(photo, cv2.COLOR_RGB2GRAY)
    yarn = cv2.erode(grey, np.ones((9, 9), np.uint8)) < 142
    studio = np.median(photo[:, 45:145], axis=1)
    contrast = np.max(np.abs(photo-studio[:, None, :]), axis=2)
    candidate = (guide != 0) & (r-g < 17) & (g-b < 12) & (r-b < 28) & yarn & (contrast > 17)
    weave = cv2.morphologyEx(np.uint8(candidate), cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
    weave[guide == 0] = 0
    _, components, stats, _ = cv2.connectedComponentsWithStats(weave)
    keep = np.isin(components, np.flatnonzero(stats[1:, cv2.CC_STAT_AREA] > 350) + 1)
    layers = np.dstack((photo, cv2.GaussianBlur(np.uint8(keep)*255, (3, 3), .55)))
    centers = np.interp(ROWS, spec['rows'], spec['centers'])
    source_centers = np.interp(ROWS, spec['rows'], spec['source_centers'])
    map_x = np.float32((COLS-centers)*photo.shape[1]/734 + source_centers)
    map_y = np.float32(np.interp(ROWS, spec['rows'], spec['source_rows']))
    layer = cv2.remap(layers, map_x, map_y, cv2.INTER_LINEAR)
    layer = fit_gingham_chest(angle, layer, base)
    active = (ROWS >= spec['rows'][0]) & (ROWS <= spec['rows'][-1])
    br, bg, bb = base[:, :, :3].astype(np.int16).transpose(2, 0, 1)
    skin = (br > 130) & (br-bg > 21) & (bg-bb > 9) & (base[:, :, 3] > 185)
    hand = active & skin & (ROWS >= spec['arm_rows'][0])
    hand &= COLS > np.interp(ROWS, spec['arm_rows'], spec['arm_left'])
    hand &= COLS < np.interp(ROWS, spec['arm_rows'], spec['arm_right'])
    layer[~active | hand] = 0
    # Fill the narrow antialiased tank seam only where the new shirt covers it.
    tank = (ROWS > 261) & (ROWS < 543) & (base[:, :, 3] > 230)
    tank &= (br > 164) & (br-bb < 23) & (np.abs(bg-bb) < 18) & (layer[:, :, 3] < 120)
    fabric = (layer[:, :, 3] > 236) & (layer[:, :, :3].max(axis=2) < 211)
    copy_nearest(layer, tank & ~hand, fabric, 9)
    # The edge of the copied short sleeve must meet the fixed shoulder.
    shoulder = skin & (ROWS > 292) & (ROWS < (376 if angle == 90 else 386))
    shoulder &= (COLS > 538) if angle == 90 else (COLS < 451)
    copy_nearest(layer, shoulder & (layer[:, :, 3] < 100), fabric, 18)
    return fit_gingham_arm(layer, angle)


def fit_gingham_arm(layer, angle):
    """Register the rear shirt panel to the near forearm of the fixed body."""
    # Source coordinates follow the photographed inner cloth edge; destination
    # coordinates follow the fixed arm. Continue the shift through the hem
    # without dragging its lower corner up when the panel leaves the scanline.
    if angle == 90:
        rows = [555,574,585,597,609,621,633,645,657,669,681,693,705,718]
        source = [592,588,586,584,584,583,582,581,578,575,571,567,563,559]
        arm = [592,589,587,585,581,578,575,572,569,565,561,557,553,549]
        direction = 1
    else:
        rows = [452,467,480,495,512,529,545,562,580,599,616,633,649,665,681,697,710,726]
        source = [441,444,443,443,444,445,448,453,456,459,462,464,467,471,476,485,491,497]
        arm = [441,444,447,450,452,454,456,458,460,462,464,467,471,476,482,488,493,498]
        direction = -1
    target = np.interp(ROWS,rows,arm)
    source_edge = np.interp(ROWS,rows,source)
    outside = (COLS-target)*direction
    weight = np.clip((50-outside)/42,0,1)
    shift = (source_edge-target)*weight
    mx = np.float32(COLS + shift)
    section = (ROWS>=rows[0]) & (ROWS<=rows[-1]) & (outside>=-15) & (outside<=50)
    # Interpolate premultiplied RGB, so transparent texels can't leave a
    # light or dark outline after moving a high-contrast woven edge.
    rgba = layer.astype(np.float32)
    rgba[:,:,:3] *= rgba[:,:,3:4]/255
    moved = cv2.remap(rgba,mx,np.float32(ROWS),cv2.INTER_LINEAR)
    moved[:,:,:3] *= 255/np.maximum(1,moved[:,:,3:4])
    layer[section] = np.uint8(np.clip(np.rint(moved[section]),0,255))
    # Continue the front panel up to the other side of the elbow. The
    # original skin mask mistook the bare abdomen for part of the forearm.
    if angle==90:
        rows=[478,495,510,524,537,544,552,566,581,600]
        arm=[526,527,529,532,535,537,536,531,526,521]
    else:
        rows=[478,496,511,524,535,544,555,565,580,599]
        arm=[522,522,521,518,515,515,516,519,523,527]
    complete_gingham_at_elbow(layer, rows, arm, direction)
    # Follow the actual continuous stitched hem, including its light checks.
    if angle==90:
        hems=[([434,444,456,466,479,490,502],[723,724,724,723,720,717,712]),
              ([550,572,594,610,627,646,651],[698,696,696,698,701,703,703])]
        seam=np.interp(ROWS,[449,457,465,474,481,493,500],[616,613,611,608,606,602,600])
        neck=(ROWS>=449)&(ROWS<=500)&(COLS>seam)
        layer[neck,3]=np.uint8(layer[neck,3]*np.clip(seam[neck]+1-COLS[neck],0,1))
    else:
        hems=[([410,417,430,444,458,475,493],[715,720,721,720,716,712,710]),
              ([546,561,579,590,603,609],[718,721,724,723,722,721])]
    for cols,heights in hems:
        edge=np.interp(COLS,cols,heights)
        below=(COLS>=cols[0]) & (COLS<=cols[-1]) & (ROWS>edge)
        layer[below,3]=np.uint8(layer[below,3]*np.clip(edge[below]+1.2-ROWS[below],0,1))
    return layer


def complete_gingham_at_elbow(layer, anchors, contour, direction):
    """Continue the photographed check repeat across the small tank seam."""
    ys = np.arange(anchors[0], anchors[-1] + 1)
    edge = np.interp(ys, anchors, contour)
    gray = cv2.cvtColor(layer, cv2.COLOR_RGBA2GRAY).astype(float)
    columns = np.arange(layer.shape[1])
    # Find the same phase of the weave a few checks inside the front
    # panel. Its pitch varies with perspective along the curved seam.
    lags = np.arange(13, 22.1, .25)
    errors = np.empty((len(ys), len(lags)), np.float32)
    for j, y in enumerate(ys):
        xs = edge[j] - direction * np.arange(15, 42)
        target = np.interp(xs, columns, gray[y])
        samples = np.interp(xs[:,None] - direction*lags, columns, gray[y])
        errors[j] = np.mean(np.abs(samples-target[:,None]),axis=0)
    errors = cv2.GaussianBlur(errors, (1,17), 3.5)
    shifts = lags[np.argmin(errors, axis=1)]
    for j, y in enumerate(ys):
        xs = np.arange(int(edge[j])-16, int(edge[j])+17)
        inside = (edge[j]-xs)*direction
        weight = np.clip((14-inside)/5,0,1)
        weight *= np.clip((y-ys[0])/8,0,1)*np.clip((ys[-1]-y)/8,0,1)
        # Beyond the traced arm boundary the fixed skin remains visible.
        fill = (inside>=-.5) & (weight>0)
        line = layer[y]
        for channel in range(3):
            textile = np.interp(xs[fill]-direction*shifts[j],columns,line[:,channel])
            blend = weight[fill]
            line[xs[fill],channel] = np.rint(textile*blend + line[xs[fill],channel]*(1-blend))
        alpha = 255*np.clip(inside+.7,0,1)
        line[xs,3] = np.rint(line[xs,3]*(1-weight)+alpha*weight)


def fit_gingham_chest(angle, layer, base):
    # Align the chest contour by pulling the woven panel as a unit around the sleeve seam.
    direction = -1 if angle == 90 else 1
    front = np.min if direction < 0 else np.max
    outside = 1024 if direction < 0 else -1
    subject = front(np.where(base[:, :, 3] > 190, COLS, outside), axis=1)
    fabric = front(np.where(layer[:, :, 3] > 192, COLS, outside), axis=1)
    room = np.clip(direction*(subject-fabric), 0, 32).astype(np.float32)
    room = cv2.GaussianBlur(room[:, None], (1, 23), 5.0)[:, 0]
    taper = np.clip((ROWS-269)/48, 0, 1) * np.clip((556-ROWS)/42, 0, 1)
    pivot = 532 if angle == 90 else 518
    leverage = np.clip(direction*(COLS-pivot)/np.maximum(36, np.abs(subject-pivot))[:, None], 0, 1)
    mx = np.float32(COLS - direction*room[:, None]*taper*leverage)
    return cv2.remap(layer, mx, np.float32(ROWS), cv2.INTER_LINEAR)


def stage_hair(output):
    results = {}
    for angle in PROFILE_ANGLES:
        file = f'base-{angle:03}.webp'
        base, hair = hair_layers(angle, np.array(Image.open(TURN / file).convert('RGBA')))
        Image.fromarray(base).save(output / f'base-edge-{angle:03}.webp', lossless=True, method=6)
        name = f'hair-edge-{angle:03}.webp'
        results[angle] = {'file': name, 'rect': crop_image(hair, output / name)}
    (output / 'hair.json').write_text(json.dumps(results, indent=2), encoding='utf-8')


def stage_gingham(output):
    records = {}
    hair_records = json.loads((output / 'hair.json').read_text())
    for angle in GINGHAM_PROFILE:
        base = np.array(Image.open(output / f'base-edge-{angle:03}.webp').convert('RGBA'))
        pixels = gingham_profile(angle, base)
        name = f'top8-edge-{angle:03}.webp'
        records[angle] = {'file': f'reviewed/{name}', 'rect': crop_image(pixels, output / name)}
        composite = Image.new('RGBA', (1024, 1536), (221, 215, 209, 255))
        composite.alpha_composite(Image.fromarray(base))
        composite.alpha_composite(Image.fromarray(pixels))
        with Image.open(output / f'hair-edge-{angle:03}.webp') as hair:
            composite.alpha_composite(hair, tuple(hair_records[str(angle)]['rect'][:2]))
        composite.crop((278,185,745,850)).convert('RGB').save(output / f'top8-check-{angle:03}.jpg', quality=94)
    (output / 'top8.json').write_text(json.dumps({'top8': records}, indent=2), encoding='utf-8')


def repair_upper_edges(key, angle, layer, base):
    red, green, blue = layer[:, :, :3].astype(np.int16).transpose(2, 0, 1)
    br, bg, bb = base[:, :, :3].astype(np.int16).transpose(2, 0, 1)
    opaque = layer[:, :, 3] > 225
    light_base = (br > 155) & (br-bb < 25) & (np.abs(bg-bb) < 20) & (base[:, :, 3] > 115)

    if key == 'top1':
        # The white stripe trailing behind the shoulder is from the donor's hair.
        seam = np.interp(ROWS, [406, 418, 426, 445, 456], [422, 418, 411, 409, 407])
        fringe = (ROWS > 405) & (ROWS < 463) & (COLS < seam + 1)
        layer[fringe,3] = np.uint8(layer[fringe,3] * np.clip(COLS[fringe]-seam[fringe]+1,0,1))
    elif key == 'dress11':
        # Real feathers begin at the neckline and don't extend behind the fixed hair.
        edge = np.interp(ROWS, [365, 397, 438, 465, 495], [407, 410, 411, 415, 425])
        layer[(ROWS > 365) & (ROWS < 501) & (COLS < edge)] = 0
        cuff = (ROWS > 767) & (ROWS < 820) & (COLS > 510) & (COLS < 576)
        copy_nearest(layer, cuff & light_base & ~opaque, opaque, 15)
    elif key == 'top9':
        left, right = (562, 597) if angle == 90 else (455, 500)
        cuff = (ROWS > 714) & (ROWS < 777) & (COLS > left) & (COLS < right)
        copy_nearest(layer, cuff & light_base & ~opaque, opaque, 13)
    elif key == 'dress2':
        left, right = (457, 539) if angle == 90 else (491, 540)
        cuff = (ROWS > 742) & (ROWS < 817) & (COLS > left) & (COLS < right)
        knit = opaque & (red < 104) & (green > red-8)
        copy_nearest(layer, cuff & light_base & ~opaque, knit, 18)
        hem = (ROWS > 847) & (layer[:, :, 3] > 0)
        near_edge = cv2.distanceTransform(np.uint8(opaque), cv2.DIST_L2, 5) < 3
        fringe = (red > 101) & (np.abs(red-blue) < 27)
        layer[hem & near_edge & fringe] = 0
    elif key == 'dress13':
        cloth = (red-green > 29) & (blue > green*.73)
        wrists = (ROWS > 731) & (ROWS < 923) & ((COLS < 352) | (COLS > 677))
        donor_skin = (green-blue > 13) & (red-green > 20)
        matte = (green > 91) & (red-green < 31)
        layer[wrists & ~cloth & (donor_skin | matte)] = 0
    return layer


def stage_upper_edges(output, source_manifest):
    manifest = read(source_manifest)
    fixes = {'top1': (270,), 'dress11': (270,), 'top9': (90, 270),
             'dress2': (90, 270), 'dress13': (180,)}
    records = {}
    for key, angles in fixes.items():
        records[key] = {}
        for angle in angles:
            position = manifest['angles'].index(angle)
            layers = [layer for layer in manifest['layers'] if layer.get('when') == key
                      and layer['frames'][position] and layer.get('slot') != 'under-top']
            original, = layers
            layer = Image.new('RGBA', tuple(manifest['size']))
            with Image.open(TURN / original['frames'][position]) as plate:
                layer.alpha_composite(plate, tuple(original['rects'][position][:2]))
            with Image.open(output / f'base-edge-{angle:03}.webp') as photo:
                base = np.array(photo.convert('RGBA'))
            result = repair_upper_edges(key, angle, np.array(layer), base)
            name = f'{key}-edge-{angle:03}.webp'
            records[key][angle] = {'file': f'reviewed/{name}', 'rect': crop_image(result, output / name)}
    (output / 'upper.json').write_text(json.dumps(records, indent=2), encoding='utf-8')


def stage_feather_dress_front(output):
    items = read(ROOT / 'public/assets/items.json')['items']
    original = ROOT / 'public' / items['dress11']['src'].lstrip('/')
    base = np.array(Image.open(TURN.parent / 'base-model-cutout.webp').convert('RGBA'))
    dress = np.array(Image.open(original).convert('RGBA'))
    br, bg, bb = base[:, :, :3].astype(np.int16).transpose(2, 0, 1)
    straps = (
        ((408,261),(439,259),(443,289),(460,334),(429,344),(410,322)),
        ((574,262),(613,267),(611,302),(619,341),(578,340),(576,324)),
    )
    pale = (br>150) & (br-bb<48) & (base[:, :, 3]>155)
    area = region(straps[0]) | region(straps[1])
    strap = area & pale
    mask = cv2.dilate(np.uint8(strap), np.ones((7,7),np.uint8)) & np.uint8(base[:,:,3]>225)
    rgb = np.ascontiguousarray(base[:,:,:3])
    skin = cv2.inpaint(rgb, mask, 6, cv2.INPAINT_TELEA)
    core = cv2.GaussianBlur(mask*255, (5,5), .85) > 0
    target = core & (dress[:,:,3]<245) & (base[:,:,3]>227)
    amount = dress[target,3].astype(float)[:,None] / 255
    dress[target,:3] = np.uint8(np.rint(dress[target,:3]*amount + skin[target]*(1-amount)))
    dress[target,3] = 255
    Image.fromarray(dress).save(output / 'dress11-front.png', optimize=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--source-manifest', type=Path, default=MANIFEST)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    stage_hair(args.output)
    stage_gingham(args.output)
    stage_upper_edges(args.output, args.source_manifest)
    stage_feather_dress_front(args.output)
