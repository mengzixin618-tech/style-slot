"""Build and verify the assets selected by the two runtime manifests."""
import argparse
import csv
import hashlib
from pathlib import Path
from PIL import Image, ImageOps
from prepare import PACK, SOURCE, TARGET, TURN, WEB, read, write
from material_overlay import restore

HERE = Path(__file__).resolve().parent
MASTER_INDEX = HERE/"studio-masters.json"


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def new_product(design, old, key):
    return dict(id=design["id"], sku=design["id"], name=design["name"], en=design["en"],
                short_en=design["en"], slot=old["slot"], color=design["color"], tags=design["tags"],
                description=design["description"], description_en=design["description_en"], design=key)


def migrate_configs(original, products):
    id_map = {old["id"]: products[key]["id"] for key, old in original.items()}
    def migrate(value):
        if isinstance(value,list):
            return [migrate(item) for item in value]
        if isinstance(value,dict):
            return {id_map.get(k,k):migrate(v) for k,v in value.items()}
        if isinstance(value,str):
            return id_map.get(value,value)
        return value
    for path in (SOURCE/"configs").glob("*.json"):
        value=read(path)
        new=migrate(value)
        if new!=value:
            write(TARGET/"configs"/path.name,new)


def contain_product(photo, size):
    """Fit the whole product and extend the seamless studio background at the edges."""
    width,height=size
    photo=ImageOps.contain(photo,size,method=Image.Resampling.LANCZOS)
    w,h=photo.size
    left,top=(width-w)//2,(height-h)//2
    right,bottom=width-w-left,height-h-top
    result=Image.new("RGB",size)
    result.paste(photo,(left,top))
    if left:
        result.paste(photo.crop((0,0,1,h)).resize((left,h)),(0,top))
    if right:
        result.paste(photo.crop((w-1,0,w,h)).resize((right,h)),(left+w,top))
    if top:
        result.paste(photo.crop((0,0,w,1)).resize((w,top)),(left,0))
    if bottom:
        result.paste(photo.crop((0,h-1,w,h)).resize((w,bottom)),(left,top+h))
    return result


def export_main_photo(master, original, target, framing="crop"):
    """Fit a generated studio photo to the original display canvas."""
    with Image.open(original) as previous:
        size=previous.size
    with Image.open(master) as generated:
        if generated.format!="PNG":
            raise ValueError(f"Expected a PNG studio master: {master}")
        source_size=generated.size
        source=generated.convert("RGB")
        if framing=="contain":
            photo=contain_product(source,size)
        else:
            photo=ImageOps.fit(source,size,method=Image.Resampling.LANCZOS)
        photo.save(target,quality=94,method=6)
    with Image.open(target) as result:
        if result.size!=size or result.mode!="RGB":
            raise ValueError(f"Incorrect main photo canvas: {target}")
    return dict(file=target.relative_to(TARGET).as_posix(),size=list(size),sha256=sha(target),
                old_sha256=sha(original),width_height_match=True,
                studio_master=master.relative_to(PACK).as_posix(),studio_master_sha256=sha(master),
                studio_master_size=list(source_size),framing=framing,method="generated studio photography")


def build(keys, main_only=False):
    designs=read(HERE/"designs.json")
    old=read(SOURCE/WEB/"catalog.json")
    sources=read(MASTER_INDEX)
    masters={}
    for key in keys:
        if key not in old["products"] or key not in designs:
            raise ValueError(key)
        if key not in sources:
            raise SystemExit(f"{key}: register a generated studio master in {MASTER_INDEX.name} before building.")
        master=(PACK/sources[key]["file"]).resolve()
        if not master.is_relative_to(PACK/"designs") or not master.is_file():
            raise SystemExit(f"{key}: studio master is missing: {master}")
        masters[key]=master
    new=read(TARGET/WEB/"catalog.json")
    manifest=[]
    record_path=PACK/"preview"/"asset-verification.json"
    by_key={row["key"]:row for row in read(record_path)} if record_path.exists() else {}
    if main_only and not set(keys).issubset(by_key):
        raise SystemExit("--main-only requires existing trial-layer verification for each requested item.")
    for key in keys:
        design=designs[key]
        print(key, design["name"], flush=True)
        old_product=old["products"][key]
        new["products"][key]=new_product(design,old_product,key)
        original=SOURCE/WEB/f"{key}.webp"
        target=TARGET/WEB/f"{key}.webp"
        if main_only or key=="top5":
            layers=by_key[key]["layers"]
            assert all(sha(TARGET/layer["file"])==layer["sha256"] for layer in layers), key
        else:
            layers=restore(key)
        previous_main=by_key.get(key,{}).get("main",{})
        framing=sources[key].get("framing","crop")
        if (previous_main.get("studio_master_sha256")==sha(masters[key])
                and previous_main.get("framing","crop")==framing
                and target.is_file() and sha(target)==previous_main.get("sha256")):
            main_photo=previous_main
        else:
            main_photo=export_main_photo(masters[key],original,target,framing)
        row=dict(key=key,id=design["id"],main=main_photo,layers=layers)
        assert row["main"]["sha256"]!=row["main"]["old_sha256"]
        by_key[key]=row
    write(TARGET/WEB/"catalog.json",new)
    migrate_configs(old["products"],new["products"])
    for key,old_product in old["products"].items():
        if key in by_key:
            manifest.append(by_key[key])
    write(record_path,manifest)
    if not main_only and set(masters)==set(old["products"]):
        write(PACK/"preview"/"运营商品池.json",{"photo":[item["id"] for item in new["products"].values()],
            "metadata":{new["products"][key]["id"]:dict(markets=[],season="常设",available=True) for key in new["products"]}})
    fields=["技术键","原商品编号","原商品名","新商品编号","新中文名","新英文名","主图宽","主图高"]
    with (PACK/"preview"/"新旧商品对应.csv").open("w",encoding="utf-8-sig",newline="") as stream:
        writer=csv.writer(stream)
        writer.writerow(fields)
        for entry in manifest:
            key=entry["key"]
            writer.writerow([key,old["products"][key]["id"],old["products"][key]["name"],
                             new["products"][key]["id"],new["products"][key]["name"],new["products"][key]["en"],*entry["main"]["size"]])
    print("Exported",len(masters),"generated main photos",flush=True)


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("keys",nargs="*")
    cli.add_argument("--main-only",action="store_true",help="Export the generated photos and preserve existing try-on layers")
    opts=cli.parse_args()
    build(opts.keys or list(read(MASTER_INDEX)),opts.main_only)
