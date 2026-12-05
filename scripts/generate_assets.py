"""Generate full-canvas paper-doll PNGs with FASHN Try-On Max and fal SAM 3."""

import argparse
import base64
from concurrent.futures import ThreadPoolExecutor, as_completed
from contextlib import closing
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import hashlib
from http.client import IncompleteRead
from io import BytesIO
import json
import math
import os
from pathlib import Path
import random
import re
import sqlite3
import sys
from tempfile import NamedTemporaryFile
import time
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen

from PIL import Image, ImageChops, ImageOps


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "public" / "assets"
CATALOG = ROOT / "frontend" / "assets" / "ai-wardrobe" / "catalog.json"
FASHN_URL = "https://api.fashn.ai/v1"
FAL_URL = "https://queue.fal.run/fal-ai/sam-3/image"
MIME_TYPES = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}
EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_IMAGE_BYTES = 30 * 1024 * 1024
VERSIONS = "fashn:tryon-max+fal:sam-3/image:1"
Y_LIMITS = {
    "top": (.13, .65), "outerwear": (.13, .71), "bottom": (.32, 1), "dress": (.13, .95),
    "shoes": (.83, 1), "socks": (.66, 1), "bag": (.12, .86), "hat": (0, .21),
}


class GenerationError(RuntimeError):
    pass


def load_keys(path, required):
    names = ("FASHN_API_KEY", "FAL_KEY")
    values = {}
    if path.is_file():
        for line in path.read_text(encoding="utf-8-sig").splitlines():
            name, separator, value = line.strip().removeprefix("export ").partition("=")
            name = name.strip()
            if separator and name in names:
                values[name] = value.split(" #", 1)[0].strip().strip("\"'")
    keys = {name: os.environ.get(name) or values.get(name) for name in names}
    missing = [name for name in required if not keys[name]]
    if missing:
        raise GenerationError(f"Configure {', '.join(missing)} in {path} or the environment.")
    return keys


def checked_url(url, required_host=None):
    if not isinstance(url, str):
        raise GenerationError("Provider returned no usable URL.")
    parts = urlsplit(url)
    if (parts.scheme != "https" or not parts.hostname or parts.username or parts.password or
            (required_host and parts.netloc != required_host)):
        raise GenerationError("Provider returned an unexpected URL.")
    return url


def retry_after(value):
    if not value:
        return 0
    try:
        seconds = float(value)
        return max(0, seconds) if math.isfinite(seconds) else 0
    except ValueError:
        try:
            return max(0, (parsedate_to_datetime(value) - datetime.now(timezone.utc)).total_seconds())
        except (TypeError, ValueError):
            return 0


def request(url, label, attempts, *, auth=None, payload=None, deadline=None, raw=False):
    headers = {"Accept": "image/*" if raw else "application/json"}
    if auth:
        headers["Authorization"] = auth
    body = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        body = json.dumps(payload).encode("utf-8")
    req = Request(checked_url(url), data=body, headers=headers)
    deadline = deadline or time.monotonic() + 180
    for attempt in range(1, attempts + 1):
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise GenerationError(f"{label} timed out.")
        delay = 0
        try:
            with urlopen(req, timeout=min(60, remaining)) as response:
                if not raw:
                    result = json.load(response)
                    if not isinstance(result, dict):
                        raise GenerationError(f"{label} returned an unexpected response.")
                    return result
                data = response.read(MAX_IMAGE_BYTES + 1)
                if len(data) > MAX_IMAGE_BYTES:
                    raise GenerationError(f"{label} exceeded the image size limit.")
                return data
        except HTTPError as error:
            status = error.code
            delay = retry_after(error.headers.get("Retry-After"))
            detail = error.read(8192).lower()
            error.close()
            if status == 429 and b"outofcredits" in detail:
                raise GenerationError(f"{label}: provider credits exhausted.") from None
            reason = f"HTTP {status}"
            if status not in (408, 429) and not 500 <= status <= 599:
                raise GenerationError(f"{label}: {reason}.") from None
        except (URLError, TimeoutError, ConnectionError, IncompleteRead, json.JSONDecodeError) as error:
            reason = type(error).__name__
        if attempt == attempts:
            raise GenerationError(f"{label}: {reason} after {attempts} attempt(s).")
        delay = max(delay, min(2 ** min(attempt - 1, 5), 30) + random.uniform(0, .5))
        if delay >= deadline - time.monotonic():
            raise GenerationError(f"{label}: retry would exceed the job timeout.")
        print(f"{label}: {reason}. Retrying in {delay:.1f}s ({attempt + 1}/{attempts}).", flush=True)
        time.sleep(delay)


def poll(url, label, auth, complete, pending, attempts, timeout):
    deadline = time.monotonic() + timeout
    while True:
        result = request(url, label, attempts, auth=auth, deadline=deadline)
        state = result.get("status")
        if result.get("error") or state not in (*pending, complete):
            reason = result.get("error")
            code = reason.get("name", reason.get("type")) if isinstance(reason, dict) else None
            raise GenerationError(f"{label} stopped ({code or state or 'unknown status'}).")
        if state == complete:
            return result
        time.sleep(max(0, min(3, deadline - time.monotonic())))


def data_uri(data, mime):
    return f"data:{mime};base64,{base64.b64encode(data).decode('ascii')}"


def virtual_try_on(base_uri, item_uri, kind, name, label, auth, attempts, timeout):
    instruction = (
        f"Put only this product ({name}) on the standing model. Preserve the front-facing pose, "
        "face, hands, feet, camera framing and full canvas. Keep all other areas unchanged."
    )
    if kind == "outerwear":
        instruction += " Wear it open over the existing base top."
    if kind in {"shoes", "socks"}:
        instruction += " Put the matching pair on both feet."
    job = request(FASHN_URL + "/run", label + " · try-on submit", attempts, auth=auth, payload={
        "model_name": "tryon-max",
        "inputs": {"model_image": base_uri, "product_image": item_uri, "prompt": instruction,
                   "resolution": "2k", "output_format": "png", "num_images": 1},
    })
    job_id = job.get("id")
    if not isinstance(job_id, str) or not job_id:
        raise GenerationError("Try-on returned no job ID.")
    state = poll(FASHN_URL + "/status/" + quote(job_id, safe=""), label + " · try-on status", auth,
                 "completed", ("starting", "in_queue", "processing"), attempts, timeout)
    output = state.get("output")
    if not isinstance(output, list) or not output:
        raise GenerationError("Try-on returned no composite image.")
    return checked_url(output[0])


def segment(composite, prompt, paired, label, auth, attempts, timeout):
    job = request(FAL_URL, label + " · segmentation submit", attempts, auth=auth, payload={
        "image_url": composite, "prompt": prompt, "apply_mask": True, "output_format": "png",
        "return_multiple_masks": paired, "max_masks": 2 if paired else 1,
    })
    status_url = checked_url(job.get("status_url"), "queue.fal.run")
    result_url = checked_url(job.get("response_url"), "queue.fal.run")
    poll(status_url, label + " · segmentation status", auth,
         "COMPLETED", ("IN_QUEUE", "IN_PROGRESS"), attempts, timeout)
    result = request(result_url, label + " · segmentation result", attempts, auth=auth)
    masks = result.get("masks")
    if not isinstance(masks, list) or not masks or not all(isinstance(mask, dict) for mask in masks):
        raise GenerationError("Segmentation found no matching pixels.")
    return [checked_url(mask.get("url")) for mask in masks]


def load_image(data):
    with Image.open(BytesIO(data)) as image:
        return ImageOps.exif_transpose(image)


def garment_png(composite, masks, size, kind):
    width, height = composite.size
    target_width, target_height = size
    if abs(width * target_height / (height * target_width) - 1) > .015:
        raise GenerationError(f"Try-on canvas {width}x{height} differs from the base aspect ratio.")

    alpha = Image.new("L", composite.size)
    for mask in masks:
        if mask.size != composite.size:
            raise GenerationError("Segmentation mask is not registered to the try-on canvas.")
        mask_alpha = mask.convert("RGBA").getchannel("A")
        if mask_alpha.getextrema() == (255, 255):
            raise GenerationError("Segmentation returned an opaque image.")
        alpha = ImageChops.lighter(alpha, mask_alpha)

    visible = alpha.point([0] * 32 + [255] * 224)
    bounds = visible.getbbox()
    if not bounds or visible.histogram()[255] < width * height * .0005:
        raise GenerationError("Garment alpha mask is empty or too small.")
    low, high = Y_LIMITS[kind]
    if bounds[1] < low * height or bounds[3] > high * height:
        raise GenerationError(f"The {kind} mask extends outside its expected region on the model.")
    if kind in {"shoes", "socks"}:
        for left, right in ((0, width // 2), (width // 2, width)):
            if visible.crop((left, 0, right, height)).histogram()[255] < width * height * .0005:
                raise GenerationError(f"The {kind} mask must contain both feet.")

    garment = composite.convert("RGBA")
    garment.putalpha(alpha)
    if garment.size != size:
        garment = garment.resize(size, Image.Resampling.LANCZOS)
    output = BytesIO()
    garment.save(output, format="PNG", optimize=True)
    return output.getvalue()


def atomic_write(path, data):
    with NamedTemporaryFile(dir=path.parent, prefix=".asset-", delete=False) as stream:
        temporary = Path(stream.name)
    try:
        temporary.write_bytes(data)
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


def locate_inputs(raw_dir, requested, products):
    if not raw_dir.is_dir():
        raise GenerationError(f"Raw image directory not found: {raw_dir}")
    aliases = {str(alias).lower(): key for key, product in products.items()
               for alias in (key, product["id"], product["sku"])}
    paths = {}
    unknown = []
    for file in sorted(raw_dir.iterdir()):
        if not file.is_file() or file.suffix.lower() not in EXTENSIONS:
            continue
        key = aliases.get(file.stem.lower())
        if not key:
            unknown.append(file.name)
        elif key in requested:
            if key in paths:
                raise GenerationError(f"Multiple raw files match {key}: {paths[key].name}, {file.name}.")
            paths[key] = file
    missing = [key for key in requested if key not in paths]
    if missing or unknown:
        messages = []
        if missing:
            messages.append("Missing raw images: " + ", ".join(missing))
        if unknown:
            messages.append("Unrecognized filenames: " + ", ".join(unknown))
        raise GenerationError(". ".join(messages) + ". Name files by catalog key, product ID or SKU.")
    return paths


def item_input(path):
    if path.stat().st_size > MAX_IMAGE_BYTES:
        raise GenerationError(f"{path.name} exceeds 30 MiB.")
    data = path.read_bytes()
    with Image.open(BytesIO(data)) as image:
        if image.format not in MIME_TYPES or min(image.size) < 15:
            raise GenerationError(f"{path.name} must be a JPEG, PNG or WebP at least 15x15 px.")
        mime = MIME_TYPES[image.format]
        image.verify()
    return data, mime


def generate_one(key, item, name, path, label, base_uri, base_hash, size, keys, args):
    data, mime = item_input(path)
    kind = item["kind"]
    prompt = item.get("prompt") or name
    fingerprint = hashlib.sha256(data + f"\n{VERSIONS}\n{base_hash}\n{kind}\n{name}\n{prompt}".encode()).hexdigest()
    src = item.get("src") or ""
    if (not args.extract_reviewed and not args.force and item.get("fingerprint") == fingerprint and
            re.fullmatch(r"/assets/items/[a-z0-9][a-z0-9-]*\.png", src) and
            (ASSETS / src.removeprefix("/assets/")).is_file()):
        return None

    review = ROOT / "output" / "try-on-review" / key / fingerprint / "worn.png"
    if not args.extract_reviewed:
        if not review.exists() or args.force:
            print(label + "... try-on", flush=True)
            url = virtual_try_on(base_uri, data_uri(data, mime), kind, name, label,
                                 "Bearer " + keys["FASHN_API_KEY"], args.attempts, args.timeout)
            photo = load_image(request(url, label + " · composite download", args.attempts, raw=True))
            output = BytesIO()
            photo.convert("RGB").save(output, format="PNG")
            review.parent.mkdir(parents=True, exist_ok=True)
            atomic_write(review, output.getvalue())
        return review
    if not review.is_file():
        raise GenerationError(f"No try-on for the current item and base at {review}")
    reviewed, mime = item_input(review)
    composite = load_image(reviewed)
    print(label + "... segmenting", flush=True)
    masks = segment(data_uri(reviewed, mime), prompt, kind in {"shoes", "socks"}, label,
                    "Key " + keys["FAL_KEY"], args.attempts, args.timeout)
    mask_images = [load_image(request(url, label + " · mask download", args.attempts, raw=True)) for url in masks]
    png = garment_png(composite, mask_images, size, kind)
    filename = f"{key}-{hashlib.sha256(png).hexdigest()[:16]}.png"
    atomic_write(ASSETS / "items" / filename, png)
    updated = {**item, "src": "/assets/items/" + filename, "fingerprint": fingerprint,
               "reviewSha256": hashlib.sha256(reviewed).hexdigest()}
    updated.pop("backSrc", None)
    updated.pop("groundSrc", None)
    return updated


def run_batch(args):
    products = json.loads(CATALOG.read_text(encoding="utf-8"))["products"]
    manifest_path = ASSETS / "items.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8-sig"))
    items = manifest["items"]
    if set(items) != set(products):
        raise GenerationError("The fitting manifest and catalog have different product keys.")
    requested = list(dict.fromkeys(args.only or items))
    invalid = [key for key in requested if key not in items]
    if invalid:
        raise GenerationError("Unknown --only item(s): " + ", ".join(invalid))
    paths = locate_inputs(args.raw_dir, requested, products)
    base, mime = item_input(ASSETS / "base-model.png")
    base_hash = hashlib.sha256(base).hexdigest()
    size = load_image(base).size
    hair = load_image((ASSETS / "front-hair.png").read_bytes())
    if mime != "image/png" or size[0] * 3 != size[1] * 2 or hair.size != size or "A" not in hair.getbands():
        raise GenerationError("The fixed body and hair must be matching 2:3 PNGs with an alpha channel on the hair.")
    if manifest.get("baseSha256") != base_hash and any(item.get("src") for item in items.values()):
        raise GenerationError("Base model changed. Clear the previous src values before generating for the new model.")
    for key in requested:
        if items[key].get("kind") not in Y_LIMITS:
            raise GenerationError(f"Invalid fitting kind for {key}.")
    print(f"Validated {len(paths)}/{len(items)} source files for a {size[0]}x{size[1]} canvas.", flush=True)
    if args.dry_run:
        for key, path in paths.items():
            item_input(path)
            print(f"{key}: {path.name} -> {items[key]['slot']}", flush=True)
        return 0

    keys = load_keys(ROOT / ".env", ["FAL_KEY" if args.extract_reviewed else "FASHN_API_KEY"])
    base_uri = data_uri(base, mime)
    (ASSETS / "items").mkdir(exist_ok=True)
    failed = skipped = done = 0
    with ThreadPoolExecutor(max_workers=args.concurrency) as executor:
        jobs = {}
        for index, key in enumerate(requested, 1):
            name = products[key]["short_en"]
            label = f"Processing item {index}/{len(requested)}: {name} [{key}]"
            job = executor.submit(generate_one, key, items[key], name, paths[key], label,
                                  base_uri, base_hash, size, keys, args)
            jobs[job] = (key, label)
        for job in as_completed(jobs):
            key, label = jobs[job]
            try:
                entry = job.result()
                if isinstance(entry, Path):
                    print(f"{label}... Review {entry}", flush=True)
                    continue
                if entry is None:
                    skipped += 1
                    print(label + "... Already generated", flush=True)
                    continue
                updated = {**manifest, "baseSha256": base_hash, "items": {**manifest["items"], key: entry}}
                atomic_write(manifest_path, (json.dumps(updated, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
                manifest = updated
                done += 1
                print(label + "... Done", flush=True)
            except (GenerationError, OSError, ValueError, KeyError) as error:
                failed += 1
                print(f"{label}... Failed: {error}", file=sys.stderr, flush=True)
    print(f"Finished: {done} generated, {skipped} unchanged, {failed} failed.", flush=True)
    return int(failed > 0)


def positive_int(value):
    number = int(value)
    if number < 1:
        raise argparse.ArgumentTypeError("must be a positive integer")
    return number


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw-dir", type=Path, default=ROOT / "raw_items")
    parser.add_argument("--only", nargs="+", metavar="ITEM", help="Process these catalog keys; defaults to all items")
    parser.add_argument("--concurrency", type=positive_int, default=3)
    parser.add_argument("--attempts", type=positive_int, default=5, help="Maximum attempts per HTTP request")
    parser.add_argument("--timeout", type=positive_int, default=600, help="Polling timeout per provider job, in seconds")
    parser.add_argument("--force", action="store_true", help="Regenerate matching existing assets")
    parser.add_argument("--dry-run", action="store_true", help="Validate local inputs without sending any requests")
    parser.add_argument("--extract-reviewed", action="store_true", help="Extract and publish the explicitly reviewed local try-ons named by --only")
    args = parser.parse_args(argv)
    if args.extract_reviewed and not args.only:
        parser.error("--extract-reviewed requires --only with the reviewed item keys")
    try:
        if args.dry_run:
            return run_batch(args)
        scratch = ROOT / "output"
        scratch.mkdir(exist_ok=True)
        with closing(sqlite3.connect(scratch / "generate-assets.sqlite3", timeout=0)) as lock:
            # The write lock is released automatically on crash or exit.
            lock.execute("BEGIN IMMEDIATE")
            return run_batch(args)
    except (GenerationError, OSError, ValueError, KeyError, sqlite3.Error) as error:
        print(f"Asset generation stopped: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
