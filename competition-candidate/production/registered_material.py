"""Register photo material to existing player layers without changing geometry."""
import argparse
from math import ceil, floor
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from PIL import Image, ImageFilter

from material_overlay import (
    APPROVED, BASELINE, LOCK_FILE, compensate_hoodie_translucence, encode, fabric_mask, layers, sha,
)
from prepare import PACK, SOURCE, TARGET, read, write

TREATMENT = "registered on-body photography, RGB only"


def load_layer(path):
    with Image.open(path) as image:
        return np.array(image.convert("RGBA"))


def radial_term(points, landmarks):
    delta = points[:, None] - landmarks
    distance_squared = np.sum(delta * delta, axis=2)
    return distance_squared * np.log(np.maximum(distance_squared, 1e-12))


def register(points, pairs, size):
    """Map game positions to the photo using a thin-plate spline."""
    if not pairs:
        return points
    pairs = np.asarray(pairs, dtype=np.float64).reshape(-1, 2, 2)
    scale = max(size)
    fixed, photo = (pairs[:, side] / scale for side in range(2))
    affine = np.column_stack((np.ones(len(fixed)), fixed))
    system = np.block([
        [radial_term(fixed, fixed), affine],
        [affine.T, np.zeros((3, 3))],
    ])
    weights = np.linalg.solve(system, np.vstack((photo, np.zeros((3, 2)))))
    normalized = points / scale
    local = radial_term(normalized, fixed) @ weights[:-3]
    return scale * (local + np.column_stack((np.ones(len(points)), normalized)) @ weights[-3:])


def sample(photo, x, y):
    """Sample photo RGB without nearest-neighbor steps along sewn edges."""
    x = x.clip(0, photo.shape[1] - 1)
    y = y.clip(0, photo.shape[0] - 1)
    left, top = x.astype(int), y.astype(int)
    right = np.minimum(left + 1, photo.shape[1] - 1)
    bottom = np.minimum(top + 1, photo.shape[0] - 1)
    fx, fy = (x - left)[:, None], (y - top)[:, None]
    upper = photo[top, left] * (1 - fx) + photo[top, right] * fx
    lower = photo[bottom, left] * (1 - fx) + photo[bottom, right] * fx
    return np.uint8(np.rint(upper * (1 - fy) + lower * fy))


def extend_material(photo, recipe):
    """Pad the photo's fabric across hair occlusions and beyond its silhouette."""
    red, green, blue = photo.astype(np.int16).transpose(2, 0, 1)
    y, x = np.indices(red.shape)
    family = recipe.get("fabric", "teal")
    if family == "tea brown":
        chroma = (red - green >= 20) & (green - blue >= 8) & (red < 186)
    elif family == "malt yellow":
        chroma = (red - green >= 11) & (red - green <= 57) & (green - blue >= 22)
        chroma |= (y >= recipe["binding_from"]) & (red < 175) & (red - green >= 24) & (green - blue >= 13)
    elif family == "berry pink":
        chroma = (red - green >= 17) & (blue - green >= 3)
    elif family == "pomelo coral":
        chroma = (red - green >= 24) & (green - blue >= 9) & (green - blue < .96 * (red - green)) & (red < 224)
    elif family == "grape purple":
        chroma = (blue - green >= 8) & (red - green >= 4) & (red < 210)
    elif family == "mint or cedar green":
        chroma = (green - red >= 7) & (green - blue >= 3)
    elif family == "amber brown":
        chroma = (red - green >= 22) & (red - green <= 83) & (green - blue >= .62 * (red - green))
        dark_rib=(red < 143) & (red - green >= 20) & (green - blue >= 9)
        chroma |= dark_rib & ((y > photo.shape[0] * .69) | (y < photo.shape[0] * .23))
    elif family == "oat yarn":
        chroma = (red - green >= 5) & (red - green <= 50) & (green - blue >= 9) & (red < 242)
    elif family == "peach yarn":
        chroma = (red - green >= 21) & (green - blue >= 7) & (green - blue < red - green) & (red < 237)
    elif family == "olive yarn":
        chroma = (green - red >= -4) & (green - blue >= 12) & (red < 233)
    elif family == "slate blue":
        chroma = (blue - red >= 5) & (blue - green >= 2) & (red < 202)
    elif family == "soft green":
        chroma = (green - red >= -3) & (green - blue >= 3) & (red < 218)
    elif family == "rose cloth":
        chroma = (red - green >= 15) & (blue - green >= -15) & (red < 242)
    elif family == "apricot material":
        chroma = (red - green >= 21) & (green - blue >= 4) & (green - blue <= .48 * (red - green)) & (red < 236)
    elif family == "blue green leather":
        chroma = (green - red >= 4) & (blue - red >= 3) & (np.abs(green - blue) < 33) & (red < 206)
    elif family == "warm neutral":
        chroma = (red - green >= 5) & (red - green <= 44) & (green - blue >= 5) & (red < 234)
    elif family == "red tea leather":
        chroma = (red - green >= 17) & (red - green <= 67) & (green - blue >= 3) & (red < 211)
    elif family == "teal":
        chroma = (green - red >= 7) & (blue - red >= 7) & (red < 140)
    else:
        raise ValueError(f"No donor fabric selection for {family}")
    if "material_from" in recipe:
        chroma &= y >= recipe["material_from"]
    if recipe.get("include_dark"):
        chroma |= (red + green + blue < 150) & (y >= recipe.get("material_from", 0))
    support = Image.fromarray(np.uint8(chroma) * 255)
    close = recipe.get("fill_stitches", 1)
    support = support.filter(ImageFilter.MaxFilter(close)).filter(ImageFilter.MinFilter(close))
    support = support.filter(ImageFilter.MinFilter(3))
    cloth = np.asarray(support).copy() != 0
    for left, top, right, bottom in recipe.get("photo_details", []):
        cloth |= (x >= left) & (x <= right) & (y >= top) & (y <= bottom)
    if not cloth.any():
        raise ValueError(f"Photograph has no eligible {family} fabric")
    output = photo.copy()
    invalid = ~cloth
    matte = Image.fromarray(np.uint8(cloth) * 255)
    premultiplied = Image.fromarray(np.where(cloth[:, :, None], photo, 0))
    # Use nearby fabric only. A row sampled across empty space can drag
    # highlights horizontally into the arm gaps or around the hood.
    for radius in (1.5, 3, 6, 12, 24, 48):
        blur = ImageFilter.GaussianBlur(radius)
        weight = np.asarray(matte.filter(blur))
        paint = invalid & (weight >= 24)
        numerator = np.asarray(premultiplied.filter(blur))[paint].astype(float)
        output[paint] = np.uint8(np.clip(np.rint(numerator * 255 / weight[paint, None]), 0, 255))
        invalid[paint] = False
    output[invalid] = np.rint(np.median(photo[cloth], axis=0)).astype(np.uint8)
    return output


def repaint(baseline, reference, key, angle, rect, slot, recipe, master):
    left, top, width, height = recipe["crop"]
    # The Medium reference comes from the game canvas. Its turntable
    # projects the registered layers around the horizontal center and floor.
    # The front paper doll supplies its own unprojected native layer pixels.
    scale = .94 if angle else 1
    dx, dy = (1 - scale) * 512, (1 - scale) * 1506
    x0, y0 = max(floor((left - dx) / scale), rect[0]), max(floor((top - dy) / scale), rect[1])
    x1 = min(ceil((left + width - dx) / scale), rect[0] + rect[2])
    y1 = min(ceil((top + height - dy) / scale), rect[1] + rect[3])
    if x0 >= x1 or y0 >= y1:
        raise ValueError(f"{key} {angle}: crop misses the runtime layer")
    crop = np.s_[y0 - rect[1]:y1 - rect[1], x0 - rect[0]:x1 - rect[0]]
    section = baseline[crop]
    y, x = np.mgrid[y0:y1, x0:x1]
    mask = fabric_mask(key, angle, section, reference[crop], x, y, slot)
    if slot == "under-top" and recipe.get("under_top"):
        mask = section[:, :, 3] > 0
    for first_x, first_y, last_x, last_y in recipe.get("preserve_rects", []):
        projected_x, projected_y = x * scale + dx, y * scale + dy
        keep = (projected_x >= first_x) & (projected_x <= last_x)
        keep &= (projected_y >= first_y) & (projected_y <= last_y)
        mask &= ~keep
    with Image.open(master) as image:
        if "photo_crop" in recipe:
            image = image.crop(recipe["photo_crop"])
        elif "panel" in recipe:
            col, row = recipe["panel"]
            photo_width, photo_height = image.size
            image = image.crop((col * photo_width // 2, row * photo_height // 2,
                                (col + 1) * photo_width // 2, (row + 1) * photo_height // 2))
        photo = np.asarray(image.convert("RGB").resize((width, height), Image.Resampling.LANCZOS))
    photo = extend_material(photo, recipe)
    points = np.column_stack((x[mask] * scale + dx - left, y[mask] * scale + dy - top))
    mapped_x, mapped_y = register(points, recipe.get("landmarks", []), (width, height)).T
    painted = section[:, :, :3].astype(np.float32)
    painted[mask] = sample(photo, mapped_x, mapped_y)
    if key == "top4" and angle != 0:
        painted = compensate_hoodie_translucence(painted, section, mask, x, y, angle)
    result = baseline.copy()
    result[crop][:, :, :3][mask] = np.rint(painted[mask]).astype(np.uint8)
    full_mask = np.zeros(baseline.shape[:2], dtype=bool)
    full_mask[crop] = mask
    return result, full_mask


def prepare_exports(key, angles, staging, locked):
    folder = PACK / "designs" / key
    recipes = read(folder / "material-registration.json")
    records = {entry["file"]: entry for entry in locked.get(key, [])}
    expected = set()
    updated_files = []
    completed_angles = set()
    for rel, angle, rect, slot in layers(key):
        name = rel.as_posix()
        expected.add(name)
        recipe = recipes.get(str(angle))
        selected = recipe and (not angles or angle in angles) and name in recipe.get("files", [name])
        protected = slot in {"groundSrc", "shoe-ground"} or (
            slot == "under-top" and not (recipe and recipe.get("under_top"))
        )
        if not selected and not protected:
            continue
        source = BASELINE / rel
        if not source.is_file():
            source.parent.mkdir(parents=True, exist_ok=True)
            source.write_bytes((TARGET / rel).read_bytes())
        export = staging / rel
        if protected:
            if name in records:
                continue
            export.parent.mkdir(parents=True, exist_ok=True)
            export.write_bytes(source.read_bytes())
            checksum = sha(source)
            records[name] = dict(file=name, angle=angle, rect=rect, offset=rect[:2], size=rect[2:],
                                 treatment="protected companion", width_height_match=True, alpha_equal=True,
                                 outside_fabric_equal=True, mask_pixels=0, changed_pixels=0,
                                 baseline_sha256=checksum, sha256=checksum)
            updated_files.append(rel)
            continue
        baseline = load_layer(source)
        old_path = SOURCE / rel
        reference = load_layer(old_path) if old_path.is_file() else baseline
        if reference.shape != baseline.shape:
            reference = baseline
        master = folder / recipe["photo"]
        updated, mask = repaint(baseline, reference, key, angle, rect, slot, recipe, master)
        encode(updated, export)
        checked = load_layer(export)
        assert checked.shape == baseline.shape == (rect[3], rect[2], 4), name
        assert np.array_equal(checked[:, :, 3], baseline[:, :, 3]), name
        assert np.array_equal(checked[~mask], baseline[~mask]), name
        changed = int(np.any(checked != baseline, axis=2).sum())
        assert changed, name
        records[name] = dict(
            file=name, angle=angle, rect=rect, offset=rect[:2], size=rect[2:],
            treatment=TREATMENT,
            registration=(folder / "material-registration.json").relative_to(PACK).as_posix(),
            master=master.relative_to(PACK).as_posix(), master_sha256=sha(master),
            width_height_match=True, alpha_equal=True, outside_fabric_equal=True,
            mask_pixels=int(mask.sum()), changed_pixels=changed,
            baseline_sha256=sha(source), sha256=sha(export),
        )
        updated_files.append(rel)
        completed_angles.add(angle)
        print(key, angle, changed, records[name]["sha256"], flush=True)
    if records.keys() != expected:
        raise ValueError(f"{key}: missing baseline exports for {expected - records.keys()}")
    if (set(angles) or {int(angle) for angle in recipes}) - completed_angles:
        raise ValueError(f"{key}: some requested angles had no registration")
    locked[key] = list(records.values())
    return updated_files


def publish(key, angles):
    locked = read(LOCK_FILE)
    with TemporaryDirectory(dir=LOCK_FILE.parent) as temporary:
        staging = Path(temporary)
        updated = prepare_exports(key, angles, staging, locked)
        lock = staging / LOCK_FILE.name
        write(lock, locked)
        for rel in updated:
            destination = APPROVED / rel
            destination.parent.mkdir(parents=True, exist_ok=True)
            (staging / rel).replace(destination)
        lock.replace(LOCK_FILE)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("key")
    parser.add_argument("angles", type=int, nargs="*")
    args = parser.parse_args()
    publish(args.key, args.angles)
