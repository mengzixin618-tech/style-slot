"""Copy the submitted runtime into the candidate without archived retail imagery."""
from pathlib import Path
import json
import shutil

PACK = Path(__file__).resolve().parents[1]
ORIGINAL = PACK.parent / "submission"
SOURCE = ORIGINAL / "src"
TARGET = PACK / "src"
WEB = Path("frontend/assets/ai-wardrobe")
TURN = WEB / "turntable-hd"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def typography():
    """Apply candidate runtime changes only after the original has been copied."""
    path = TARGET / "frontend/ai-fitting.js"
    js = path.read_text(encoding="utf-8").replace(
        "byId('source').href=p.url;byId('sku')",
        "byId('source').removeAttribute('href');byId('source').hidden=true;byId('sku')",
    )
    # All candidate products omit external links, including the saved detail dialog.
    path.write_text(js, encoding="utf-8")
    path = TARGET / "frontend/ai-fitting.html"
    html = path.read_text(encoding="utf-8")
    import re
    html = re.sub(r'<a\b[^>]*\bid="source"[^>]*>.*?</a>', '<span id="source" hidden></span>', html, flags=re.S)
    path.write_text(html, encoding="utf-8")
    path = TARGET / "frontend/fitting-language.js"
    js = path.read_text(encoding="utf-8").replace(
        "  if(dictKey(locale)==='zh')return {name:item.name,description:item.tags.join(' · ')};",
        """  if(item.design){
    const chinese=['zh','zh-hant'].includes(dictKey(locale));
    return {name:playerLanguage(locale)?.products?.[productKey]||(chinese?item.name:item.en),description:chinese?item.description:item.description_en};
  }
  if(dictKey(locale)==='zh')return {name:item.name,description:item.tags.join(' · ')};""",
    )
    js = re.sub(r"^const names=\{\n.*?^\};\n", "", js, count=1, flags=re.M | re.S)
    js = js.replace("  const index=['fr','es','ja','ar'].indexOf(lang);\n", "")
    js = js.replace("||names[productKey]?.[index]", "")
    path.write_text(js, encoding="utf-8")
    # Launch on separate ports when testing beside another checkout. Defaults keep the submission contract.
    path = TARGET / "frontend/serve.py"
    py = path.read_text(encoding="utf-8")
    py = py.replace('    origins = ["http://127.0.0.1:5173", "http://localhost:5173"]',
                    '    web_port = int(os.environ.get("STYLE_SLOT_WEB_PORT", 5173))\n'
                    '    api_port = int(os.environ.get("STYLE_SLOT_API_PORT", 8000))\n'
                    '    origins = [f"http://127.0.0.1:{web_port}", f"http://localhost:{web_port}"]')
    py = py.replace('("127.0.0.1", 5173)', '("127.0.0.1", web_port)')
    py = py.replace('engine, port=8000,', 'engine, port=api_port,')
    py = py.replace('print("Game: http://127.0.0.1:5173/   Studio: http://127.0.0.1:5173/studio.html", flush=True)',
                    'print(f"Game: {origins[0]}/   Studio: {origins[0]}/studio.html", flush=True)')
    py = py.replace('webbrowser.open("http://127.0.0.1:5173" + args.open)', 'webbrowser.open(origins[0] + args.open)')
    # Serve the port as a same-origin JSON file, avoiding a preview-only constant in the player.
    py = py.replace('    home = None\n', '    home = None\n    api_port = 8000\n')
    py = py.replace('        self._serve_public(super().do_GET)',
                    '''        if urlsplit(self.path).path == "/assets/service-port.json":
            payload = json.dumps({"port": self.api_port}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return
        self._serve_public(super().do_GET)''')
    py = py.replace('    origins = [f"http://127.0.0.1:{web_port}"', '    FrontHandler.api_port = api_port\n    origins = [f"http://127.0.0.1:{web_port}"')
    path.write_text(py, encoding="utf-8")
    path = TARGET / 'frontend/client.js'
    js = path.read_text(encoding="utf-8").replace(
        "const base = local ? location.protocol+'//'+location.hostname+':8000' : '';",
        """let apiPort = 8000;
if (local) {
  try {
    const response = await fetch('./assets/service-port.json', {cache:'no-store'});
    if (response.ok) apiPort = (await response.json()).port || apiPort;
  } catch { /* Demo and static deployments use their existing fallback. */ }
}
const base = local ? location.protocol+'//'+location.hostname+':'+apiPort : '';""",
    )
    path.write_text(js, encoding="utf-8")


def prepare():
    if (TARGET/WEB/"catalog.json").exists():
        raise SystemExit("Candidate already initialized. Use production/build.py to export registered studio masters.")
    catalog = read(SOURCE / WEB / "catalog.json")
    items = read(SOURCE / "public/assets/items.json")["items"]
    atlas = read(SOURCE / TURN / "index.json")
    retained = {
        Path("public") / item[field].lstrip("/")
        for item in items.values() for field in ("src", "backSrc", "groundSrc") if field in item
    }
    retained |= {TURN / frame for layer in atlas["layers"] for frame in layer["frames"] if frame}
    retained |= {WEB / f"{key}.webp" for key in catalog["products"]}
    retained |= {WEB / name for name in ("catalog.json", "base-model-cutout.webp")} | {TURN / "index.json"}
    for source in SOURCE.rglob("*"):
        if not source.is_file():
            continue
        rel = source.relative_to(SOURCE)
        if any(part.startswith(".") or part == "__pycache__" for part in rel.parts):
            continue
        if rel.is_relative_to(WEB) or rel.is_relative_to("public/assets/items"):
            if rel not in retained:
                continue
        if rel.is_relative_to("frontend/assets/onboarding"):
            continue
        out = TARGET / rel
        out.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, out)
    for folder in ("ai_log", "eval_outputs", "stats_snapshots"):
        shutil.copytree(ORIGINAL / folder, PACK / folder, dirs_exist_ok=True)
    for name in ("AI协作记录.md", "submission.json", "checker_report.json", "design_card.md"):
        shutil.copy2(ORIGINAL / name, PACK / name)
    typography()


if __name__ == "__main__":
    prepare()
