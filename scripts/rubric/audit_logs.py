"""Check signed bytes, call records and validation without printing provider data."""
import argparse
import hashlib
import json
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from ai_engine.validator import validate_config


def audit(root, inputs):
    failures = []
    calls = 0
    for item in json.loads(inputs.read_bytes()):
        tid = item["task_id"]
        try:
            raw = (root / "eval_outputs" / (tid + ".json")).read_bytes()
            out = json.loads(raw)
            log = json.loads((root / "ai_log" / (tid + ".json")).read_bytes())
            assert log["output_sha256"] == hashlib.sha256(raw).hexdigest(), "SHA-256"
            assert log["input_text"] == out["input_text"] == item["input_text"], "input_text"
            assert log["output_file"] == f"eval_outputs/{tid}.json", "output_file"
            assert out["log_ref"] == f"ai_log/{tid}.json", "log_ref"
            assert out["task_id"] == log["task_id"] == tid, "task_id"
            assert log["calls"], "calls"
            for call in log["calls"]:
                calls += 1
                assert datetime.fromisoformat(call["called_at"]).utcoffset() is not None, "called_at"
                assert call["model"].strip() and call["raw_output"].strip(), "model/raw_output"
            if out["status"] in ("blocked", "clarification_required"):
                assert out["issues"], "issues"
                validation = dict(passed=False, errors=[i["message"] for i in out["issues"]])
            else:
                validation = validate_config(out["config"])
            assert all(log["validation"][k] == validation[k] for k in ("passed", "errors")), "validation"
        except (OSError, ValueError, KeyError, TypeError, AttributeError, AssertionError) as exc:
            failures.append(f"{tid}: {type(exc).__name__} {exc}")
    print(f"calls={calls} failures={len(failures)}")
    for failure in failures:
        print(failure)
    return int(bool(failures))


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--root", type=Path, default=Path("submission"))
    p.add_argument("--inputs", type=Path, default=Path("official/06_需求评测集/inputs.json"))
    args = p.parse_args()
    sys.exit(audit(args.root, args.inputs))
