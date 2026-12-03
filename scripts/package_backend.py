"""Package the backend handoff using an explicit source allowlist."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root=Path(__file__).resolve().parent.parent
out=root/'output/style-slot-backend.zip'
out.parent.mkdir(exist_ok=True)
files=[]
for folder in ('backend','contracts','configs','docs','scripts','tests','.github'):
    files.extend(p for p in (root/folder).rglob('*') if p.is_file() and '__pycache__' not in p.parts)
files.extend((root/'ai_engine').glob('*.py'))
files.extend(root/name for name in ('frontend/assets/ai-wardrobe/catalog.json',))
files.extend(root/f for f in ('README.md','requirements.txt','start.ps1','start.sh','.env.example','.gitignore','.gitattributes'))
with ZipFile(out,'w',ZIP_DEFLATED) as z:
    for p in sorted(files): z.write(p,p.relative_to(root).as_posix())
print(f'{out.name}: {len(files)} source files; no organizer data, credentials, database or virtual environment')
