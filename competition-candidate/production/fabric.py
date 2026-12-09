"""Render the shared thread artwork and apply it in registered fabric coordinates."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageColor, ImageDraw, ImageFilter


def rgb(value):
    return np.array(ImageColor.getrgb(value), dtype=np.float32)


def thread_art(design):
    ink = tuple(rgb(design["thread"]).astype(int))
    image = Image.new("RGBA", (144, 100))
    draw = ImageDraw.Draw(image)
    motif = design["motif"]
    if motif == "plane":
        draw.polygon([(10,52),(136,12),(106,83),(76,65),(53,88),(51,63)], fill=ink)
        draw.line([(53,86),(66,57),(136,12),(51,63)], fill=tuple((rgb(design["thread"])*.73).astype(int)), width=4)
    elif motif == "grid":
        for (x,y), tone in zip([(5,46),(52,11),(99,46)], (1,1,.86)):
            color = tuple((rgb(design["thread"])*tone).astype(int))
            draw.rounded_rectangle((x,y,x+36,y+36), radius=2, outline=color, width=6)
            for i in range(10,33,6):
                draw.line((x+i,y+4,x+i+3,y+1),fill=(*ink,170),width=2)
                draw.line((x+i,y+35,x+i+3,y+32),fill=(*ink,175),width=2)
    elif motif == "stripe":
        draw.rounded_rectangle((0,34,143,53),radius=3,fill=ink)
    elif motif == "check":
        draw.rectangle((1,9,63,71), fill=ink)
    elif motif == "pin":
        draw.line((6,72,138,22),fill=ink,width=7)
        draw.line((43,90,142,52),fill=(*ink,110),width=4)
    elif motif == "arc":
        draw.arc((18,0,126,101),196,347,fill=ink,width=12)
        draw.arc((46,26,98,80),198,342,fill=ink,width=7)
    elif motif == "seed":
        for x,y in [(36,63),(72,37),(104,63)]:
            draw.ellipse((x-7,y-13,x+7,y+13),fill=ink)
    elif motif == "dash":
        for x,y in [(36,66),(72,40),(106,22)]:
            draw.rounded_rectangle((x-16,y-4,x+16,y+4),radius=4,fill=ink)
    elif motif == "diamond":
        draw.line([(72,8),(124,49),(72,90),(20,49),(72,8)],fill=ink,width=8,joint="curve")
        draw.ellipse((66,43,78,55),fill=ink)
    elif motif == "wave":
        draw.line([(9,61),(29,42),(48,39),(68,52),(85,59),(105,53),(132,29)],fill=ink,width=9,joint="curve")
    elif motif == "petal":
        for x,y in [(69,25),(92,47),(69,66),(46,47)]:
            draw.ellipse((x-11,y-12,x+11,y+12),outline=ink,width=5)
        draw.ellipse((65,43,73,51),fill=ink)
    elif motif != "plain":
        raise ValueError(motif)
    box = image.getbbox()
    return image.crop(box) if box else image


def tile_art(design, mark):
    # Width is one repeat. Wrapping the half-row horizontally keeps both edges tileable.
    width = 432
    height = 360
    layer = Image.new("RGBA", (width,height))
    ratio = design["motif_scale"] / design.get("repeat_width", .72)
    mw = max(1, round(width * ratio))
    mh = max(1, round(mw * mark.height / mark.width))
    mark = mark.resize((mw,mh), Image.Resampling.LANCZOS)
    layer.alpha_composite(mark,(width//2-mw//2,height//4-mh//2))
    for x in (0,width):
        layer.alpha_composite(mark,(x-mw//2,3*height//4-mh//2))
    return layer


def export_art(design, folder):
    folder.mkdir(parents=True, exist_ok=True)
    style=design.get("placement_mode","repeat")
    mark=thread_art(design) if style in {"repeat","local"} else None
    tile=tile_art(design,mark) if style=="repeat" else None
    if mark is not None:
        mark.save(folder/"embroidery.png")
    if tile is not None:
        tile.save(folder/"repeat.png")
    material = Image.new("RGB",(768,256),design["body"])
    sample = material.copy()
    sample.paste(design["trim"], (512,0,768,256))
    from PIL import ImageFont
    draw = ImageDraw.Draw(sample)
    font = ImageFont.load_default(size=20)
    draw.text((22,220), "BODY  "+design["body"], fill="#202326", stroke_width=1, stroke_fill="#f3efe9", font=font)
    draw.text((536,220), "TRIM  "+design["trim"], fill="#202326", stroke_width=1, stroke_fill="#f3efe9", font=font)
    sample.save(folder/"palette.png")
    if design["shape"] == "tee":
        collar = Image.new("RGBA",(420,174))
        stroke = ImageDraw.Draw(collar)
        stroke.arc((25,-105,394,143),0,180,fill=design["trim"],width=30)
        stroke.arc((25,-106,394,138),0,180,fill=design["body"],width=2)
        collar.save(folder/"crew-neck.png")
    return mark, tile


def blend(base, overlay, fraction):
    fraction = np.asarray(fraction, dtype=np.float32)[...,None]
    return base*(1-fraction) + overlay*fraction


def repeat_texture(tile, x, y, width, height):
    ink = np.array(tile)
    u = np.floor(x / width * tile.width).astype(np.int32) % tile.width
    v = np.floor(y / height * tile.height).astype(np.int32) % tile.height
    return ink[v,u]


def place_mark(canvas, mark, width, center_x, center_y, compression=1):
    h,w = canvas.shape[:2]
    height = max(1, round(width * mark.height / mark.width))
    width = max(1, round(width * compression))
    mark = mark.resize((width,height), Image.Resampling.LANCZOS)
    img = Image.new("RGBA",(w,h))
    img.alpha_composite(mark,(round(center_x-width/2),round(center_y-height/2)))
    ink = np.asarray(img)
    return blend(canvas, ink[:,:,:3], ink[:,:,3]/255)


def blurred_data(values, radius):
    im = Image.fromarray(np.uint8(np.clip(values,0,255)), "L")
    return np.asarray(im.filter(ImageFilter.GaussianBlur(radius)), dtype=np.float32)


def fold_light(src, mask, limit=.24):
    values = np.mean(src[:,:,:3],axis=2)
    opaque = mask & (src[:,:,3]>200)
    center = np.median(values[opaque]) if opaque.any() else 158
    values = np.where(opaque, values, center)
    light = (blurred_data(values, 2.8) - center)/max(60,center)
    return np.clip(light, -limit, limit)


def sock_texture(paint, mask, design, tile, angle, x, y, bbox, light=None):
    x0,y0,x1,y1 = bbox
    height = y1-y0
    group = [mask] if angle in (90,270) else [mask & (x < (x0+x1)/2),mask & (x >= (x0+x1)/2)]
    for sock in group:
        yy,xx = np.nonzero(sock)
        if not len(yy):
            continue
        top,bottom = yy.min()+y.flat[0], yy.max()+y.flat[0]+1
        span = bottom-top
        left_limit,right_limit = xx.min()+x.flat[0],xx.max()+x.flat[0]
        if angle == 90:
            shaft = sock & (y < top+span*.52)
            sx = np.nonzero(shaft)[1]+x.flat[0]
            center = (sx.min()+sx.max())/2
        elif angle == 270:
            sx = np.nonzero(sock & (y < top+span*.52))[1]+x.flat[0]
            center = (sx.min()+sx.max())/2
        else:
            center = (left_limit+right_limit)/2
        # Choose the width just below the ribbed cuff so the motif scale stays constant down the shaft.
        _, fibers = np.nonzero(sock & (y > top+.12*span) & (y < top+.27*span))
        width = max(12, float(np.percentile(fibers,95)-np.percentile(fibers,5)+1)) if len(fibers) else max(12,right_limit-left_limit)
        t = (y-top)/span
        across = (x-center)/width
        surface = across*(1+.25*np.clip(t,0,.7)) + .12*(angle//90)
        motif = repeat_texture(tile,surface,t-.17,design.get("repeat_width",.76),.32)
        body = rgb(design["body"])
        trim = rgb(design["trim"])
        ankle = design["shape"]=="ankle"
        cuff = t < ((.17 if ankle else .105)+.023*across**2)
        if angle in (90,270):
            toward_toe = (center-x)*(1 if angle==90 else -1)
            toe = ((t-.942)/.15)**2+((toward_toe/width-(1.17 if ankle else 2.00))/.93)**2 < 1
            heel = ((t-.883)/.167)**2+((toward_toe/width+.58)/.67)**2 < 1
        else:
            toe = t > (.888+.08*across**2)
            heel = (angle==180) & (t>.79+.07*across**2)
        dyed = blend(body,trim,cuff|toe|heel)
        visible = (~cuff)&(t<(.74 if ankle else .66))&(t>.13)
        if ankle and angle in (90,270):
            visible &= abs(across)<.75
        dyed = blend(dyed,motif[:,:,:3], visible*motif[:,:,3]/255)
        ribs = .047*np.cos(surface*width*2*np.pi/5.15)
        if light is not None:
            ribs += light * (1-np.clip((.73-t)*12,0,.94))
        shade = -.13*np.minimum(1,(across*1.9)**2) + ribs
        paint[sock] = (dyed*(1+shade[:,:,None]))[sock]
    return paint


def shirt_design(paint, design, mark, angle, x, y, box, registered):
    left,top,right,bottom = box
    width = right-left
    if angle == 0:
        if registered:
            center = 509
            span = 67
            neck_line = 288 - 32*((x-center)/span)**2
            collar = ((abs(x-center)<span+3) & (y < neck_line+13))
            mark_x, mark_y = 569, 358
            mark_width = design["motif_scale"]*272
        else:
            center = (left+right)/2
            rx = .164*width
            ry = .094*width
            curve = top+ry*np.sqrt(np.clip(1-((x-center)/rx)**2,0,1))
            collar = (abs(x-center)<rx+.014*width)&(y<curve+.020*width)
            mark_x,mark_y = left+.644*width,top+.270*width
            mark_width = design["motif_scale"]*width*.68
    elif angle == 90:
        collar = (x>492)&(x<561)&(y<321-.69*(x-498))&(y>266)
        mark_x,mark_y,mark_width = 482,357,design["motif_scale"]*272
    elif angle == 270:
        collar = (x>493)&(x<549)&(y<274+.76*(x-493))&(y>263)
    else:
        collar = np.zeros_like(x,dtype=bool)
    paint = blend(paint,rgb(design["trim"]),collar)
    if angle in (0,90):
        paint = place_mark(paint,mark,mark_width,mark_x-x.flat[0],mark_y-y.flat[0],.53 if angle==90 else 1)
    return paint


def protected_pixels(key, angle, section, xx, yy, accessory):
    red,green,blue=section[:,:,:3].astype(np.int16).transpose(2,0,1)
    skin=(red>140)&(red-green>17)&(green-blue>12)
    if key=="bottom15":
        return skin
    if key=="acc4":
        # The fingers and warm hardware were retained in some cropped angle plates.
        return skin & (yy < (932 if angle==180 else 903)) & (green-blue>19)
    if key=="acc16" and angle==0:
        return (yy>71)&(red<112)&(green<96)
    if key=="top15" and angle!=0:
        return (xx>455)&(xx<641)&(yy<449)&(red<103)&(red-green>8)&(green-blue>2)
    if key=="acc3" and angle==270 and not accessory:
        return skin & (yy<680)&(xx>438)&(xx<581)
    return np.zeros(xx.shape,dtype=bool)


def replace_fabric(src, design, mark, tile, angle, offset, *, skin=False, accessory=False, key=None):
    result = src.copy()
    alpha = src[:,:,3]
    if not np.any(alpha):
        return result, alpha != 0
    # Operate on the bounding box internally; write pixels back at their original indices.
    rows,cols = np.nonzero(alpha)
    x0,y0,x1,y1 = cols.min(),rows.min(),cols.max()+1,rows.max()+1
    section = src[y0:y1,x0:x1]
    target = result[y0:y1,x0:x1]
    mask = section[:,:,3] > 0
    if skin:
        # These registration repair pieces depict exposed shoulder, not fabric.
        return result, alpha < 0
    xx, yy = np.meshgrid(np.arange(x0+offset[0],x1+offset[0]), np.arange(y0+offset[1],y1+offset[1]))
    mask &= ~protected_pixels(key,angle,section,xx,yy,accessory)
    box = (xx.min(),yy.min(),xx.max()+1,yy.max()+1)
    light = fold_light(section,mask)
    paint = np.broadcast_to(rgb(design["body"]),section[:,:,:3].shape).copy()
    if design["id"] == "SS-TP-005":
        channels = section[:,:,:3].astype(np.int16)
        chroma = channels.max(axis=2)-channels.min(axis=2)
        if angle != 180:
            # Suppress the old printed artwork, including shadows of the ink in neutral pixels.
            band = {
                0: (397,321,604,547), 90: (423,342,515,538), 270: (526,322,625,542)
            }[angle]
            x_a,y_a,x_b,y_b = band
            region = (xx>=x_a)&(xx<=x_b)&(yy>=y_a)&(yy<=y_b)&(chroma>13)
            affected = np.uint8(region)*255
            coverage = np.asarray(Image.fromarray(affected).filter(ImageFilter.MaxFilter(25)).filter(ImageFilter.GaussianBlur(6)))/255
            folds = .028*np.cos((xx-509)*.039)-.025*np.cos((yy-440)*.045+(xx-509)*.03)
            light = light*(1-coverage)+folds*coverage
        paint = shirt_design(paint,design,mark,angle,xx,yy,box,True)
    elif design["id"].startswith("SS-SK-"):
        paint=sock_texture(paint,mask,design,tile,angle,xx,yy,box,light)
        light=np.zeros_like(light)
    else:
        width,height=box[2]-box[0],box[3]-box[1]
        x=(xx-box[0])/width
        y=(yy-box[1])/height
        if design["motif"] in {"stripe","check","pin","seed","diamond","wave","dash","arc","petal"}:
            if design["id"].startswith("SS-SH-"):
                start = x+.11*(angle//90)
            else:
                wrap = .72 if angle in (90,270) else .87 if angle%90 else 1
                start = x*wrap+.17*(angle/45)
            ink = repeat_texture(tile,start,y,design.get("repeat_width",.5), .31 if height < width else .23)
            paint=blend(paint,ink[:,:,:3],ink[:,:,3]/255*(.67 if design["motif"] in {"stripe","check"} else .85))
        edge = (y>.90) if design["id"].startswith(("SS-SH-","SS-BT-","SS-DR-")) else ((y>.933) | (y<.052))
        paint=blend(paint,rgb(design["trim"]),edge*.92)
        # Suppress letters, printed art and logos. Blank cloth retains its broader relief.
        soft=blurred_data(128+light*200,15)/200-.64
        if key in {"top1","top4","top10","bottom15","dress4","acc0"}:
            surface = np.asarray(Image.fromarray(np.uint8(mask)*255).filter(ImageFilter.GaussianBlur(19)))/255
            fold = .025*np.cos((x+.21*y)*18)+.017*np.cos(y*41+x*7)
            light=soft*.21 + fold - .105*(1-surface)
        else:
            light=soft
    micro = (.009*np.sin(xx*2.31)+.007*np.sin(yy*2.29))[:,:,None]
    target[:,:,:3][mask]=np.uint8(np.clip(np.rint(paint*(1+light[:,:,None]+micro)),0,255))[mask]
    full_mask = np.zeros_like(alpha,dtype=bool)
    full_mask[y0:y1,x0:x1] = mask
    return result, full_mask
