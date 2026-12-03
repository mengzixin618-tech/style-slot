"""Bundle the AI fitting room and its photos in a single offline HTML file."""
import argparse
import base64
import json
from pathlib import Path

FRONT = Path(__file__).resolve().parents[1] / "frontend"
ASSETS = FRONT / "assets" / "ai-wardrobe"


def export(output):
    catalog = json.loads((ASSETS / "catalog.json").read_text(encoding="utf-8"))
    names = {key + ".webp" for key in catalog["products"]}
    for look in catalog["looks"]:
        names.update(f"{look['id']}-{angle}.webp" for angle in range(8))
    files = {}
    for name in sorted(names):
        encoded = base64.b64encode((ASSETS / name).read_bytes()).decode("ascii")
        files[name] = "data:image/webp;base64," + encoded
    payload = json.dumps(dict(catalog=catalog, files=files), ensure_ascii=False).replace("<", "\\u003c")
    html = (FRONT / "ai-fitting.html").read_text(encoding="utf-8")
    style = (FRONT / "ai-fitting.css").read_text(encoding="utf-8")
    script = (FRONT / "ai-fitting.js").read_text(encoding="utf-8")
    html = html.replace('<link rel="stylesheet" href="./ai-fitting.css">', f'<style>{style}</style>')
    html = html.replace('<script src="./ai-fitting.js" defer></script>',
                        f'<script>window.photoPack={payload};</script><script>{script}</script>')
    output.write_text(html, encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, nargs="?", default=Path("Style-Slot-AI.html"))
    export(parser.parse_args().output)
