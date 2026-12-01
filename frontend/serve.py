"""Start the frontend on 5173 and the original game/AI modules on 8000."""
import json
import os
from pathlib import Path
import secrets
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

FRONT = Path(__file__).resolve().parent
PEERS = FRONT.parent.parent / "code"


def module_root(package, branch):
    for root in (FRONT.parent, FRONT, PEERS / branch):
        if (root / package / "__init__.py").is_file():
            return root
    raise SystemExit(f"Could not find {package}. Place frontend/, backend/ and ai_engine/ in the shared repository.")


class FrontHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        # Only serve frontend assets, including when this file is copied into a merged repository.
        from urllib.parse import urlsplit
        path = urlsplit(self.path).path
        if path != "/" and (path.count("/") != 1 or not path.endswith((".html", ".js", ".css"))):
            self.send_error(404)
            return
        super().do_GET()

    def do_HEAD(self):
        self.send_error(405)

    def log_message(self, *_):
        pass


def main():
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
    if not catalog:
        raise SystemExit("Set STYLE_SLOT_CATALOG_PATH to the organizer's catalog.csv.")
    os.environ["STYLE_SLOT_CATALOG_PATH"] = catalog
    config = json.loads((backend / "configs" / "style_slot.json").read_text(encoding="utf-8"))
    token = os.environ.get("STYLE_SLOT_ADMIN_TOKEN") or secrets.token_urlsafe(24)
    # A frontend-only preview owns a separate database; the official service and checker use theirs.
    db = os.environ.get("STYLE_SLOT_PREVIEW_DB")
    if not db:
        directory = FRONT / ".local"
        directory.mkdir(exist_ok=True)
        db = str(directory / "game.sqlite3")
    origins = ["http://127.0.0.1:5173", "http://localhost:5173"]
    with ThreadingHTTPServer(("127.0.0.1", 5173), partial(FrontHandler, directory=str(FRONT))) as front:
        engine = Engine(db, config, Catalog(catalog))
        try:
            with make_server(engine, port=8000, admin_token=token, origins=origins, ai=adapter,
                             reset_token=os.environ.get("O4_RESET_TOKEN", "")) as api:
                threading.Thread(target=api.serve_forever, daemon=True).start()
                print("Game: http://127.0.0.1:5173/   Studio: http://127.0.0.1:5173/studio.html", flush=True)
                if not os.environ.get("STYLE_SLOT_ADMIN_TOKEN"):
                    print("Local studio token:", token, flush=True)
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
