"""Print reproducible integrity checks and redacted G3 scan locations; never print matches."""
import hashlib
import json
import re
from collections import Counter
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
root=ROOT/"submission"
patterns={
    "密钥候选":r"(?:sk-[A-Za-z0-9_-]{16,}|AKIA[A-Z0-9]{16}|gh[pousr]_[A-Za-z0-9_]{30,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)",
    "checker 标识":r"(?i)__chk_|\bchk\b",
    "品牌候选":r"(?i)shein|zara|\bnike\b|adidas|chanel|gucci|uniqlo|louis vuitton|耐克|阿迪达斯|优衣库",
    "节日候选":r"(?i)Christmas|Ramadan|\bEid\b|Easter|Thanksgiving|Diwali|Hanukkah|圣诞|斋月|开斋节|感恩节|复活节|排灯节|光明节"
}
lines=["# G3 提交内容扫描","","命令：python scripts/rubric/gates.py。各条只记录种类、相对路径、行号。官方工具的输出、校验词表与实际展示须人工区分。图片另看实际页面与截图。",""]
hist=Counter()
for f in sorted(root.rglob("*")):
    if not f.is_file() or f.suffix.lower() not in {".json",".py",".js",".html",".css",".md",".csv",".txt",".ts",".sh",".ps1",".yml"}:
        continue
    txt=f.read_text(encoding="utf-8-sig",errors="replace").splitlines()
    for category,pattern in patterns.items():
        hits=[str(n) for n,l in enumerate(txt,1) if re.search(pattern,l)]
        if hits:
            hist[category]+=len(hits)
            lines.append(f"- {category} · {f.relative_to(root).as_posix()} · L"+", L".join(hits))
(ROOT/"reports/rubric/G3.md").write_text("\n".join(lines)+"\n",encoding="utf-8")
print("G3 matched lines",dict(hist))
bad=[]
items=json.loads((root/"evidence.json").read_bytes())["items"]
for key,rows in items.items():
    for item in rows:
        if "path" in item:
            p=(root/item["path"]).resolve()
            if not p.is_relative_to(root) or not p.is_file():
                bad.append((key,item["path"]))
print("evidence file refs",sum("path" in e for rows in items.values() for e in rows),"invalid",bad)
files=json.loads((ROOT/"official/文件校验清单.json").read_bytes())["files"]
drift=[f["path"] for f in files if hashlib.sha256((ROOT/"official"/f["path"]).read_bytes()).hexdigest()!=f["sha256"]]
print("official manifest",len(files),"hash mismatches",len(drift))
for p in drift: print("manifest mismatch",p)
raise SystemExit(int(bool(bad or hist["密钥候选"] or drift)))
