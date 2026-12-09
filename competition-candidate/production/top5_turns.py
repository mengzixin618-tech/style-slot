"""Register the three Mist Blue Three-Square Ringer Tee photographs on the existing turntable."""
import hashlib

import numpy as np
from PIL import Image, ImageFilter

from prepare import PACK, SOURCE, TARGET


# Each row pairs four horizontal landmarks on the stage with their positions
# in the 1122 × 1402 photo. They follow the outline, cuff and arm occlusions.
REGISTRATION = {
    90: ("left", [
        (0, 437, [141, 152, 164, 171], [594, 601, 607, 615]),
        (40, 504, [82, 130, 178, 212], [489, 567, 645, 692]),
        (100, 592, [38, 112, 177, 215], [435, 541, 651, 712]),
        (160, 675, [10, 141, 174, 204], [394, 565, 635, 709]),
        (176, 702, [12, 120, 193, 207], [396, 538, 677, 705]),
        (213, 768, [14, 108, 184, 188], [399, 540, 665, 694]),
        (279, 905, [20, 117, 175, 179], [395, 545, 646, 668]),
        (322, 1001, [23, 106, 167, 174], [396, 520, 622, 679]),
        (375, 1116, [20, 94, 154, 196], [391, 498, 587, 715]),
    ], [0, 95, 155, 220], [371, 374, 373, 365],
       [390, 492, 585, 655, 717], [1113, 1118, 1118, 1111, 1100]),
    180: ("back", [
        (0, 458, [91, 111, 289, 305], [393, 410, 713, 732]),
        (40, 517, [22, 119, 286, 370], [270, 408, 707, 841]),
        (100, 613, [12, 134, 259, 385], [239, 442, 679, 877]),
        (158, 701, [2, 78, 319, 396], [211, 353, 768, 910]),
        (176, 750, [80, 140, 257, 320], [360, 466, 656, 761]),
        (280, 947, [94, 144, 249, 301], [369, 464, 647, 750]),
        (329, 1060, [84, 140, 259, 315], [333, 444, 676, 783]),
        (374, 1180, [65, 134, 260, 332], [299, 433, 682, 817]),
    ], [0, 64, 202, 333, 399], [363, 366, 374, 369, 365],
       [299, 375, 520, 652, 815], [1167, 1175, 1182, 1180, 1172]),
    270: ("right", [
        (0, 420, [58, 67, 77, 84], [491, 498, 505, 511]),
        (40, 487, [30, 65, 113, 140], [428, 486, 565, 607]),
        (100, 583, [14, 52, 118, 185], [400, 461, 568, 663]),
        (160, 668, [13, 50, 103, 216], [406, 465, 550, 712]),
        (176, 697, [5, 37, 106, 214], [411, 434, 566, 707]),
        (215, 764, [32, 40, 117, 210], [421, 442, 564, 708]),
        (280, 902, [48, 52, 112, 206], [448, 462, 560, 709]),
        (322, 999, [48, 55, 119, 204], [418, 477, 584, 707]),
        (378, 1120, [24, 66, 128, 206], [374, 510, 599, 708]),
    ], [0, 42, 128, 220], [367, 370, 376, 377],
       [374, 430, 510, 599, 707], [1112, 1116, 1119, 1119, 1120]),
}

# Landmarks along the near sleeve opening. Match the photographed stitching
# to the actor's exposed arm even where the two poses flex slightly differently.
CUFFS = {
    90: [([119, 130, 146, 158, 172, 184, 193], [176, 168, 163, 162, 163, 167, 170],
          [543, 551, 569, 589, 612, 637, 666], [693, 684, 675, 671, 672, 677, 688])],
    180: [([3, 22, 48, 77], [159, 163, 168, 173], [215, 250, 298, 350], [704, 719, 734, 742]),
          ([320, 344, 369, 395], [173, 169, 163, 158], [767, 807, 855, 905], [748, 741, 727, 704])],
    270: [([38, 50, 64, 77, 89, 102, 108], [176, 170, 166, 165, 167, 168, 173],
           [441, 456, 482, 509, 535, 554, 564], [689, 683, 675, 667, 668, 671, 677])],
}


def extract(original, photo, angle):
    label, rows, hem_x, hem_y, photo_hem_x, photo_hem_y = REGISTRATION[angle]
    if photo.size != (1122, 1402):
        raise ValueError(f"Unexpected size of the registered {label} photograph")
    rgb = np.asarray(photo.convert("RGB"))
    red, green, blue = rgb.astype(np.int16).transpose(2, 0, 1)
    cloth = (blue - red > 10) & (green - red > 7)
    # Extend jersey colors through donor-only hair and skin, then use the
    # stage's own arm and hair occlusions to determine actual visibility.
    sample = rgb.copy()
    photo_x = np.arange(photo.width)
    for row in range(rows[0][1], max(photo_hem_y) + 2):
        valid = np.flatnonzero(cloth[row])
        if valid.size < 2:
            sample[row] = sample[row - 1] if row > rows[0][1] else [177, 202, 210]
            continue
        for channel in range(3):
            sample[row, :, channel] = np.interp(photo_x, valid, rgb[row, valid, channel])

    original_mask = original.getchannel("A")
    alpha = np.array(original_mask)
    # The old matte has slits between its sleeves and torso that reveal skin
    # even inside the new shirt. Close them locally, preserving the outer arms.
    sealed = np.asarray(original_mask.filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.MinFilter(13)))
    regions = {
        90: [(72, 17, 184, 155)],
        180: [(37, 73, 98, 175), (304, 80, 354, 175), (268, 22, 300, 120)],
        270: [(40, 18, 155, 155)],
    }
    for left, top, right, bottom in regions[angle]:
        alpha[top:bottom, left:right] = sealed[top:bottom, left:right]
    height, width = alpha.shape
    x = np.arange(width, dtype=float)
    y = np.arange(height)
    dest_y, donor_y, dest_x, donor_x = zip(*rows)
    dest_cols = np.array([np.interp(y, dest_y, col) for col in zip(*dest_x)]).T
    photo_cols = np.array([np.interp(y, dest_y, col) for col in zip(*donor_x)]).T
    fabric_end = np.interp(x, hem_x, hem_y)
    pixels = np.zeros((height, width, 4), dtype=np.uint8)
    for row in y:
        # The old side sprite has a front knot. Follow the new straight hem
        # only in its region, retaining the hand/arm boundary on either side.
        if angle == 90 and row >= 320:
            edge = np.interp(row, [320, 374], [23, 20])
            alpha[row, :80] = np.rint(255 * np.clip(x[:80] - edge + 0.5, 0, 1))
        if angle == 270 and row >= 320:
            edge = np.interp(row, [320, 378], [204, 206])
            alpha[row, 142:] = np.rint(255 * np.clip(edge - x[142:] + 0.5, 0, 1))
        pixels[row, :, 3] = np.rint(alpha[row] * np.clip(fabric_end - row + 0.5, 0, 1))
        if not pixels[row, :, 3].any():
            continue
        sx = np.interp(x, dest_cols[row], photo_cols[row])
        sy = np.interp(row, dest_y, donor_y)
        for dest_cuff_x, dest_cuff_y, src_cuff_x, src_cuff_y in CUFFS[angle]:
            cuff_edge = np.interp(x, dest_cuff_x, dest_cuff_y)
            across = np.clip((x - dest_cuff_x[0] + 10) / 10, 0, 1) * np.clip((dest_cuff_x[-1] + 10 - x) / 10, 0, 1)
            near_cuff = np.clip(1 - abs(row - cuff_edge) / 32, 0, 1) * across
            cuff_correction = np.interp(sx, src_cuff_x, src_cuff_y) - np.interp(cuff_edge, dest_y, donor_y)
            sy = sy + near_cuff * (cuff_correction - 2)
        # Align the photographed hem and its stitching along the curved outline.
        mix = np.clip((row - 322) / (fabric_end - 322), 0, 1)
        mix = mix * mix * (3 - 2 * mix)
        correction = np.interp(sx, photo_hem_x, photo_hem_y) - np.interp(fabric_end, dest_y, donor_y)
        sy = np.clip(sy + mix * correction, rows[0][1], max(photo_hem_y))
        ix, iy = sx.astype(int), sy.astype(int)
        fx, fy = (sx - ix)[:, None], (sy - iy)[:, None]
        upper = sample[iy, ix] * (1 - fx) + sample[iy, ix + 1] * fx
        lower = sample[iy + 1, ix] * (1 - fx) + sample[iy + 1, ix + 1] * fx
        pixels[row, :, :3] = np.rint(upper * (1 - fy) + lower * fy)
    pixels[pixels[:, :, 3] == 0] = 0
    return pixels


def publish(rel, angle, offset):
    label = REGISTRATION[angle][0]
    master = PACK / "designs" / "top5" / f"{label}-on-model-master.png"
    with Image.open(SOURCE / rel) as original, Image.open(master) as photo:
        pixels = extract(original.convert("RGBA"), photo, angle)
        old_alpha = np.asarray(original.convert("RGBA"))[:, :, 3]
    target = TARGET / rel
    Image.fromarray(pixels).save(target, lossless=True, exact=True, method=6)
    with Image.open(target) as saved:
        np.testing.assert_array_equal(np.asarray(saved.convert("RGBA")), pixels)
    np.testing.assert_array_equal(old_alpha[176:320], pixels[176:320, :, 3])
    return dict(file=rel.as_posix(), angle=angle, offset=list(offset),
                size=list(pixels.shape[1::-1]), treatment="registered generated studio jersey",
                width_height_match=True, alpha_equal=False, unchanged_rows=[176,319],
                changed_alpha_pixels=int((old_alpha != pixels[:, :, 3]).sum()),
                sha256=hashlib.sha256(target.read_bytes()).hexdigest(),
                master=master.relative_to(PACK).as_posix(), master_sha256=hashlib.sha256(master.read_bytes()).hexdigest())
