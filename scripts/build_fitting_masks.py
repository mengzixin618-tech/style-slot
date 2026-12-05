"""Generate the fitting room's label atlas from the front-facing catalogue photos.

Use the quantized ONNX export of Xenova/segformer_b2_clothes. The model itself
is only used at build time. The browser receives the indexed PNG.
"""

import argparse
import json
from pathlib import Path

import numpy as np
import onnxruntime
from PIL import Image


ASSETS = Path(__file__).resolve().parents[1] / "frontend" / "assets" / "ai-wardrobe"
COLUMNS = 10
TILE = (271, 362)
SIZE = (512, 512)


def build(model_path, output):
    catalog = json.loads((ASSETS / "catalog.json").read_text(encoding="utf-8"))
    looks = sorted(catalog["looks"], key=lambda look: int(look["id"][4:]))
    rows = (int(looks[-1]["id"][4:]) + COLUMNS - 1) // COLUMNS
    atlas = Image.new("L", (TILE[0] * COLUMNS, TILE[1] * rows))
    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads = 3
    session = onnxruntime.InferenceSession(str(model_path), options, providers=["CPUExecutionProvider"])
    input_name = session.get_inputs()[0].name
    mean = np.array([.485, .456, .406], dtype=np.float32)
    scale = np.array([.229, .224, .225], dtype=np.float32)

    for look in looks:
        look_id = look["id"]
        index = int(look_id[4:]) - 1
        with Image.open(ASSETS / f"{look_id}-0.webp") as photo:
            rgb = np.asarray(photo.convert("RGB").resize(SIZE, Image.Resampling.BILINEAR), dtype=np.float32)
        pixels = ((rgb / 255 - mean) / scale).transpose(2, 0, 1)[None]
        logits = session.run(None, {input_name: pixels})[0][0]
        scores = np.stack([np.asarray(Image.fromarray(channel).resize(TILE, Image.Resampling.BILINEAR)) for channel in logits])
        labels = Image.fromarray(np.argmax(scores, axis=0).astype(np.uint8) * 13)
        atlas.paste(labels, (index % COLUMNS * TILE[0], index // COLUMNS * TILE[1]))

    atlas.save(output, optimize=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path)
    parser.add_argument("--output", type=Path, default=ASSETS / "fitting-masks.png")
    args = parser.parse_args()
    build(args.model, args.output)
