"""Generate local previews and the submission asset inventory from the finished candidate."""
from html import escape
from pathlib import Path
from prepare import PACK, ORIGINAL, SOURCE, TARGET, WEB, TURN, read, write
from build import MASTER_INDEX, sha

PREVIEW = PACK/"preview"
ASSETS = "../src/frontend/assets/ai-wardrobe/"
CATEGORIES = {"top":"上衣与外套","bottom":"下装","dress":"连衣裙","shoes":"鞋履","socks":"袜子","acc":"配饰"}

STYLE = """
*{box-sizing:border-box}
:root{color-scheme:light;--page:#eeece6;--surface:#f8f6f0;--ink:#252c2c;--muted:#555d58;--line:#cccac0}
body{margin:0;background:var(--page);color:var(--ink);font-family:"Microsoft YaHei","PingFang SC",system-ui,sans-serif}
main{max-width:1510px;margin:auto;padding:45px clamp(17px,4vw,64px) 80px}
a{color:#27595b;text-underline-offset:4px}a:hover{color:#9b4062}
header{padding-bottom:24px;border-bottom:1px solid var(--line)}h1{font-size:clamp(28px,5vw,58px);margin:9px 0}
h2{margin:40px 0 13px}p{line-height:1.65}small,.sub,figcaption{color:var(--muted)}
nav,.links{display:flex;flex-wrap:wrap;gap:14px 23px;margin:15px 0}
.cta{background:#284c4a;border:1px solid #284c4a;color:#fff;padding:8px 14px;text-decoration:none;border-radius:3px}
.cta:hover{color:white;background:#40615c}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:13px}
.tile{background:var(--surface);border:1px solid var(--line);border-radius:6px;overflow:hidden}
.tile a{display:block}.tile img{width:100%;height:auto;aspect-ratio:1;object-fit:contain;background:#f4f0e7;display:block}
.copy{padding:12px}.copy strong{display:block;font-size:15px}.copy small{font-family:ui-monospace,monospace}
.views{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin-top:24px}
figure{margin:0}figure a{display:block;background:#f8f6f0;border-radius:5px;overflow:hidden}
figure img{width:100%;height:clamp(200px,25vw,385px);object-fit:contain;display:block}
figcaption{font-size:14px;padding:8px 4px}.chips{display:flex;gap:12px;flex-wrap:wrap;margin:20px 0}
.chip{display:flex;align-items:center;gap:8px;font-family:ui-monospace,monospace}
.chip i{display:inline-block;width:21px;height:21px;border-radius:50%;border:1px solid #0003}
.inspect{display:flex;gap:12px;flex-wrap:wrap;margin:25px 0}.inspect img{width:130px;height:95px;object-fit:contain;background:#f8f6f0}
.review-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,390px),1fr));gap:18px;margin-top:24px}
.review{background:var(--surface);border:1px solid var(--line);border-radius:6px;padding:16px}
.review h2{margin:0 0 4px}.pair{display:grid;grid-template-columns:1.9fr 1fr;gap:10px;align-items:start;margin-top:15px}
.pair img{height:auto;max-height:600px}
@media(max-width:850px){.views{grid-template-columns:repeat(2,1fr)}figure img{height:250px}}
@media(max-width:440px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}.copy{padding:8px}}
"""


def html(name,title,markup):
    (PREVIEW/name).write_text(f"""<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(title)}</title><style>{STYLE}</style>
<main>{markup}</main></html>\n""",encoding="utf8")


def link(path,label,cls=""):
    return f'<a href="{escape(path,quote=True)}" class="{cls}">{escape(label)}</a>'


def figure(path,label):
    return f'<figure><a href="{path}"><img src="{path}" alt="{escape(label)}"></a><figcaption>{escape(label)}</figcaption></figure>'


def render_sample(key, catalog):
    product=catalog["products"][key]
    design=read(PACK/"designs"/key/"design.json")
    shots=[(ASSETS+key+".webp","商品主图"),(f"captures/{key}-front.png","模特正面"),
           (f"captures/{key}-left.png","模特侧面"),(f"captures/{key}-back.png","模特背面"),
           (f"captures/{key}-outfit.png","实际导出的造型卡")]
    palette="".join(f'<span class="chip"><i style="background:{design[c]}"></i>{design[c]}</span>' for c in ("body","trim","thread"))
    assets=[("embroidery.png","刺绣贴图"),("repeat.png","可平铺纹样")] if key=="socks0" else [
        ("palette.png","衣身和深青领配色"),("crew-neck.png","圆领稿"),("embroidery.png","三方格刺绣")]
    source_art="".join(f'<a href="../designs/{key}/{file}"><img src="../designs/{key}/{file}" alt="{label}" title="{label}"></a>'
                       for file,label in assets)
    evidence=[(f"captures/{key}-{shot}.png",label) for shot,label in [
        ("right","另一侧"),("details","商品详情"),("tag","开袋吊牌"),("share","分享卡"),("ops","运营选品")]]
    if key=="top5":
        evidence.append(("captures/top5-first-prize.png","一等奖实发"))
    html(key+".html",product["name"]+" · 样品对照",
         f"""<header>{link("index.html","返回参赛候选预览")}
<h1>{escape(product["name"])}</h1><div class="sub">{escape(product["en"])} · {product["id"]}</div>
<p>{escape(product["description"])}</p><div class="chips">{palette}</div></header>
<div class="views">{''.join(figure(*item) for item in shots)}</div>
<nav>{''.join(link(*item) for item in evidence)}</nav>
<h2>设计原稿</h2><div class="inspect">{source_art}</div>""")


def photo_review(catalog, sources):
    panels=[]
    checks={row["key"]:row["main"] for row in read(PREVIEW/"asset-verification.json")}
    for key in sources:
        item=catalog["products"][key]
        main=checks.get(key,{})
        if main.get("method")!="generated studio photography":
            continue
        detail=figure(f"captures/{key}-details.png","正式玩家商品详情")
        tag=figure(f"captures/{key}-tag.png","实开卡包翻开的吊牌")
        fitting_page="top5-front.html" if key=="top5" and (PREVIEW/"top5-front.html").is_file() else key+".html"
        w,h=main["size"]
        panels.append(f"""<article class="review">
<h2>{escape(item["name"])}</h2><div class="sub">{escape(item["id"])} · {w} × {h} WebP</div>
<div class="pair">{detail}{tag}</div>
<nav>{link(fitting_page,"样品试穿对照")}{link("../"+sources[key]["file"],"PNG 棚拍母图")}</nav></article>""")
    html("index.html","参赛候选 · 棚拍样片确认",f"""<header>
<h1>棚拍样片确认</h1><p class="sub">两件商品在正式玩家入口的详情和开袋吊牌截图。</p>
<nav>{link("http://127.0.0.1:5281/","候选游戏","cta")}{link("../designs/棚拍生成提示词.md","图像生成提示词")}</nav>
</header><div class="review-grid">{"".join(panels)}</div>""")


def gallery(catalog):
    sections=[]
    anchors=[]
    for slot,label in CATEGORIES.items():
        products=[(key,p) for key,p in catalog["products"].items() if p["slot"]==slot]
        anchors.append(link("#"+slot,label+f" {len(products)}"))
        tiles=[]
        for key,p in products:
            src=ASSETS+key+".webp"
            target=key+".html" if key in ("socks0","top5") else src
            tiles.append(f'<article class="tile"><a href="{target}"><img src="{src}" loading="lazy" alt="{escape(p["name"])}"></a>'
                         f'<div class="copy"><strong>{escape(p["name"])}</strong><small>{p["id"]}</small></div></article>')
        sections.append(f'<section id="{slot}"><h2>{label}</h2><div class="grid">{"".join(tiles)}</div></section>')
    html("index.html","参赛候选 · 虚构商品预览",f"""<header>
<h1>参赛候选商品</h1><p class="sub">{len(catalog["products"])} 件虚构单品 · {len(catalog["looks"])} 套游戏搭配</p>
<div class="links">{link("http://127.0.0.1:5281/","进入游戏","cta")}{link("http://127.0.0.1:5281/studio.html","运营工作台","cta")}
{link("socks0.html","袜子样品对照")}{link("top5.html","短袖样品对照")}{link("新旧商品对应.csv","新旧对应清单")}</div>
<nav>{"".join(anchors)}</nav></header>{"".join(sections)}""")


def inventory(catalog):
    expected_main=read(PACK.parent/"reports"/"商品主图逐文件复核.json")["items"]
    old_hashes={entry["local_sha256"] for entry in expected_main}
    candidates=[p for p in TARGET.rglob("*") if p.is_file() and p.suffix.lower() in {".png",".webp",".jpg",".mp4",".webm"}]
    matches=[p.relative_to(TARGET).as_posix() for p in candidates if sha(p) in old_hashes]
    assert not matches, matches
    assert all("url" not in item and "source" not in item for item in catalog["products"].values())
    assert len({p["id"] for p in catalog["products"].values()})==47
    compared={}
    for folder in ("ai_log","eval_outputs"):
        files=list((ORIGINAL/folder).glob("*.json"))
        assert len(files)==14
        compared[folder]={f.name:sha(f) for f in files}
        assert all(sha(PACK/folder/f.name)==compared[folder][f.name] for f in files)
    write(PREVIEW/"archive-verification.json",compared)
    atlas=read(TARGET/TURN/"index.json")
    front=read(TARGET/"public/assets/items.json")["items"]
    frames={TURN/f for layer in atlas["layers"] for f in layer["frames"] if f}
    panels={Path("public")/item[field].lstrip("/") for item in front.values()
            for field in ("src","backSrc","groundSrc") if field in item}
    for path in (frames|panels):
        assert (TARGET/path).is_file(), path
    old_wardrobe=SOURCE/WEB
    scopes={
        "retail_main_images": sorted((WEB/(p["key"]+".webp")).as_posix() for p in expected_main),
        "inactive_front_layers": sorted(p.relative_to(SOURCE).as_posix() for p in (SOURCE/"public/assets/items").glob("*.png")
                                        if p.relative_to(SOURCE) not in panels),
        "inactive_turntable_layers": sorted(p.relative_to(SOURCE).as_posix() for p in (SOURCE/TURN).rglob("*.webp")
                                            if p.relative_to(SOURCE) not in frames),
        "legacy_outfit_photos": sorted(p.relative_to(SOURCE).as_posix() for p in old_wardrobe.glob("look*-0.webp")),
        "legacy_guides": sorted(p.relative_to(SOURCE).as_posix() for p in (SOURCE/"frontend/assets/onboarding").rglob("*")
                                if p.is_file()),
        "legacy_screenshots": sorted(p.relative_to(ORIGINAL).as_posix() for p in (ORIGINAL/"screenshots").glob("*") if p.is_file()),
    }
    all_guides=sorted(p.relative_to(TARGET).as_posix() for p in (TARGET/"frontend/assets/onboarding").rglob("*") if p.is_file())
    original_guides=sorted(p.relative_to(SOURCE).as_posix() for p in (SOURCE/"frontend/assets/onboarding").rglob("*") if p.is_file())
    assert all_guides==original_guides, "Localized guide file coverage differs from the original"
    for rel in original_guides:
        if Path(rel).suffix==".mp4" or Path(rel).stem in {"bag","tags"}:
            assert sha(SOURCE/rel)!=sha(TARGET/rel), rel
    write(PREVIEW/"media-inventory.json",dict(
        legacy_files=scopes,retained_front_refs=len(panels),retained_turntable_refs=len(frames),
        rebuilt_outfit_photos=["look34-0.webp","look38-0.webp"],new_guides=all_guides,
        count_by_archive={k:len(v) for k,v in scopes.items()},retail_main_hash_matches=matches))


if __name__=="__main__":
    catalog=read(TARGET/WEB/"catalog.json")
    sources=read(MASTER_INDEX)
    if set(sources)==set(catalog["products"]):
        gallery(catalog)
        inventory(catalog)
    else:
        photo_review(catalog,sources)
    for sample in ("socks0","top5"):
        render_sample(sample,catalog)
