"""Create a reviewable visual-hull GLB from aligned transparent product views."""
import argparse
import hashlib
import json
import re
import struct
from pathlib import Path

import numpy as np
from PIL import Image


def read_view(path, size):
    with Image.open(path) as image:
        rgba = image.convert("RGBA")
        alpha = rgba.getchannel("A")
        bounds = alpha.point(lambda a: 255 if a >= 128 else 0).getbbox()
        if not bounds or alpha.getextrema()[0] == 255:
            raise ValueError(f"{path.name}: use a PNG with an isolated product and a transparent background")
        return np.array(rgba.crop(bounds).resize(size, Image.Resampling.LANCZOS))


def surface(field, step):
    # Each exposed voxel side contributes one quad. Shared corners are smoothed
    # before generating vertex normals to reduce sampling stairs.
    corner_ids, vertices, triangles = {}, [], []
    for axis in range(3):
        u, v = (axis + 1) % 3, (axis + 2) % 3
        for facing in (-1, 1):
            neighbor = np.roll(field, -facing, axis=axis)
            outside = [slice(None)] * 3
            outside[axis] = -1 if facing > 0 else 0
            neighbor[tuple(outside)] = False
            for point in np.argwhere(field & ~neighbor):
                ring = []
                for du, dv in [(0, 0), (1, 0), (1, 1), (0, 1)]:
                    q = point.copy()
                    q[axis] += facing > 0
                    q[u] += du
                    q[v] += dv
                    ref = tuple(int(i) for i in q)
                    if ref not in corner_ids:
                        corner_ids[ref] = len(vertices)
                        vertices.append(ref)
                    ring.append(corner_ids[ref])
                a, b, c, d = ring if facing > 0 else ring[::-1]
                triangles.extend([(a, b, c), (a, c, d)])
    faces = np.array(triangles, dtype=np.uint32)
    positions = np.array(vertices, dtype=np.float32)
    neighbors = [set() for _ in positions]
    for face in faces:
        a, b, c = map(int, face)
        neighbors[a].update((b, c))
        neighbors[b].update((a, c))
        neighbors[c].update((a, b))
    smooth = np.array([positions[i] * .55 + positions[sorted(ring)].mean(axis=0) * .45
                       for i, ring in enumerate(neighbors)], dtype=np.float32)
    normals = np.zeros_like(smooth)
    n = np.cross(smooth[faces[:, 1]] - smooth[faces[:, 0]], smooth[faces[:, 2]] - smooth[faces[:, 0]])
    for column in range(3):
        np.add.at(normals, faces[:, column], n)
    normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-8)
    smooth[:, 0] -= field.shape[0] / 2
    smooth[:, 2] -= field.shape[2] / 2
    return smooth * step, normals, faces


def colors_for(points, normals, front, side, back, step):
    nx, nz, ny = front.shape[1], side.shape[1], front.shape[0]
    grid = points / step
    x = np.clip(np.floor(grid[:, 0] + nx / 2).astype(int), 0, nx - 1)
    y = np.clip(ny - 1 - np.floor(grid[:, 1]).astype(int), 0, ny - 1)
    z = np.clip(np.floor(grid[:, 2] + nz / 2).astype(int), 0, nz - 1)
    candidates = [front[y, x], side[y, z]]
    weights = [np.maximum(normals[:, 2], .07), np.abs(normals[:, 0]) + .07]
    if back is not None:
        candidates.append(back[y, nx - 1 - x])
        weights.append(np.maximum(-normals[:, 2], .07))
    else:
        weights[0] += np.maximum(-normals[:, 2], 0) * .5
    values = np.stack(candidates, axis=1).astype(np.float32) / 255
    weights = np.stack(weights, axis=1) * (values[:, :, 3] > .4)
    srgb = values[:, :, :3]
    linear = np.where(srgb < .04045, srgb / 12.92, ((srgb + .055) / 1.055) ** 2.4)
    total = weights.sum(axis=1, keepdims=True)
    base = (linear * weights[:, :, None]).sum(axis=1) / np.maximum(total, 1e-8)
    sample = front[front[:, :, 3] >= 128, :3].mean(axis=0) / 255
    return np.where(total > 0, base, ((sample + .055) / 1.055) ** 2.4).astype(np.float32)


def write_glb(path, positions, normals, colors, faces, name):
    chunks, views, accessors = [], [], []
    offset = 0
    for array, component, kind, target in [(positions, 5126, "VEC3", 34962), (normals, 5126, "VEC3", 34962),
                                           (colors, 5126, "VEC3", 34962), (faces.ravel(), 5125, "SCALAR", 34963)]:
        raw = array.astype("<f4" if component == 5126 else "<u4", copy=False).tobytes()
        view = len(views)
        views.append({"buffer": 0, "byteOffset": offset, "byteLength": len(raw), "target": target})
        accessors.append({"bufferView": view, "componentType": component, "count": len(array), "type": kind})
        chunks.append(raw)
        offset += len(raw)
    accessors[0] |= {"min": positions.min(axis=0).tolist(), "max": positions.max(axis=0).tolist()}
    doc = {"asset": {"version": "2.0", "generator": "Style Slot product draft"},
           "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"mesh": 0, "name": name}],
           "meshes": [{"primitives": [{"attributes": {"POSITION": 0, "NORMAL": 1, "COLOR_0": 2},
                                       "indices": 3, "material": 0}]}],
           "materials": [{"pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": .72}}],
           "accessors": accessors, "bufferViews": views, "buffers": [{"byteLength": offset}]}
    header = json.dumps(doc, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    binary = b"".join(chunks)
    path.write_bytes(struct.pack("<4sIII4s", b"glTF", 2, 28 + len(header) + len(binary), len(header), b"JSON")
                     + header + struct.pack("<I4s", len(binary), b"BIN\0") + binary)


def generate(args):
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,50}", args.sku):
        raise ValueError("SKU must use 1–50 letters, digits, underscores or hyphens")
    dims = np.asarray([args.width, args.height, args.depth], dtype=float)
    if not np.isfinite(dims).all() or np.any(dims <= 0):
        raise ValueError("Dimensions must be positive")
    step = dims.max() / args.resolution
    nx, ny, nz = np.maximum(3, np.ceil(dims / step)).astype(int)
    front, side = read_view(args.front, (nx, ny)), read_view(args.side, (nz, ny))
    back = read_view(args.back, (nx, ny)) if args.back else None
    front_shape, side_shape = front[:, :, 3] >= 128, side[:, :, 3] >= 128
    if back is not None:
        front_shape &= back[:, ::-1, 3] >= 128
    field = front_shape[::-1, :].T[:, :, None] & side_shape[::-1, :][None, :, :]
    if not field.any():
        raise ValueError("Product silhouettes do not intersect. Check that the photos share a vertical axis")
    positions, normals, faces = surface(field, step / 100)
    colors = colors_for(positions, normals, front, side, back, step / 100)
    args.output.mkdir(parents=True, exist_ok=True)
    asset = args.output / f"{args.sku}.glb"
    write_glb(asset, positions, normals, colors, faces, args.sku)
    views = {label: {"file": path.name, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()}
             for label, path in {"front": args.front, "side": args.side, "back": args.back}.items() if path}
    manifest = {"item_id": args.sku, "status": "draft", "asset": asset.name,
                "method": "aligned-silhouette visual hull", "dimensions_cm": dims.tolist(), "views": views,
                "triangles": len(faces), "review": ["front-side-back silhouette", "colors and details",
                                                    "dimensions", "attachment or garment fit"]}
    asset.with_suffix(".json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{asset}: {len(faces)} triangles; draft")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sku", required=True)
    for view in ["front", "side", "back"]:
        parser.add_argument("--" + view, type=Path, required=view != "back")
    for dimension in ["width", "height", "depth"]:
        parser.add_argument("--" + dimension, type=float, required=True, help="centimeters")
    parser.add_argument("--resolution", type=int, default=64, choices=range(24, 97), metavar="24–96")
    parser.add_argument("--output", type=Path, required=True)
    try:
        generate(parser.parse_args())
    except (OSError, ValueError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
