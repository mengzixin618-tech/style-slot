"""Finish existing game layers with registered material RGB and lock the approved exports."""
from collections import defaultdict
from pathlib import Path
import hashlib
import shutil
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from prepare import PACK, SOURCE, TARGET, TURN, WEB, read, write
from fabric import blend, blurred_data, export_art, place_mark, protected_pixels, repeat_texture, rgb

HERE = Path(__file__).resolve().parent
LOCK_FILE = HERE/"material-locks.json"
BASELINE = HERE/"material-baseline"
APPROVED = HERE/"material-exports"


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def layers(key):
    front=read(TARGET/"public/assets/items.json")["items"][key]
    atlas=read(TARGET/TURN/"index.json")
    for field in ("src","backSrc","groundSrc"):
        if field in front:
            yield Path("public")/front[field].lstrip("/"),0,[0,0,1024,1536],field
    for layer in atlas["layers"]:
        if layer.get("when")!=key:
            continue
        for i,file in enumerate(layer["frames"]):
            if file:
                rect=(layer.get("rects") or [None]*len(atlas["angles"]))[i] or [0,0,*atlas["size"]]
                yield TURN/file,atlas["angles"][i],rect,layer.get("slot") or front["slot"]


def texture(master, design, is_swatch=False):
    with Image.open(master) as photo:
        photo=photo.convert("RGB")
        photo.thumbnail((720,720))
        if is_swatch:
            photo=photo.crop((64,64,photo.width-64,photo.height-64))
        else:
            data=np.asarray(photo)
            color=rgb(design["body"])
            side=max(48,min(photo.size)//7)
            options=[]
            for cy in np.linspace(photo.height*.25,photo.height*.72,8).astype(int):
                for cx in np.linspace(photo.width*.24,photo.width*.76,8).astype(int):
                    patch=data[cy-side//2:cy+side//2,cx-side//2:cx+side//2].astype(np.float32)
                    delta=patch-color
                    delta-=delta.mean(axis=2,keepdims=True)*.56
                    likeness=np.mean(np.sqrt(np.sum(delta**2,axis=2)))+.28*patch.mean(axis=2).std()
                    options.append((likeness,cx,cy))
            _,cx,cy=min(options)
            photo=photo.crop((cx-side//2,cy-side//2,cx+side//2,cy+side//2))
        raw=np.asarray(photo.resize((120,120),Image.Resampling.LANCZOS).convert("L"),dtype=np.float32)
    return np.clip((raw-blurred_data(raw,3.5))/145,-.16,.16)


def shade(appearance, mask, key):
    lum=appearance[:,:,:3].mean(axis=2)
    opaque=mask & (appearance[:,:,3]>140)
    median=np.median(lum[opaque]) if opaque.any() else 127
    if key in {"bottom15","top4"}:
        r,g,b=appearance[:,:,:3].astype(np.int16).transpose(2,0,1)
        retained=((r-g>31)&(r-b>31)&(g-b<23)) if key=="top4" else (r-g>=-7)&(g-b>=-6)&(lum>130)
        valid=opaque&retained
        tone=np.median(lum[valid]) if valid.any() else median
        filled=np.where(valid,lum,tone)
        return np.clip((blurred_data(filled,8)-tone)/max(96,tone),-.22,.19)*.52
    filled=np.where(opaque,lum,median)
    blur=blurred_data(filled, 16 if key in {"top10","dress4","socks0"} else 8)
    folds=np.clip((blur-median)/max(96,median),-.31,.26)
    clean=key not in {"top1","top4","top8","top10","top15","dress4","bottom1","bottom15","acc0","socks0"}
    return folds*(.72 if clean else .33)


def fabric_mask(key,angle,baseline,reference,x,y,slot):
    alpha=baseline[:,:,3]>0
    if slot in {"groundSrc","shoe-ground","under-top"}:
        return np.zeros_like(alpha)
    r,g,b=reference[:,:,:3].astype(np.int16).transpose(2,0,1)
    keep=protected_pixels(key,angle,reference,x,y,slot in {"bag-back","backSrc"})
    skin=(r-g>17)&(g-b>10)&(r>138)
    if key in {"bottom15","acc4"}:
        keep|=skin
    if key=="top4":
        stray=(r<132)&(r-g>7)&(g-b>3)&(y<397)
        if angle==90:
            keep|=stray&(x>601)
        elif angle==270:
            keep|=stray&(x<453)
    if key in {"shoes1","shoes7","shoes13","acc13"}:
        # Small existing pale or gold closures retain their specular detail.
        brightest=(r+g+b)>650
        if key in {"shoes1","shoes7"}:
            keep|=brightest & (y < y.min()+.58*(y.max()-y.min()))
        elif key=="acc13":
            keep|=(r>172)&(g>130)&(b<142)
    return alpha & ~keep


def sock_color(design,tile,mask,baseline,x,y,angle):
    main,trim=rgb(design["body"]),rgb(design["trim"])
    output=np.broadcast_to(main,baseline[:,:,:3].shape).copy()
    # Recover cuff/heel/toe regions from the locked design template already in game.
    current=baseline[:,:,:3].astype(np.float32)
    dyed=np.sum((current-trim)**2,axis=2)<np.sum((current-main)**2,axis=2)*.62
    output=blend(output,trim,dyed)
    split=(x.min()+x.max())/2
    groups=(mask,) if angle in (90,270) else (mask&(x<split),mask&(x>=split))
    for group in groups:
        rows,cols=np.nonzero(group)
        if not rows.size:
            continue
        lo,hi=y.min()+rows.min(),y.min()+rows.max()+1
        height=hi-lo
        calf=(y>lo+height*.13)&(y<lo+height*.32)&group
        _,shaft=np.nonzero(calf)
        if shaft.size<4:
            shaft=cols
        shaft=shaft+x.min()
        center=float(np.median(shaft))
        width=max(12,float(np.percentile(shaft,96)-np.percentile(shaft,4)))
        along=(y-lo)/height
        across=(x-center)/width*(1+.14*along)+[0,.24,.50,.76][(angle//90)%4]
        uv=repeat_texture(tile,across,along-.10,design.get("repeat_width",.76),.34)
        motif=(along>.14)&(along<(.72 if design["shape"]=="ankle" else .68))&~dyed
        shaded=blend(output,uv[:,:,:3],uv[:,:,3]/255*motif)
        output[group]=shaded[group]
    return output


def region_mask(region,shape,offset):
    matte=Image.new("L",shape[::-1])
    painter=ImageDraw.Draw(matte)
    points=[(x-offset[0],y-offset[1]) for x,y in region[-1]]
    if region[0]=="fill":
        painter.polygon(points,fill=255)
    else:
        painter.line(points,fill=255,width=region[-2],joint="curve")
    return np.asarray(matte.filter(ImageFilter.GaussianBlur(.62)))/255


def design_surface(base, reference, design, mark, tile, x, y, angle):
    body,trim=rgb(design["body"]),rgb(design["trim"])
    draft=base[:,:,:3].astype(np.float32)
    trim_zone=np.sum((draft-trim)**2,axis=2)<np.sum((draft-body)**2,axis=2)*.66
    style=design["placement_mode"]
    if style=="colorblock":
        # The previous draft's palette sometimes classifies shaded body as a border.
        # The hood and pocket facings are restricted to their registered regions.
        trim_zone&=(y>y.min()+.89*(y.max()-y.min()))
    cloth=blend(body,trim,trim_zone)
    if style=="repeat":
        u=(x-x.min())/max(1,x.max()-x.min())
        v=(y-y.min())/max(1,y.max()-y.min())
        orientation=.67 if angle in (90,270) else 1
        ink=repeat_texture(tile,u*orientation+angle/640,v,design.get("repeat_width",.57),.28)
        return blend(cloth,ink[:,:,:3],ink[:,:,3]/255*~trim_zone)
    if style=="local":
        for center_x,center_y,width,compression in design.get("marks_by_angle",{}).get(str(angle),[]):
            cloth=place_mark(cloth,mark,width,center_x-x.min(),center_y-y.min(),compression)
        return cloth
    if style in {"side_stripe","colorblock"}:
        for region in design.get("surface_regions",{}).get(str(angle),[]):
            matte=region_mask(region,x.shape,(x.min(),y.min()))
            if region[0]=="zip":
                # Read the old zip's metal highlights while rejecting bright colored print.
                light=reference[:,:,:3].astype(np.float32).mean(axis=2)
                r,g,b=reference[:,:,:3].astype(np.int16).transpose(2,0,1)
                metal=np.clip((light-45)/2,0,98)*((np.maximum.reduce((r,g,b))-np.minimum.reduce((r,g,b)))<49)
                lining=rgb(design["trim"])+metal[:,:,None]
            else:
                lining=rgb(design[region[1]])
            if style=="side_stripe":
                matte*=~trim_zone
            cloth=blend(cloth,lining,matte)
    return cloth


def compensate_hoodie_translucence(paint,base,mask,x,y,angle):
    """Correct color bleed in the interior of the existing semitransparent matte."""
    if angle==0:
        return paint
    atlas=read(TARGET/TURN/"index.json")
    frame=atlas["angles"].index(angle)
    backplate=atlas["layers"][0]["frames"][frame]
    with Image.open(TARGET/TURN/backplate) as image:
        beneath=np.asarray(image.convert("RGBA"),dtype=np.float32)[y.min():y.max()+1,x.min():x.max()+1,:3]
    alpha=base[:,:,3].astype(np.float32)/255
    footprint=Image.fromarray(np.uint8(alpha>.18)*255).filter(ImageFilter.MaxFilter(19)).filter(ImageFilter.MinFilter(25))
    deep=np.asarray(footprint)>180
    area=deep&mask&(alpha>.30)&(alpha<.98)
    mix=alpha[area,None]
    corrected=np.clip((paint[area]-(1-mix)*beneath[area])/mix,0,255)
    paint[area]=corrected
    return paint


def recolor(before, reference, key, design, mark, tile, gain, angle, rect, slot):
    result=before.copy()
    top,left=np.nonzero(before[:,:,3])
    full_mask=np.zeros(before.shape[:2],dtype=bool)
    if not top.size:
        return result,full_mask
    crop=np.s_[top.min():top.max()+1,left.min():left.max()+1]
    base=before[crop]
    appearance=reference[crop]
    x0,y0=rect[:2]
    y,x=np.mgrid[y0+top.min():y0+top.max()+1,x0+left.min():x0+left.max()+1]
    mask=fabric_mask(key,angle,base,appearance,x,y,slot)
    full_mask[crop]=mask
    if not mask.any():
        return result,full_mask
    if key.startswith("socks") and design["placement_mode"]=="repeat":
        cloth=sock_color(design,tile,mask,base,x,y,angle)
    else:
        cloth=design_surface(base,appearance,design,mark,tile,x,y,angle)
    relief=shade(appearance,mask,key)
    threads=gain[(y+11*(angle//45))%gain.shape[0],(x+21*(angle//45))%gain.shape[1]]
    painted=cloth*(1+relief[:,:,None]+threads[:,:,None]*.88)
    if key=="top4" and design["placement_mode"]=="colorblock":
        painted=compensate_hoodie_translucence(painted,base,mask,x,y,angle)
    changed=np.clip(np.rint(painted),0,255).astype(np.uint8)
    result[crop][:,:,:3][mask]=changed[mask]
    return result,full_mask


def encode(layer, output):
    output.parent.mkdir(parents=True,exist_ok=True)
    mode=dict(lossless=True,exact=True,quality=55,method=3) if output.suffix==".webp" else dict(compress_level=5)
    Image.fromarray(layer,"RGBA").save(output,**mode)


def lock(keys,adopt=False):
    if "top5" in keys:
        raise ValueError("The studio top5 version is frozen.")
    designs=read(HERE/"designs.json")
    studio=read(HERE/"studio-masters.json")
    recipes=read(LOCK_FILE) if LOCK_FILE.exists() else {}
    for key in keys:
        if key not in studio:
            raise SystemExit(f"Missing generated product master for {key}")
        design=designs[key]
        if design.get("placement_mode") not in {"plain","repeat","local","side_stripe","colorblock"}:
            raise SystemExit(f"{key}: place the design explicitly before preparing materials.")
        folder=PACK/"designs"/key
        if not adopt:
            mark,tile=export_art(design,folder)
        card=read(folder/"design.json")
        if design["placement_mode"]!="repeat":
            card.pop("repeat",None)
        if design["placement_mode"] not in {"repeat","local"}:
            card.pop("embroidery",None)
        write(folder/"design.json",{**card,**design,"key":key})
        swatch=PACK/"designs"/key/"knit-texture.png"
        master=PACK/studio[key]["file"]
        if not adopt:
            gain=texture(swatch if swatch.exists() else master,design,swatch.exists())
        records=[]
        registered={entry["file"]:entry for entry in recipes.get(key,[]) if entry.get("registration")}
        for rel,angle,rect,slot in layers(key):
            saved=registered.get(rel.as_posix())
            if saved:
                assert saved["angle"]==angle and saved["rect"]==rect, str(rel)
                assert sha(APPROVED/rel)==saved["sha256"], str(rel)
                records.append(saved)
                continue
            source=BASELINE/rel
            actual=TARGET/rel
            if not source.is_file():
                source.parent.mkdir(parents=True,exist_ok=True)
                shutil.copy2(actual,source)
            with Image.open(source) as im:
                baseline=np.array(im.convert("RGBA"))
            reference_path=SOURCE/rel
            if reference_path.is_file():
                with Image.open(reference_path) as im:
                    reference=np.array(im.convert("RGBA"))
                if reference.shape!=baseline.shape:
                    reference=baseline
            else:
                reference=baseline
            if adopt:
                updated=baseline
                mask=np.zeros(baseline.shape[:2],dtype=bool)
            else:
                updated,mask=recolor(baseline,reference,key,design,mark,tile,gain,angle,rect,slot)
            export=APPROVED/rel
            if mask.any():
                encode(updated,export)
            else:
                export.parent.mkdir(parents=True,exist_ok=True)
                shutil.copy2(source,export)
            with Image.open(export) as im:
                checked=np.array(im.convert("RGBA"))
            assert checked.shape==baseline.shape==tuple([rect[3],rect[2],4]),str(rel)
            assert np.array_equal(checked[:,:,3],baseline[:,:,3]),str(rel)
            assert np.array_equal(checked[~mask],baseline[~mask]),str(rel)
            records.append(dict(file=rel.as_posix(),angle=angle,rect=rect,offset=rect[:2],size=rect[2:],
                treatment="approved existing layer" if adopt else "locked photo material" if mask.any() else "protected companion",
                width_height_match=True,alpha_equal=True,outside_fabric_equal=True,
                mask_pixels=int(mask.sum()),changed_pixels=int(np.any(checked!=baseline,axis=2).sum()),
                baseline_sha256=sha(source),sha256=sha(export)))
        recipes[key]=records
        write(LOCK_FILE,recipes)
        print(key,len(records),"exact-alpha and coordinate checks",flush=True)


def restore(key):
    locked=read(LOCK_FILE).get(key,[]) if LOCK_FILE.exists() else []
    current={(rel.as_posix(),angle,tuple(rect)) for rel,angle,rect,_ in layers(key)}
    if current!={(r["file"],r["angle"],tuple(r["rect"])) for r in locked}:
        raise SystemExit(f"{key}: material exports do not match the live layer manifests.")
    for entry in locked:
        rel=Path(entry["file"])
        source=APPROVED/rel
        target=TARGET/rel
        if sha(source)!=entry["sha256"]:
            raise ValueError(f"Material export was modified: {rel}")
        if not target.is_file() or sha(target)!=entry["sha256"]:
            shutil.copy2(source,target)
    return locked


def inventory():
    catalog=read(TARGET/WEB/"catalog.json")
    atlas=read(TARGET/TURN/"index.json")
    studio=read(HERE/"studio-masters.json")
    locked=read(LOCK_FILE) if LOCK_FILE.exists() else {}
    table=PACK/"preview"/"写实素材进度.tsv"
    checks=PACK/"preview"/"material-browser"
    visuals=PACK/"preview"/"material-visual-review.json"
    visual=read(visuals) if visuals.exists() else {}
    built={row["key"]:row for row in read(PACK/"preview"/"asset-verification.json")}
    with table.open("w",encoding="utf-8-sig",newline="") as f:
        f.write("技术键\t商品\t商品图\t材质图层\t视觉验收\t穿脱回归\t机位\t未开放斜向机位\t待修项\t实拍\n")
        for key,item in catalog["products"].items():
            angles=sorted({0,*atlas["reviewed"]["medium"][key]})
            latest=built[key]
            photo_hash=latest["main"]["sha256"]
            hashes={layer["file"]:layer["sha256"] for layer in latest["layers"]}
            photos="已接入棚拍" if latest["main"].get("studio_master") else ("已有母图" if key in studio else "缺写实棚拍")
            row_file=checks/(key+".json")
            browser=read(row_file) if row_file.exists() else {}
            observed=browser.get("layerHashes",{})
            expected={(size,angle) for size in ("small","medium","large")
                      for angle in {0,*atlas["reviewed"][size][key]}}
            tested={(test["size"],test["angle"]) for test in browser.get("tests",[])
                    if test.get("rendered") and test.get("removed") and test.get("reworn")}
            current=(browser.get("productSha256")==photo_hash and
                     len(observed)>=len(angles) and all(hashes.get(path)==digest for path,digest in observed.items()))
            function_status=f"通过 {len(tested)}/{len(expected)}" if current and tested==expected else "待验"
            registered=sum(bool(layer.get("registration")) for layer in locked.get(key,[]))
            material="已有认可四视图" if key=="top5" else (
                f"已接入写实材质 {registered}/{len(hashes)} 层" if registered else "待替换材质")
            review=visual.get(key,{})
            valid=review.get("layerHashes")==hashes and review.get("productSha256")==photo_hash
            visual_status={"pass":"通过","revise":"待修"}.get(review.get("result"),"待验") if valid else "待验"
            issues="；".join(review.get("issues",[])) if valid else ""
            evidence=review.get("evidence","") if valid else ""
            missing=sorted(set(atlas["angles"])-set(angles))
            f.write(f"{key}\t{item['name']}\t{photos}\t{material}\t{visual_status}\t{function_status}\t"
                    f"{angles}\t{missing}\t{issues}\t{evidence}\n")


if __name__=="__main__":
    import argparse
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("keys",nargs="*")
    parser.add_argument("--adopt-existing",action="store_true",help="Lock an explicitly approved current layer without editing it")
    args=parser.parse_args()
    if args.keys:
        lock(args.keys,args.adopt_existing)
    inventory()
