"""Bound each outgoing request, including transport failures and JSON retries."""
import argparse, json, sqlite3, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

root = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root))
from ai_engine.eval_runner import run_evaluation_suite
from ai_engine.llm_client import DeepSeekClient, LLMProviderError
dbpath = root / "tmp/rubric/calls.db"
dbpath.parent.mkdir(parents=True,exist_ok=True)
with sqlite3.connect(dbpath) as db:
    db.execute("CREATE TABLE IF NOT EXISTS calls (id INTEGER PRIMARY KEY, phase TEXT, task TEXT, started TEXT DEFAULT CURRENT_TIMESTAMP)")

class Metered(DeepSeekClient):
    def _post_completions(self, payload, timeout_s):
        with sqlite3.connect(dbpath, timeout=30) as db:
            db.execute("BEGIN IMMEDIATE")
            if db.execute("SELECT COUNT(*) FROM calls").fetchone()[0] >= 150:
                raise LLMProviderError("本次审计的 150 次调用额度已用尽")
            db.execute("INSERT INTO calls (phase,task) VALUES (?,?)",(args.phase,self.task))
        return super()._post_completions(payload, timeout_s)

def run(task):
    client = Metered()
    client.task = task
    return run_evaluation_suite(args.inputs,args.out,[task],client)[0]

parser=argparse.ArgumentParser()
parser.add_argument("phase")
parser.add_argument("--inputs",default="official/06_需求评测集/inputs.json")
parser.add_argument("--out",default="submission")
parser.add_argument("--tasks",nargs="*")
args=parser.parse_args()
rows=json.loads(Path(args.inputs).read_text(encoding="utf-8-sig"))
tasks=args.tasks or [r["task_id"] for r in rows]
with ThreadPoolExecutor(max_workers=4) as executor:
    result=list(executor.map(run,[t for t in tasks if not t.startswith("M")]))
    result+=list(executor.map(run,[t for t in tasks if t.startswith("M")]))
print("Status",[(r['task_id'],r['status']) for r in result])
with sqlite3.connect(dbpath) as db:
    print("Cumulative requests",db.execute("SELECT COUNT(*) FROM calls").fetchone()[0])
sys.exit(int(any(r['status']=="failed" for r in result)))
