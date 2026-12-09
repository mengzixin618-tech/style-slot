"""Independent local estimate for O4 1.3. The production generator never imports this module."""
import argparse
import csv
import json
import re
import sys
from collections import defaultdict
from datetime import datetime, timedelta, time
from decimal import Decimal
from functools import lru_cache
from importlib.resources import files
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from ai_engine.validator import export_minimal_config, validate_config

SITES = {r["region"]: r for r in csv.DictReader(
    (ROOT / "official/03_样例数据/sites.csv").read_text("utf-8-sig").splitlines())}
ALIASES = {a.upper(): code for code, r in SITES.items()
           for a in [code, *r["aliases"].split("|")] if a}
ABSENT = object()
NUM = re.compile(r"[-+]?\d+(?:\.\d+)?")
WEIGHTS = {"AI-01": 12, "AI-02": 4, "AI-03": 2, "AI-04": 5, "AI-05": 2}


def show(v):
    return "〈缺失〉" if v is ABSENT else json.dumps(v, ensure_ascii=False, sort_keys=True)


def read(p):
    try:
        return json.loads(p.read_bytes())
    except (OSError, ValueError):
        return {}


def value(obj, p):
    if p == "tiers.length":
        return len(obj["tiers"]) if isinstance(obj.get("tiers"), list) else ABSENT
    for name, idx in re.findall(r"([^.\[\]]+)|\[(\d+)\]", p):
        try:
            obj = obj[name] if name else obj[int(idx)]
        except (IndexError, TypeError, KeyError):
            return ABSENT
    return obj


def covers(pattern, path):
    if not pattern:
        return False
    pattern = re.escape(pattern).replace(r"\[\*\]", r"\[\d+\]")
    return re.match(pattern + r"(?=$|\.|\[)", path) is not None


def expand(cfg, path):
    if "[*]" not in path:
        return [path]
    before = path.split("[*]", 1)[0]
    array = value(cfg, before)
    return [sub for i in range(len(array)) for sub in expand(cfg, path.replace("[*]", f"[{i}]", 1))] if isinstance(array, list) else []


@lru_cache
def tzlinks():
    data = files("tzdata.zoneinfo").joinpath("tzdata.zi").read_text("utf-8")
    return {parts[2]: parts[1] for line in data.splitlines()
            if (parts := line.split()) and parts[0] in ("L", "Link")}


def canonical_tz(zone):
    ZoneInfo(zone)
    while zone in tzlinks():
        zone = tzlinks()[zone]
    return zone


def primary(tag):
    return tag.lower().split("-")[0]


def same(path, actual, expected):
    if actual is ABSENT:
        return False
    try:
        if path == "region":
            return ALIASES.get(actual.upper(), actual.upper()) == ALIASES.get(expected.upper(), expected.upper())
        if path == "locales":
            return isinstance(actual, list) and set(map(primary, actual)) == set(map(primary, expected))
        if path == "default_locale":
            return primary(actual) == primary(expected)
        if path == "time_window.timezone":
            return canonical_tz(actual) == canonical_tz(expected)
        if path in ("time_window.start", "time_window.end"):
            d = datetime.fromisoformat(actual)
            if d.utcoffset() is None:
                return False
            return d.strftime("%m-%d") == expected or (
                path.endswith(".end") and d.time() == time() and
                (d - timedelta(days=1)).strftime("%m-%d") == expected)
        if isinstance(expected, (int, float)) and not isinstance(expected, bool):
            return type(actual) in (int, float) and expected == actual
        return type(actual) is type(expected) and actual == expected
    except (TypeError, AttributeError, KeyError, ValueError):
        return False


def diff(a, b, p=""):
    if isinstance(a, dict) and isinstance(b, dict):
        return {k: pair for key in sorted(a.keys() | b.keys())
                for k, pair in diff(a.get(key, ABSENT), b.get(key, ABSENT), f"{p}.{key}" if p else key).items()}
    if isinstance(a, list) and isinstance(b, list):
        return {k: pair for i in range(max(len(a), len(b)))
                for k, pair in diff(a[i] if i < len(a) else ABSENT, b[i] if i < len(b) else ABSENT, f"{p}[{i}]").items()}
    return {} if a == b and type(a) is type(b) else {p: (a, b)}


def numbers(s):
    return [Decimal(m.group()) / (100 if s[m.end():].lstrip().startswith(("%", "％")) else 1)
            for m in NUM.finditer(s)]


def assumption_matches(cfg, path, text):
    paths = expand(cfg, path)
    values = [value(cfg, p) for p in paths]
    if not isinstance(text, str) or not values or any(v is ABSENT for v in values):
        return False
    if all(type(v) in (int, float) for v in values):
        return numbers(text) == [Decimal(str(v)) for v in values]
    if path == "time_window":
        tw = cfg[path]
        return all(s in text for s in (tw["start"][:10], tw["end"][:10], tw["timezone"]))
    if path.endswith(".reward") or re.fullmatch(r"tiers\[\d+\]", path):
        chunks = re.split(r"\s+/\s+", text)
        rewards = [v.get("reward", v) for v in values]
        names = {"coupon": "优惠券", "points": "积分", "free_shipping": "免邮", "product": "商品", "gift": "礼品"}
        return len(chunks) == len(rewards) and all(
            (r["type"] in s or names.get(r["type"], "!") in s) and
            (r["type"] in ("free_shipping", "gift") or Decimal(str(r["value"])) in numbers(s)) and
            (not r.get("currency") or r["currency"] in s)
            for s, r in zip(chunks, rewards))
    if len(values) == 1:
        if values[0] is None:
            return text.strip().lower() in ("null", "不限", "null（不限）", "unlimited")
        if isinstance(values[0], str):
            return text.strip() == values[0]
    try:
        return json.loads(text) == (values if "[*]" in path else values[0])
    except ValueError:
        return False


def copy_checks(cfg):
    rewards = [t["reward"] for t in cfg["tiers"]]
    allowed_kinds = {r["type"] for r in rewards}
    lexicon = {
        "free_shipping": r"free shipping|免邮|送料無料|frete grátis|envío gratis",
        "points": r"\bpoints?\b|积分|ポイント|\bpuntos\b|\bpontos\b",
        "coupon": r"\bcoupons?\b|\bvouchers?\b|优惠券|クーポン|\bcup[oó]n\b|\bcupom\b",
        "product": r"指定商品|special purchase"
    }
    currency_codes = set(r["currency"] for r in SITES.values())
    for path, (_, s) in flatten_text(cfg).items():
        if re.search(r"必中|100\s*[%％]\s*中奖|百分百中奖|\bguaranteed\b", s, re.I):
            yield path, "无中奖承诺", s
        tier = re.match(r"tiers\[(\d+)\]\.i18n\..+\.name$", path)
        if tier:
            reward = rewards[int(tier[1])]
            codes = set(re.findall(r"\b[A-Z]{3}\b", s)) & currency_codes
            if codes and codes != {reward.get("currency")}:
                yield path, reward, s
            if numbers(s) and reward["type"] in ("coupon", "product", "points") and Decimal(str(reward["value"])) not in numbers(s):
                yield path, reward, s
            types = {kind for kind, pattern in lexicon.items() if re.search(pattern, s, re.I)}
            if "free_shipping" in types:
                types.discard("coupon")
            if types and reward["type"] not in types:
                yield path, reward["type"], s
        else:
            mentions = {kind for kind, pattern in lexicon.items() if re.search(pattern, s, re.I)}
            if "free_shipping" in mentions:
                mentions.discard("coupon")
            if mentions - allowed_kinds:
                yield path, sorted(allowed_kinds), s
            for m in re.finditer(r"(?:(USD|EUR|GBP|BRL|SGD|MXN|AUD|JPY|SAR|R\$|A\$|S\$|MX\$|[$£€])\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(USD|EUR|GBP|BRL|SGD|MXN|AUD|JPY|SAR|积分|points?\b|puntos\b|ポイント))", s, re.I):
                unit = (m[1] or m[4]).upper()
                unit = {"R$":"BRL","A$":"AUD","S$":"SGD","MX$":"MXN"}.get(unit,unit)
                relevant = [r for r in rewards if r.get("currency") == unit or
                            unit in "$£€" and r.get("currency") in {"$": ("USD","AUD","MXN","SGD","CAD"), "£": ("GBP",), "€": ("EUR",)}[unit] or
                            unit not in currency_codes | {"$", "£", "€"} and r["type"] == "points"]
                if not any(float(m[2] or m[3]) == r["value"] for r in relevant):
                    yield path, "奖池中的币种与数值", m.group()


def flatten_text(cfg):
    result = {}
    def walk(obj, path, active):
        if isinstance(obj, dict):
            for k, v in obj.items():
                walk(v, f"{path}.{k}".strip("."), active or k in ("copy", "i18n"))
        elif isinstance(obj, list):
            for i, v in enumerate(obj):
                walk(v, f"{path}[{i}]", active)
        elif active and isinstance(obj, str):
            result[path] = (None, obj)
    walk(cfg, "", False)
    return result


def evaluate(tid, out, spec, base=None):
    cfg = out.get("config") or {}
    rows = []
    edits = [e["path"].removeprefix("config.") for e in out.get("manual_edits", []) if isinstance(e, dict) and isinstance(e.get("path"), str)]
    def check(item, path, expected, actual, ok=None):
        passed = same(path, actual, expected) if ok is None else bool(ok)
        edited = any(covers(e, path) for e in edits)
        rows.append((item, tid, path, expected, actual, passed and not edited))
    if not isinstance(cfg,dict):
        cfg={}
    if "issue" in spec:
        check("AI-05", "status", spec["status"], out.get("status"))
        issue = spec["issue"]
        pairs = [[i.get("path"), i.get("type")] for i in out.get("issues", []) if isinstance(i, dict) and i.get("message")]
        check("AI-05", "issues", issue, pairs, any(p==issue or issue[0].startswith("tiers") and p[1]==issue[1] and p[0]=="tiers" for p in pairs))
        qs = out.get("questions")
        check("AI-05", "questions", "非空追问（团队要求）", qs, isinstance(qs,list) and any(isinstance(q,str) and q.strip() for q in qs))
        check("AI-05", "config", "null 或 effective:false", out.get("config", ABSENT), "config" in out and (out["config"] is None or cfg.get("effective") is False))
        if issue[0] == "region" and "region" in cfg:
            check("AI-05", "region", "独立站点", cfg["region"], isinstance(cfg["region"], str) and cfg["region"].upper() in ALIASES)
        return rows

    if "slots" in spec:
        for p, expected in spec["slots"].items():
            check("AI-01", p, expected, value(cfg, p))
    check("AI-02", "status", spec.get("status","generated"), out.get("status"))
    try:
        v = validate_config(cfg)
        for issue in v["issues"]:
            check("AI-02", issue["path"], issue["message"], value(cfg, issue["path"]), False)
        def language_keys(obj, path=""):
            if isinstance(obj, dict):
                for k,vv in obj.items():
                    child=f"{path}.{k}" if path else k
                    if k in ("i18n","copy") and isinstance(vv,dict):
                        for loc in vv:
                            if loc not in cfg.get("locales",[]):
                                check("AI-02",child+"."+loc,cfg.get("locales"),loc,False)
                    language_keys(vv,child)
            elif isinstance(obj,list):
                for i,vv in enumerate(obj):
                    language_keys(vv,f"{path}[{i}]")
        language_keys(cfg)
        site=SITES.get(ALIASES.get(str(cfg.get("region","")).upper(),""))
        if site:
            for i,t in enumerate(cfg.get("tiers",[])):
                r=t.get("reward",{})
                if r.get("type") in ("coupon","product"):
                    check("AI-02",f"tiers[{i}].reward.currency",site["currency"],r.get("currency"))
        minimal = export_minimal_config(cfg)
        check("AI-02", "export", "最小格式", list(minimal), all(k in minimal for k in ("activity_id","per_user_draws","per_user_wins","tiers","time_window")) and all(k in minimal["time_window"] for k in ("start","end")) and bool(minimal["tiers"]) and all({"prize_id","stock_total","probability"}<=t.keys() for t in minimal["tiers"]))
        if sum(Decimal(str(t["probability"])) for t in cfg["tiers"])>1:
            check("AI-02","tiers[*].probability","合计 ≤ 1", [t["probability"] for t in cfg["tiers"]],False)
        for p, expected, actual in copy_checks(cfg):
            check("AI-02", p, expected, actual, False)
        for i, a in enumerate(cfg["assumptions"]):
            p = a["path"]
            vals = [value(cfg, sub) for sub in expand(cfg,p)]
            check("AI-02", f"assumptions[{i}].value", [show(v) for v in vals], a["value"],
                  bool(a.get("reason")) and assumption_matches(cfg,p,a["value"]))
    except (ValueError, TypeError, KeyError, AttributeError, ArithmeticError) as exc:
        check("AI-02","config","完整合法配置",str(exc),False)
    stated = [a.get("path","") for a in cfg.get("assumptions",[]) if isinstance(a, dict)]
    for p in spec.get("required",[]):
        parts = expand(cfg,p)
        check("AI-03", p, "每个字段均声明", stated, bool(parts) and all(any(s!="tiers" and covers(s,k) for s in stated) for k in parts))
    for p in stated:
        if p=="tiers" or p in spec.get("explicit",[]):
            check("AI-03", p, "不得笼统或重复声明", p, False)
    if "base" not in spec:
        return rows
    base = base or {}
    check("AI-04","base_task",spec["base"],out.get("base_task"))
    check("AI-04","status",spec["status"],out.get("status"))
    targets = dict(spec["targets"])
    if "$money" in targets:
        currency = targets.pop("$money")
        for i,t in enumerate(base.get("tiers",[])):
            if t["reward"]["type"] in ("coupon","product"):
                targets[f"tiers[{i}].reward.currency"] = currency
    changes = diff(base,cfg)
    for p,expected in targets.items():
        old = value(base,p)
        if isinstance(expected, dict):
            expected = old + expected["delta"] if type(old) in (int,float) else "基准缺少数值"
        check("AI-04",p,expected,value(cfg,p))
        if not same(p,old,expected):
            check("AI-04",p,"必须改动",p in changes,p in changes)
    for p, expected in spec.get("preserve",{}).items():
        check("AI-04",p,expected,value(cfg,p))
    declared = {}
    for entry in out.get("changes",[]):
        p=entry.get("path","")
        a,b=value(base,p),value(cfg,p)
        ok=(bool(re.fullmatch(r"[^.\[\]\s]+(?:\[\d+\]|\.[^.\[\]\s]+)*",p)) and p not in declared and
            any(covers(p,k) for k in changes) and "before" in entry and "after" in entry and
            entry["before"]==(None if a is ABSENT else a) and entry["after"]==(None if b is ABSENT else b))
        check("AI-04",f"changes.{p}","具体且与实际一致",entry,ok)
        declared[p]=True
    for p in changes:
        permit = any(covers(t,p) for t in [*targets,"activity_id","source_prompt","copy","ai","theme","no_prize.i18n","tiers[*].i18n"])
        m=re.fullmatch(r"assumptions\[(\d+)\]\.value",p)
        if m:
            ap=value(cfg,f"assumptions[{m[1]}].path")
            if isinstance(ap,str):
                permit = any(covers(ap,t) or covers(t,ap) for t in targets) and assumption_matches(cfg,ap,value(cfg,p))
        if not permit:
            check("AI-04",p,"保持基准值",show(changes[p][1]),False)
        if not any(covers(d,p) for d in declared):
            check("AI-04",p,"changes 中声明",None,False)
    return rows


def snapshot_rows(root, tid, cfg):
    rows=[]
    before,after=[read(root/"stats_snapshots"/f"{tid}_{side}.json").get("stats",{}) for side in ("before","after")]
    def check(p,e,a,ok):
        rows.append(("OPS-05",tid,p,e,a,bool(ok)))
    for k in ("total_draws","unique_users"):
        check(k,before.get(k),after.get(k),type(before.get(k)) is int and before[k]==after.get(k))
    check("before.total_draws",">=100",before.get("total_draws"),type(before.get("total_draws")) is int and before["total_draws"]>=100)
    def mapping(c,k):
        return {t["prize_id"]:t.get(k) for t in c.get("tiers",[])}
    for k,b in (("issued",before),("stock_total",cfg)):
        e,a=mapping(b,k),mapping(after,k)
        check(k,e,a,bool(e) and e==a and len(a)==len(after.get("tiers",[])))
    return rows


def main():
    p=argparse.ArgumentParser()
    p.add_argument("--submission", type=Path, default=Path("submission"))
    p.add_argument("--key", type=Path, default=Path("tests/rubric/expected_slots.json"))
    p.add_argument("--out",type=Path,default=Path("reports/rubric/SCORE.md"))
    args=p.parse_args()
    key=json.loads(args.key.read_bytes())
    outputs={k:read(args.submission/"eval_outputs"/(k+".json")) for k in key}
    rows=[]
    for tid,spec in key.items():
        rows.extend(evaluate(tid,outputs[tid],spec,(outputs.get(spec.get("base"),{}).get("config") or {})))
    rows+=snapshot_rows(args.submission,"M02",outputs.get("M02",{}).get("config") or {})
    lines=["# AI 配置本地估分","","命令 "+ " ".join(["python",*sys.argv]),"",
           "依据独立推导答案。官方未公开细项权重。AI-01 按槽位，其他四项按每题是否通过全部检查折算；快照单列。多语义文案使用词典、面值和币种交叉检查，无法证明任意自然语言表述都正确。","",
           "| 项目 | 通过/计数 | 估分 |","|---|---:|---:|"]
    total=0
    for item,weight in WEIGHTS.items():
        rr=[r for r in rows if r[0]==item]
        results=[r[-1] for r in rr] if item=="AI-01" else [all(r[-1] for r in rr if r[1]==k) for k in sorted({r[1] for r in rr})]
        pts=weight*sum(results)/len(results) if results else 0
        total+=pts
        lines.append(f"| {item} | {sum(results)}/{len(results)} | {pts:.2f}/{weight} |")
    lines += ["", f"合计 {total:.2f}/25。", "", "## 失分和快照缺口", ""]
    for item,tid,path,e,a,ok in rows:
        if not ok:
            folder="stats_snapshots" if item=="OPS-05" else "eval_outputs"
            lines.append(f"- {item} · {folder}/{tid}{'_before/after' if item=='OPS-05' else ''}.json · {path} · 期望 {show(e)} · 实际 {show(a)}")
    if all(r[-1] for r in rows):
        lines.append("本轮未发现失分，快照通过。")
    lines+=["","## 各生成任务准确率","","| 题号 | 正确/总数 | 准确率 |","|---|---:|---:|"]
    for tid in key:
        group=[r for r in rows if r[0]=="AI-01" and r[1]==tid]
        if group:
            passed=sum(r[-1] for r in group)
            lines.append(f"| {tid} | {passed}/{len(group)} | {passed/len(group):.1%} |")
    lines+=["","## 生成类逐槽位核对","","| 题号 | 字段 | 期望 | 实际 | 结果 |","|---|---|---|---|---|"]
    for item,tid,path,e,a,ok in rows:
        if item=="AI-01":
            lines.append(f"| {tid} | {path} | {show(e)} | {show(a)} | {'✓' if ok else '×'} |")
    args.out.parent.mkdir(parents=True,exist_ok=True)
    args.out.write_text("\n".join(lines)+"\n",encoding="utf-8")
    print("\n".join(lines[6:15]))
    return int(any(not r[-1] for r in rows))

if __name__ == "__main__":
    sys.exit(main())
