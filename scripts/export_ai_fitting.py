"""Bundle the fitting room and its paper-doll layers in a single offline HTML file."""
import argparse
import base64
import json
import re
from pathlib import Path

FRONT = Path(__file__).resolve().parents[1] / "frontend"
ASSETS = FRONT / "assets" / "ai-wardrobe"
PUBLIC_ASSETS = FRONT.parent / "public" / "assets"
IMAGE_TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp"}


def export(output):
    catalog = json.loads((ASSETS / "catalog.json").read_text(encoding="utf-8"))
    fitting_assets = json.loads((PUBLIC_ASSETS / "items.json").read_text(encoding="utf-8"))
    files = {}

    def embed(name, asset):
        encoded = base64.b64encode(asset.read_bytes()).decode("ascii")
        files[name] = f"data:{IMAGE_TYPES[asset.suffix]};base64,{encoded}"

    for key in catalog["products"]:
        name = key + ".webp"
        embed(name, ASSETS / name)
    fixed = {
        "/assets/ai-wardrobe/base-model-cutout.webp": ASSETS / "base-model-cutout.webp",
        "/assets/front-hair.png": PUBLIC_ASSETS / "front-hair.png",
    }
    for url, source in fixed.items():
        embed(url, source)
    for item in fitting_assets["items"].values():
        for url in filter(None, (item.get("src"), item.get("backSrc"), item.get("groundSrc"))):
            if not re.fullmatch(r"/assets/items/[a-z0-9][a-z0-9-]*\.png", url):
                raise ValueError(f"Invalid item layer URL: {url}")
            embed(url, PUBLIC_ASSETS / url.removeprefix("/assets/"))
    turntable_dir = ASSETS / "turntable-hd"
    turntable = json.loads((turntable_dir / "index.json").read_text(encoding="utf-8"))
    angle_files = {name for layer in turntable["layers"] for name in layer["frames"] if name}
    for name in sorted(angle_files):
        if not re.fullmatch(r"(?:(?:wardrobe|reviewed)/)?[a-z0-9-]+\.webp", name):
            raise ValueError(f"Invalid turntable frame: {name}")
        embed(f"turntable-hd/{name}", turntable_dir / name)
    portable_files = {name: data for name, data in files.items() if name not in fixed}
    bag_model = json.loads((FRONT / "assets/pack-models/atelier-bag.gltf.json").read_text(encoding="utf-8"))
    payload = json.dumps(dict(catalog=catalog, fittingAssets=fitting_assets, files=portable_files,
                              bagModel=bag_model, turntable=turntable), ensure_ascii=False).replace("<", "\\u003c")
    html = (FRONT / "ai-fitting.html").read_text(encoding="utf-8")
    for url in fixed:
        html = html.replace(f'src="{url}"', f'src="{files[url]}"', 1)
    style = (FRONT / "ai-fitting.css").read_text(encoding="utf-8")
    for rel in ("assets/prizes/grand-prize-silk-card.webp", "assets/prizes/grand-prize-seal-silk.webp"):
        asset = FRONT / rel
        if asset.is_file():
            uri = "data:image/webp;base64," + base64.b64encode(asset.read_bytes()).decode("ascii")
            style = style.replace("./" + rel, uri)
    ticket_style = (FRONT / "prize-tickets.css").read_text(encoding="utf-8")
    script = (FRONT / "ai-fitting.js").read_text(encoding="utf-8")
    html = re.sub(r'<link rel="stylesheet" href="\./ai-fitting\.css(?:\?[^"]*)?">',
                  lambda _: f'<style>{style}</style>', html, count=1)
    html = re.sub(r'<link rel="stylesheet" href="\./prize-tickets\.css(?:\?[^"]*)?">',
                  lambda _: f'<style>{ticket_style}</style>', html, count=1)
    # Standalone exports have no campaign configuration or onboarding media.
    html = html.replace('<link rel="stylesheet" href="./onboarding.css">', '')
    html = html.replace('<script type="importmap">{"imports":{"three":"./assets/pack-vendor/three.module.js"}}</script>', '')
    for name in ("assets/pack-vendor/gsap.min.js", "assets/pack-vendor/CustomEase.min.js",
                 "pack-model.js", "shopping-bag.js", "pack-audio.js", "pack-win-effects.js",
                 "outfit-pack.js", "avatar-body.js", "paper-doll.js", "avatar-turntable.js"):
        bundled = (FRONT / name).read_text(encoding="utf-8").replace("</script", r"<\/script")
        pattern = rf'<script src="\./{re.escape(name)}(?:\?[^"\s]*)?" defer></script>'
        html = re.sub(pattern, lambda _: f'<script>{bundled}</script>', html, count=1)
    html = re.sub(r'<script src="\./ai-fitting\.js(?:\?[^"\s]*)?" defer></script>',
                  lambda _: f'<script>window.photoPack={payload};</script><script>{script}</script>',
                  html, count=1)
    output.write_text(html, encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, nargs="?", default=Path("Style-Slot-AI.html"))
    export(parser.parse_args().output)
