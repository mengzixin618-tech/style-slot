"""Exercise the studio and game against an absent upstream and a local stalled HTTP peer."""
import json
import os
import secrets
import socket
import sys
import threading
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from backend.catalog import Catalog
from backend.engine import Engine
from backend.server import make_server
from ai_engine import adapter


def main():
    release = threading.Event()
    accepted = threading.Event()
    class Stalled(BaseHTTPRequestHandler):
        def do_POST(self):
            accepted.set()
            release.wait(18)
        def log_message(self, *_):
            pass
    stalled = ThreadingHTTPServer(("127.0.0.1",0), Stalled)
    threading.Thread(target=stalled.serve_forever,daemon=True).start()
    cfg=json.loads((ROOT/"configs/style_slot.json").read_bytes())
    now=datetime.now(ZoneInfo(cfg["time_window"]["timezone"]))
    cfg["time_window"].update(start=(now-timedelta(hours=1)).isoformat(),end=(now+timedelta(hours=1)).isoformat())
    e=Engine(":memory:",cfg,Catalog())
    token=secrets.token_hex(24)
    srv=make_server(e,port=0,admin_token=token,ai=adapter)
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    def post(path, body):
        req=urllib.request.Request(f"http://127.0.0.1:{srv.server_port}"+path,
            data=json.dumps(body).encode(),headers={"Content-Type":"application/json","X-Admin-Token":token})
        with urllib.request.urlopen(req,timeout=35) as r:
            assert r.status==200
            return json.load(r)
    try:
        for mode in ("unconfigured","timeout"):
            with patch.dict(os.environ,{"DEEPSEEK_API_KEY":"" if mode=="unconfigured" else "local-fixture",
                "DEEPSEEK_BASE_URL":f"http://127.0.0.1:{stalled.server_port}"}), ThreadPoolExecutor() as pool:
                pending=pool.submit(post,"/api/admin/studio/compose",dict(market="FR",intent="generate",input_text="为法国站创建年末穿搭抽奖活动。"))
                if mode=="timeout":
                    assert accepted.wait(5),"no upstream connection"
                draw=post("/api/draw",dict(user_id="degrade_draw_"+mode))
                spin=post("/api/game/spin",dict(user_id="degrade_game_"+mode,request_id="first",locale="en"))
                reply=pending.result()
                assert reply["model"]["status"]==("unconfigured" if mode=="unconfigured" else "failed")
                assert "remaining_chances" in draw and spin["play_id"]
                print(mode,reply["model"]["label"],"draw=200 spin=200 play_id exists")
    finally:
        release.set()
        srv.shutdown()
        srv.server_close()
        stalled.shutdown()
        stalled.server_close()
        e.db.close()

if __name__=="__main__":
    main()
