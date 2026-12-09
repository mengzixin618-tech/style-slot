"""Collect real before/after HTTP stats without resetting the running activity."""
import argparse
import json
import secrets
import sys
import threading
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from backend.catalog import Catalog
from backend.engine import Engine
from backend.server import make_server


def capture(root, item):
    tid = item["task_id"]
    def config(task):
        return json.loads((root/"eval_outputs"/(task+".json")).read_bytes())["config"]
    before, after = config(item["base_task"]), config(tid)
    now = datetime.now(ZoneInfo(before["time_window"]["timezone"]))
    for cfg in (before,after):
        cfg["time_window"].update(start=(now-timedelta(hours=1)).isoformat(), end=(now+timedelta(hours=1)).isoformat())
    folder = root/"stats_snapshots"
    folder.mkdir(exist_ok=True)
    with TemporaryDirectory() as tmp:
        e = Engine(Path(tmp)/"activity.db",before,Catalog())
        token = secrets.token_hex(24)
        srv = make_server(e, port=0, admin_token=token)
        thread = threading.Thread(target=srv.serve_forever,daemon=True)
        thread.start()
        def request(path, data=None):
            body=json.dumps(data).encode() if data is not None else None
            req=urllib.request.Request(f"http://127.0.0.1:{srv.server_port}"+path,data=body,
                    headers={"Content-Type":"application/json","X-Admin-Token":token})
            with urllib.request.urlopen(req,timeout=5) as response:
                return json.load(response)
        def snap(side):
            stats=request("/api/stats")
            payload=dict(task_id=tid,taken_at=datetime.now().astimezone().isoformat(),stats=stats)
            (folder/f"{tid}_{side}.json").write_bytes((json.dumps(payload,ensure_ascii=False,indent=2)+"\n").encode())
            return stats
        try:
            winner=None
            for n in range(100):
                uid=f"audit_player_{n}"
                draw=request("/api/draw",{"user_id":uid})
                if draw.get("prize_id"):
                    winner=uid
            uid=winner or uid
            state_path="/api/game/state?user_id="+uid
            user_before=request(state_path)
            first=snap("before")
            request("/api/admin/activities/publish",dict(config=after,expected_version=user_before["config_version"],in_progress=True))
            second=snap("after")
            user_after=request(state_path)
            print(tid,"stats before/after",first,second,"user",uid,"used/remaining",
                  [(s["used_chances"],s["remaining_chances"]) for s in (user_before,user_after)])
            assert first==second and first["total_draws"]>=100
            assert user_before["used_chances"]==user_after["used_chances"]
        finally:
            srv.shutdown()
            srv.server_close()
            thread.join()
            e.db.close()


if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--submission",type=Path,default=Path("submission"))
    p.add_argument("--inputs",type=Path,default=Path("official/06_需求评测集/inputs.json"))
    args=p.parse_args()
    for item in json.loads(args.inputs.read_bytes()):
        if item.get("in_progress"):
            capture(args.submission,item)
