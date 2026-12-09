"""Register generated product photos and make a labeled review from game captures."""
import argparse
from html import escape
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps
from prepare import PACK, TARGET, WEB, read, write
from material_overlay import HERE, inventory
from collection import PENDING_BRIEFS

CAPTURES=PACK/"preview/material-browser"
FONT_PATH=Path("C:/Windows/Fonts/msyh.ttc")


def font(size):
    return ImageFont.truetype(str(FONT_PATH),size) if FONT_PATH.exists() else ImageFont.load_default(size=size)


def game_capture(key,angle,slot):
    plain=CAPTURES/f"{key}-{angle}.png"
    paired=CAPTURES/f"{key}-paired-{angle}.png"
    path=paired if key not in {"top6","dress4"} and paired.is_file() else plain
    if not path.is_file():
        return None
    cuts={"socks":.72,"shoes":.85,"bottom":.30,"top":.13,"dress":.1,"acc":0}
    stop={"socks":1,"shoes":1,"bottom":.66,"top":.57,"dress":.76,"acc":.61}
    if key in {"top6","top9"}:
        stop["top"]=.65
    if key in {"bottom2","bottom6","bottom14"}:
        stop["bottom"]=.98
    if key=="acc4":
        cuts["acc"],stop["acc"]=.47,.77
    elif key in {"acc0","acc1","acc13","acc16"}:
        stop["acc"]=.31
    elif key in {"acc3","acc9","acc15"}:
        cuts["acc"]=.14
    with Image.open(path) as source:
        reach=.32 if slot=="acc" else .28
        x1,x2=int(source.width*(.5-reach)),int(source.width*(.5+reach))
        y1,y2=int(source.height*cuts[slot]),int(source.height*stop[slot])
        return source.crop((x1,y1,x2,y2)).convert("RGBA")


def comparison(keys):
    catalog=read(TARGET/WEB/"catalog.json")["products"]
    panel=382
    canvas=Image.new("RGB",(36+panel*len(keys),820),"#edeae3")
    draw=ImageDraw.Draw(canvas)
    draw.text((18,16),"三款材质对照",font=font(25),fill="#223334")
    for i,key in enumerate(keys):
        item=catalog[key]
        left=18+panel*i
        draw.rounded_rectangle((left,62,left+panel-11,803),radius=8,fill="#f8f6f0")
        draw.text((left+13,72),item["name"],font=font(18),fill="#252d2d")
        def display(pic,x,y,w,h,label):
            draw.text((x,y),label,font=font(12),fill="#415652")
            if pic is None:
                draw.text((x+8,y+45),"机位未开放",font=font(12),fill="#415652")
                return
            draw.rectangle((x,y+22,x+w,y+h+22),fill="#f2f0ed")
            pic.thumbnail((w,h),Image.Resampling.LANCZOS)
            canvas.paste(pic,(x+(w-pic.width)//2,y+22+(h-pic.height)//2),pic)
        with Image.open(TARGET/WEB/(key+".webp")) as source:
            display(source.convert("RGBA"),left+13,104,344,241,"棚拍商品图")
        display(game_capture(key,0,item["slot"]),left+13,378,344,225,"游戏正面")
        for j,(angle,label) in enumerate(((90,"左侧"),(180,"背面"),(270,"右侧"))):
            display(game_capture(key,angle,item["slot"]),left+13+j*116,634,110,140,label)
    path=PACK/"preview/three-material-styles.png"
    canvas.save(path,optimize=True)
    print(path)


def ensure_masters(keys):
    path=HERE/"studio-masters.json"
    sources=read(path)
    designs=read(HERE/"designs.json")
    for key in keys:
        master=PACK/"designs"/key/"studio-master.png"
        prompt=master.with_name("studio-prompt.md")
        if key not in sources:
            if not designs[key].get("placement_mode"):
                raise SystemExit(f"{key}: lock the specific design before registering its studio master.")
            assert master.is_file() and prompt.is_file(),key
            sources[key]=dict(file=master.relative_to(PACK).as_posix(),generator="内置 imagegen",
                              prompt=prompt.relative_to(PACK).as_posix())
    write(path,sources)


def pending_wardrobe():
    catalog=read(TARGET/WEB/"catalog.json")["products"]
    visual_path=PACK/"preview"/"material-visual-review.json"
    visual=read(visual_path) if visual_path.is_file() else {}
    current={row["key"]:row for row in read(PACK/"preview"/"asset-verification.json")}
    slots={"top":"上装","bottom":"下装","dress":"连衣裙","shoes":"鞋履","socks":"袜品","acc":"配饰"}
    sections=[]
    for slot,title in slots.items():
        panels=[]
        for key,item in catalog.items():
            reviewed=visual.get(key,{})
            hashes={layer["file"]:layer["sha256"] for layer in current[key]["layers"]}
            if item["slot"]!=slot or key not in PENDING_BRIEFS:
                continue
            if reviewed.get("result")=="pass" and reviewed.get("layerHashes")==hashes:
                continue
            src=f"../src/frontend/assets/ai-wardrobe/{key}.webp"
            panels.append(f'<article><img src="{src}" alt="" loading="lazy"><strong>{escape(item["name"])}</strong>'
                          f'<p>{escape(PENDING_BRIEFS[key])}</p></article>')
        sections.append(f'<section><h2>{title} · {len(panels)} 款</h2><div class="grid">{"".join(panels)}</div></section>')
    (PACK/"preview/待制作款式.html").write_text(f"""<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>待制作款式</title>
<style>body{{margin:0;background:#f2eee6;color:#2d302d;font-family:"Microsoft YaHei",system-ui,sans-serif}}
main{{max-width:1420px;margin:auto;padding:34px 30px}}h1,h2{{margin-bottom:10px}}
.grid{{display:grid;grid-template-columns:repeat(auto-fit,minmax(172px,1fr));gap:12px}}
article{{background:#fffcf5;border:1px solid #d8d3c8;border-radius:5px;overflow:hidden}}
img{{height:170px;width:100%;object-fit:contain;background:#f1ede3;display:block}}
strong,p{{display:block;padding:0 12px}}strong{{margin-top:12px}}p{{line-height:1.55;font-size:14px}}
</style><main><h1>待制作款式</h1><p>缩略图为候选包的现有草稿。各条设计用于下一批锁稿。</p>
{"".join(sections)}</main></html>""",encoding="utf8")


def normal_views(key):
    views=[]
    for angle in [0,45,90,135,180,225,270,315]:
        path=CAPTURES/f"{key}-{angle}-game.png"
        if path.is_file():
            with Image.open(path) as source:
                views.append((angle,source.convert("RGB")))
    if not views:
        return
    width,height=views[0][1].size
    columns=min(len(views),4)
    rows=(len(views)+columns-1)//columns
    board=Image.new("RGB",(width*columns,(height+27)*rows),"white")
    draw=ImageDraw.Draw(board)
    for index,(angle,shot) in enumerate(views):
        assert shot.size==(width,height)
        left,top=(index%columns)*width,(index//columns)*(height+27)
        draw.text((left+9,top+1),f"{angle}°",font=font(21),fill="#202020")
        board.paste(shot,(left,top+27))
    views_label="eight" if len(views)==8 else "four"
    board.save(CAPTURES/f"{key}-{views_label}-views-game.png",optimize=True)


def review(keys,batch):
    catalog=read(TARGET/WEB/"catalog.json")["products"]
    labels=["棚拍商品图","游戏正面","游戏左侧","游戏背面","游戏右侧"]
    w,h=226,251
    plate=Image.new("RGB",(w*len(labels)+40,96+len(keys)*(h+44)),"#ece9e2")
    graphics=ImageDraw.Draw(plate)
    title_font=font(19)
    small=font(14)
    graphics.text((20,16),f"写实单品 · 第 {batch:02} 批",font=title_font,fill="#282f2d")
    for column,label in enumerate(labels):
        graphics.text((20+column*w,58),label,font=small,fill="#35514e")
    for row,key in enumerate(keys):
        normal_views(key)
        top=94+(h+44)*row
        item=catalog[key]
        graphics.text((20,top),item["name"]+" · "+item["id"],font=title_font,fill="#252d2d")
        angles=[0,90,180,270]
        for col in range(5):
            if col==0:
                with Image.open(TARGET/WEB/(key+".webp")) as source:
                    pic=source.convert("RGBA")
            else:
                pic=game_capture(key,angles[col-1],item["slot"])
            if pic is None:
                graphics.text((col*w+49,top+85),"机位未开放",font=small,fill="#555b59")
                continue
            pic.thumbnail((w-12,h),Image.Resampling.LANCZOS)
            left=20+col*w+(w-pic.width)//2
            graphics.rounded_rectangle((20+col*w,top+31,20+col*w+w-5,top+31+h),radius=4,fill="#f3f2ef")
            plate.paste(pic,(left,top+31+(h-pic.height)//2),pic)
    path=PACK/"preview"/f"material-batch-{batch:02}.png"
    plate.save(path,optimize=True)
    print(path)


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("keys",nargs="*")
    cli.add_argument("--register",action="store_true")
    cli.add_argument("--batch",type=int)
    cli.add_argument("--comparison",action="store_true")
    cli.add_argument("--pending-wardrobe",action="store_true")
    opts=cli.parse_args()
    if opts.register:
        ensure_masters(opts.keys)
    if opts.batch:
        review(opts.keys,opts.batch)
    if opts.comparison:
        comparison(opts.keys)
    if opts.pending_wardrobe:
        pending_wardrobe()
    inventory()
