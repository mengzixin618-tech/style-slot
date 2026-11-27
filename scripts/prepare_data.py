"""Copy licensed organizer catalog locally; no external network or fake products."""
import shutil
from pathlib import Path

root = Path(__file__).resolve().parent.parent
target = root/'data/catalog.csv'
if not target.exists():
    matches = list((root/'official').rglob('catalog.csv'))
    if len(matches) != 1:
        raise SystemExit('请从比赛官网下载 O4.zip，解压到 official/；或将 catalog.csv 放到 data/catalog.csv。')
    target.parent.mkdir(exist_ok=True)
    shutil.copyfile(matches[0], target)
print('catalog ready')
