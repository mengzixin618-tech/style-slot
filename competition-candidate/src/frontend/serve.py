"""Start the frontend on 5173 and the original game/AI modules on 8000."""
import argparse
import json
import os
from pathlib import Path
import re
import secrets
import socket
import sys
import threading
from urllib.parse import parse_qsl, urlencode, unquote, urlsplit
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

FRONT = Path(__file__).resolve().parent
PUBLIC_ASSETS = FRONT.parent / "public" / "assets"
PEERS = FRONT.parent.parent / "code"


def module_root(package, branch):
    for root in (FRONT.parent, FRONT, PEERS / branch):
        if (root / package / "__init__.py").is_file():
            return root
    raise SystemExit(f"Could not find {package}. Place frontend/, backend/ and ai_engine/ in the shared repository.")


class FrontServer(ThreadingHTTPServer):
    # A fresh fitting room opens ES modules and photos concurrently.
    request_queue_size = 128
    allow_reuse_address = os.name != "nt"

    def server_bind(self):
        if os.name == "nt":
            # On Windows SO_REUSEADDR can let two previews answer the same URL.
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


class FrontHandler(SimpleHTTPRequestHandler):
    home = None
    api_port = 8000

    def end_headers(self):
        if urlsplit(self.path).path.endswith((".html", ".js", ".css", ".json")):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def translate_path(self, url):
        path = unquote(urlsplit(url).path)
        if re.fullmatch(r"/assets/(?:base-model\.png|front-hair\.png|items\.json|items/[a-z0-9][a-z0-9-]*\.png)", path):
            asset = (PUBLIC_ASSETS / path.removeprefix("/assets/")).resolve()
            if asset.is_relative_to(PUBLIC_ASSETS.resolve()):
                return str(asset)
        return super().translate_path(url)

    def _serve_public(self, send):
        # Only serve frontend assets, including when this file is copied into a merged repository.
        path = unquote(urlsplit(self.path).path)
        if path == "/" and self.home:
            self.send_response(302)
            home = urlsplit(self.home)
            params = dict(parse_qsl(home.query))
            params.update(parse_qsl(urlsplit(self.path).query))
            self.send_header("Location", home.path + "?" + urlencode(params))
            self.end_headers()
            return
        def allowed():
            bits = path.lstrip("/").split("/")
            if any(bit.startswith(".") or "\\" in bit or ":" in bit for bit in bits):
                return False
            if len(bits) == 1:
                return path.endswith((".html", ".js", ".css"))
            if len(bits) == 2 and bits[0] in ("ribbon-atelier", "prize-atelier"):
                return path.endswith((".html", ".js", ".css", ".json"))
            if re.fullmatch(r"/assets/onboarding/v1/(?:desktop|mobile)/[a-zA-Z-]+/[1-5][ab]?\.(?:mp4|webp)", path):
                return True
            return bits[0] == "assets" and path.endswith((".js", ".json", ".jpg", ".webp", ".png", ".txt", ".md"))
        if path != "/" and not allowed():
            self.send_error(404)
            return
        send()

    def do_GET(self):
        if urlsplit(self.path).path == "/assets/service-port.json":
            payload = json.dumps({"port": self.api_port}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return
        self._serve_public(super().do_GET)

    def do_HEAD(self):
        self._serve_public(super().do_HEAD)

    def log_message(self, *_):
        pass


class DemoHandler(FrontHandler):
    home = "/index.html?demo=1"

    def do_GET(self):
        if self.path == "/demo-instance":
            import hashlib
            token = hashlib.sha256(str(FRONT).encode()).hexdigest().encode()
            self.send_response(200)
            self.send_header("Content-Length", str(len(token)))
            self.end_headers()
            self.wfile.write(token)
            return
        super().do_GET()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--demo", action="store_true", help="Run the standalone game on port 5174 (no catalog required)")
    parser.add_argument("--open", nargs="?", const="/", choices=["/", "/prize-test.html"],
                        help="Open the game or the prize test page in your browser")
    parser.add_argument("--port", type=int, default=5174, help="Standalone demo port")
    args = parser.parse_args()
    if args.demo:
        url = f"http://127.0.0.1:{args.port}/"
        with FrontServer(("127.0.0.1", args.port), partial(DemoHandler, directory=str(FRONT))) as server:
            print(f"Standalone demo: {url}   Keep this terminal open. Ctrl+C to stop.", flush=True)
            if args.open:
                import webbrowser
                webbrowser.open(url.rstrip("/") + args.open)
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                pass
        return

    backend = module_root("backend", "style-slot-feat-backend-core")
    ai_root = module_root("ai_engine", "style-slot-feat-ai-engine")
    sys.path[:0] = [str(backend), str(ai_root)]
    from backend.catalog import Catalog
    from backend.engine import Engine
    from backend.server import make_server
    from ai_engine import adapter

    catalog = os.environ.get("STYLE_SLOT_CATALOG_PATH")
    if not catalog:
        options = [backend / "data" / "catalog.csv", *FRONT.parent.glob("*/03_*/catalog.csv"),
                   *(backend / "official").rglob("catalog.csv")]
        catalog = next((str(p) for p in options if p.is_file()), None)
    if catalog and Path(catalog).is_file():
        os.environ["STYLE_SLOT_CATALOG_PATH"] = catalog
    config = json.loads((backend / "configs" / "style_slot_v11.json").read_text(encoding="utf-8"))
    token = os.environ.get("STYLE_SLOT_ADMIN_TOKEN") or secrets.token_urlsafe(24)
    # A frontend-only preview owns a separate database; the official service and checker use theirs.
    db = os.environ.get("STYLE_SLOT_PREVIEW_DB")
    if not db:
        directory = FRONT / ".local"
        directory.mkdir(exist_ok=True)
        db = str(directory / "game.sqlite3")
    web_port = int(os.environ.get("STYLE_SLOT_WEB_PORT", 5173))
    api_port = int(os.environ.get("STYLE_SLOT_API_PORT", 8000))
    FrontHandler.api_port = api_port
    origins = [f"http://127.0.0.1:{web_port}", f"http://localhost:{web_port}"]
    with FrontServer(("127.0.0.1", web_port), partial(FrontHandler, directory=str(FRONT))) as front:
        engine = Engine(db, config, Catalog())
        try:
            with make_server(engine, port=api_port, admin_token=token, origins=origins, ai=adapter,
                             reset_token=os.environ.get("O4_RESET_TOKEN", "")) as api:
                threading.Thread(target=api.serve_forever, daemon=True).start()
                print(f"Game: {origins[0]}/   Studio: {origins[0]}/studio.html", flush=True)
                if not os.environ.get("STYLE_SLOT_ADMIN_TOKEN"):
                    print("Local studio token:", token, flush=True)
                if args.open:
                    import webbrowser
                    webbrowser.open(origins[0] + args.open)
                try:
                    front.serve_forever()
                except KeyboardInterrupt:
                    pass
                finally:
                    api.shutdown()
        finally:
            engine.db.close()


if __name__ == "__main__":
    main()
