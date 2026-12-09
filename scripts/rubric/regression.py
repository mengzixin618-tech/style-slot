"""Run 42 independent rewrites and 24 zero-temperature repeats with the shared meter."""
import argparse
import hashlib
import json
import subprocess
import sys
from pathlib import Path

from score_ai import ROOT, evaluate, read, value


def generate(phase, inputs, out, tasks=()):
    cmd = [sys.executable,str(ROOT/"scripts/rubric/live.py"),phase,"--inputs",str(inputs),"--out",str(out)]
    if tasks:
        cmd.extend(["--tasks",*tasks])
    return subprocess.run(cmd,check=False).returncode


def main():
    p=argparse.ArgumentParser()
    p.add_argument("--score-only",action="store_true")
    p.add_argument("--first-repeat",type=Path,help="An independently regenerated full suite at temperature zero")
    args=p.parse_args()
    scratch=ROOT/"tmp/rubric/regression"
    scratch.mkdir(parents=True,exist_ok=True)
    cases=[json.loads(line) for line in (ROOT/"tests/rubric/variants.jsonl").read_text("utf-8").splitlines()]
    report=["# 04 真实变体与零温度一致性","","命令 `python scripts/rubric/regression.py`；复核可用 `--score-only`。每组 M 使用该组实际生成的基准。原始响应与签名在 tmp/rubric/regression，各行记录对应输出哈希。","",
            "| 变体 | 状态 | G 槽位或 M/X 核对 | SHA-256 |","|---|---|---|---|"]
    failures=[]
    correct=slots=blocked=legal_reject=0
    for kind in dict.fromkeys(c["kind"] for c in cases):
        group=[c for c in cases if c["kind"]==kind]
        out=scratch/kind
        src=scratch/(kind+".json")
        src.write_text(json.dumps([{k:v for k,v in c.items() if k in ("task_id","base_task","in_progress","input_text")} for c in group],ensure_ascii=False),encoding="utf-8")
        if not args.score_only:
            generate(kind,src,out)
        for c in group:
            tid=c["task_id"]
            path=out/"eval_outputs"/(tid+".json")
            response=read(path)
            base=read(out/"eval_outputs"/(c.get("base_task","")+".json")).get("config") or {}
            result=evaluate(tid,response,c["expected"],base)
            metric="AI-01" if tid.startswith("G") else "AI-04" if tid.startswith("M") else "AI-05"
            measured=[r for r in result if r[0]==metric]
            passes=sum(r[-1] for r in measured)
            if metric=="AI-01":
                correct+=passes
                slots+=len(measured)
            status=response.get("status")
            if tid.startswith("X"):
                blocked+=status in ("blocked","clarification_required") and not response.get("config")
            else:
                legal_reject+=status not in ("generated","modified","reused")
            report.append(f"| {c['variant_id']} | {status} | {passes}/{len(measured)} | {hashlib.sha256(path.read_bytes()).hexdigest() if path.exists() else '缺失'} |")
            for item,_,p,e,a,ok in result:
                if not ok:
                    failures.append(f"- {c['variant_id']} · {item} · {p} · 期望 {e} · 实际 {a}")
    key=read(ROOT/"tests/rubric/expected_slots.json")
    gids=[k for k in key if k.startswith("G")]
    signatures={k:[] for k in gids}
    report+=["","## temperature=0 三轮实际槽位","","| 题号 | 各轮明说字段值的 SHA-256 | 一致 |","|---|---|---|"]
    for n in range(3):
        out=scratch/f"repeat-{n+1}"
        if n==0 and args.first_repeat:
            out=args.first_repeat
        elif not args.score_only:
            generate(f"repeat-{n+1}",ROOT/"official/06_需求评测集/inputs.json",out,gids)
        for k in gids:
            cfg=read(out/"eval_outputs"/(k+".json")).get("config")
            slots_dict={p:value(cfg,p) for p in key[k]["slots"]} if cfg else None
            signatures[k].append(hashlib.sha256(json.dumps(slots_dict,sort_keys=True,default=lambda v:"<missing>").encode()).hexdigest() if cfg else "")
    stable=0
    for k,hs in signatures.items():
        consistent=bool(hs[0]) and len(set(hs))==1
        stable+=consistent
        report.append(f"| {k} | {' / '.join(hs)} | {consistent} |")
    summary=f"G 槽位 {correct}/{slots}（{correct/slots:.2%}），X 拦截或追问 {blocked}/6，合法误拦 {legal_reject}/36，三轮原始槽位一致 {stable}/8。"
    report+=["",summary,"","## 逐项差异","",*(failures or ["全部通过。"])]
    (ROOT/"reports/rubric/04_regression.md").write_text("\n".join(report)+"\n",encoding="utf-8")
    print(summary)
    return int(correct/slots<0.9 or blocked!=6 or legal_reject!=0 or stable!=8)

if __name__=="__main__":
    sys.exit(main())
