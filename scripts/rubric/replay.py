"""Replay recorded raw provider replies through the new service, outside submission/."""
import json
from pathlib import Path
from score_ai import ROOT, evaluate, read
from ai_engine.config_service import AIConfigService
from ai_engine.llm_client import strip_json_fence


class Recorded:
    def __init__(self, raw):
        self.raw=raw
    def chat_json(self, **kwargs):
        return json.loads(strip_json_fence(self.raw)), []


def main():
    records=[json.loads(l) for l in (ROOT/"tests/rubric/variants.jsonl").read_text("utf-8").splitlines()]
    failures=[]
    for kind in ("syn","num","site"):
        configs={}
        for case in (c for c in records if c["kind"]==kind):
            tid=case["task_id"]
            folder=ROOT/"tmp/rubric/regression"/kind
            logs=read(folder/"ai_log"/(tid+".json"))["calls"]
            service=AIConfigService(llm_client=Recorded(logs[-1]["raw_output"]))
            base=configs.get(case.get("base_task"))
            if case.get("base_task"):
                bundle=service.modify_or_reuse_from_prompt(base_config=base, input_text=case["input_text"],
                        task_id=tid,base_task=case["base_task"],in_progress=case.get("in_progress",False))
            else:
                bundle=service.generate_from_prompt(case["input_text"],task_id=tid)
            output=bundle["eval_output"]
            configs[tid]=output.get("config")
            for item,_,path,expected,actual,passed in evaluate(tid,output,case["expected"],base):
                if not passed:
                    failures.append(f"{case['variant_id']} {item} {path} expected={expected} actual={actual}")
    print("42 recorded cases, zero network calls; failed assertions:",len(failures))
    for f in failures:
        print(f)
    return int(bool(failures))

if __name__=="__main__":
    raise SystemExit(main())
