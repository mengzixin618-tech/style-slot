"""Run the unmodified organizer checker against an isolated disposable database."""
import argparse
import json
import os
import secrets
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from backend.catalog import Catalog
from backend.engine import Engine
from backend.server import make_server


def main():
    p=argparse.ArgumentParser()
    p.add_argument('--seed',type=int,default=2026)
    p.add_argument('--audit',action='store_true')
    p.add_argument('--strict',action='store_true')
    args=p.parse_args()
    checker=list((ROOT/'official').rglob('checker.py'))
    if len(checker)!=1: raise SystemExit('请先将官方资料包解压至 official/')
    config=ROOT/'configs/style_slot.json'
    (ROOT/'reports').mkdir(exist_ok=True)
    report=ROOT/'reports'/f'checker_{args.seed}{"_audit" if args.audit else ""}{"_strict" if args.strict else ""}.json'
    with tempfile.TemporaryDirectory() as tmp:
        e=Engine(Path(tmp)/'verify.db',json.loads(config.read_text(encoding='utf-8')),Catalog(ROOT/'data/catalog.csv'))
        token=secrets.token_hex(24)
        srv=make_server(e,port=0,reset_token=token)
        th=threading.Thread(target=srv.serve_forever,daemon=True);th.start()
        try:
            command=[sys.executable,str(checker[0]),'--base-url',f'http://127.0.0.1:{srv.server_port}',
                     '--config',str(config),'--team','Style Slot','--seed',str(args.seed),'--out',str(report)]
            if args.audit: command.append('--audit')
            if args.strict: command.append('--strict')
            env=dict(os.environ,O4_RESET_TOKEN=token,PYTHONIOENCODING='utf-8')
            return subprocess.call(command,env=env)
        finally:
            srv.shutdown();srv.server_close();th.join();e.db.close()


if __name__=='__main__': raise SystemExit(main())
