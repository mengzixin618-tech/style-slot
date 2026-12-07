"""Extract the four calibrated on-foot views and their matching shoe/sock occlusion plates."""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image


SOURCES = Path(__file__).resolve().parents[1] / 'assets/fit-sources/footwear'
QUADS = {'shoes0', 'shoes3', 'shoes6', 'shoes9', 'shoes13', 'shoes15'}
CLASSIC = {'shoes1', 'shoes7'}
ANGLES = (0, 90, 180, 270)
CROP = (256, 1232, 768, 1536)


def components(binary, minimum):
    n, labels, stats, _ = cv2.connectedComponentsWithStats(binary.astype('uint8'))
    keep = np.flatnonzero(stats[1:n, cv2.CC_STAT_AREA] >= minimum) + 1
    return np.isin(labels, keep)


def full_layer(tile):
    out = Image.new('RGBA', (1024,1536))
    out.paste(tile.resize((512,304), Image.Resampling.LANCZOS), CROP[:2])
    return out


def fit_exposed_skin(layer, exposed, base, angle):
    """Seat the opening on the actual ankle. Leave the photographed tread in place."""
    x0,y0,x1,y1 = CROP
    shoe = np.array(layer.crop(CROP))
    skin = np.array(exposed.crop(CROP))
    target = np.array(base.getchannel('A').crop(CROP))>140
    h,w = skin.shape
    xx = np.arange(w,dtype=np.float32)
    mx = np.tile(xx,(h,1))
    for lo,hi in ([(0,w//2),(w//2,w)] if angle in (0,180) else [(0,w)]):
        guides = []
        for row in range(h):
            src = np.flatnonzero(skin[row,lo:hi]>160)+lo
            dst = np.flatnonzero(target[row,lo:hi])+lo
            if len(src)<4 or len(dst)<8:
                continue
            l,r = src[0],src[-1]
            dl = np.clip(dst[0]+2-l,0,4)
            dr = np.clip(dst[-1]-2-r,-4,0)
            if l+dl+3>=r+dr:
                continue
            guides.append((row,l,r,dl,dr))
        if not guides:
            continue
        rows,*values = np.array(guides).T
        sampled = np.array([np.interp(np.arange(h),rows,v) for v in values]).T
        smooth = cv2.GaussianBlur(sampled,(1,9),1.65)
        for row,(l,r,dl,dr) in enumerate(smooth):
            # Fade out below the lowest exposed heel. The toe and the sole keep
            # their photographic shape even on square-toed, backless shoes.
            strength = np.clip((rows[-1]+11-row)/11,0,1)
            dl *= strength
            dr *= strength
            mx[row,lo:hi] += np.interp(xx[lo:hi],[l-50,l+dl,r+dr,r+50],[0,-dl,-dr,0])
    my = np.broadcast_to(np.arange(h,dtype=np.float32)[:,None],mx.shape)
    # Pillow's RGBa mode avoids sampling invisible studio RGB into the edge.
    premul = np.array(Image.fromarray(shoe).convert('RGBa'))
    mapped = cv2.remap(premul,mx,my,cv2.INTER_LINEAR)
    fitted = Image.new('RGBA',base.size)
    fitted.paste(Image.fromarray(mapped,'RGBa').convert('RGBA'),(x0,y0))
    skin = cv2.remap(skin,mx,my,cv2.INTER_LINEAR)
    keep = cv2.dilate(skin,np.ones((3,3),np.uint8))
    # The bottom rubber/leather edge is opaque even when its antialiased
    # photograph contains a colour intermediate between the floor and shoe.
    tread = mapped[:,:,3]>115
    bottom = h-1-np.argmax(tread[::-1],axis=0)
    keep[(np.arange(h)[:,None]>=bottom-3)&tread.any(axis=0)] = 0
    top = fitted.getbbox()[1]-y0
    # Extend the stocking under the collar, then remove it completely below
    # the last exposed skin. No sock colour can bleed through the tread.
    fade = np.clip((np.arange(h)[:,None]-top)/14,0,1)
    matte = Image.new('RGBA',base.size)
    matte.paste((0,0,0,255),CROP,Image.fromarray(np.uint8((255-keep)*fade)))
    return fitted,matte


def quad_layers(key, angle, source_dir=SOURCES, source_path=None):
    with Image.open(source_path or source_dir / f'{key}-views-worn.webp') as atlas:
        i = ANGLES.index(angle)
        w, h = atlas.size
        box = (i%2*w//2, i//2*h//2, (i%2+1)*w//2, (i//2+1)*h//2)
        rgb = np.array(atlas.crop(box).convert('RGB'))
    h, w = rgb.shape[:2]
    r,g,b = rgb.astype(np.float32).transpose(2,0,1)
    row = np.arange(h)[:,None]*304/h
    teal = (g-r>27) & (b-r>12) & (g-b>7)
    subject = components(~teal, 1000)
    subject[:2] = False
    # The panels share an ankle crop with the actual model. Separate chroma
    # (the external silhouette) from skin (holes which must show a worn sock).
    if key in {'shoes0','shoes3'}:
        textile = (r-g<24) | (r<106)
    elif key=='shoes6':
        textile = (r-g<38) | (r<137)
        # The cork bed touches bare skin on the profiles and at the rear.
        # Sample cork from under that boundary rather than keying its brown
        # colour out with the heel. Dark recesses in the weave retain depth.
        if angle:
            textile |= (row>252)&(r<217)
            textile |= (row>236)&(g-b>(r-g)*.68)&(r<192)
    elif key == 'shoes9':
        textile = (r<153) | (r-g<29)
    elif key == 'shoes13':
        textile = ((g-b)>.94*(r-g)+3) | (r-g<31) | (r<108) | (row>250)
    else:
        textile = (r-g<17) & (b-r>-21)
        # Preserve the thin tan outsole on the blue woven flats. Find it
        # separately per column so an open lattice never becomes a solid heel.
        last = h-1-np.argmax(subject[::-1],axis=0)
        textile |= ((np.arange(h)[:,None]>=last-6*h/304)&(row>244))
    field = subject & (row>156)
    seeds = components(textile & field, 10 if key=='shoes15' else 22)
    possible = cv2.dilate(seeds.astype('uint8'), np.ones((7,7),np.uint8)).astype(bool) & field
    labels = np.full((h,w),cv2.GC_BGD,np.uint8)
    labels[possible] = cv2.GC_PR_BGD
    labels[seeds] = cv2.GC_PR_FGD
    labels[cv2.erode(seeds.astype('uint8'),np.ones((3,3),np.uint8)).astype(bool)] = cv2.GC_FGD
    cv2.setRNGSeed(47)
    cv2.grabCut(rgb,labels,None,None,None,3,cv2.GC_INIT_WITH_MASK)
    material = components((labels&1)!=0, 6)
    # Remove mixed teal and donor-skin edge colours before downsampling.
    # Thin straps keep their original coverage and receive clean interior RGB.
    core = material & (g-r<16) & seeds
    _, nearest = cv2.distanceTransformWithLabels((~core).astype('uint8'),cv2.DIST_L2,5,
                                                  labelType=cv2.DIST_LABEL_PIXEL)
    edge = material & ~core
    rgb[edge] = rgb[core][nearest[edge]-1]
    alpha = cv2.GaussianBlur(material.astype('uint8')*255,(3,3),.47)
    layer = full_layer(Image.fromarray(np.dstack((rgb,alpha))))
    exposed = Image.new('L',layer.size)
    skin_tone = (r-g>27)&(g-b>5)&(r>126)
    skin = np.uint8(subject & ~material & skin_tone)*255
    exposed.paste(Image.fromarray(skin).resize((512,304),Image.Resampling.LANCZOS),CROP[:2])
    wardrobe = SOURCES.parents[2] / 'frontend/assets/ai-wardrobe'
    base = (wardrobe/'base-model-cutout.webp' if angle==0 else
            wardrobe/'turntable-hd'/f'base-clean-{angle:03}.webp')
    with Image.open(base) as model:
        return fit_exposed_skin(layer,exposed,model,angle)


def clean_studio_edge(layer):
    """Remove neutral studio highlights touching the outsole, keeping the welt."""
    pixels = np.array(layer)
    r,g,b = pixels[:,:,:3].astype('int16').transpose(2,0,1)
    alpha = pixels[:,:,3]
    contact = alpha>100
    floor = (r>122)&(g>115)&(b>108)&(abs(r-g)<16)&(abs(g-b)<13)
    last = len(alpha)-1-np.argmax(contact[::-1],axis=0)
    rows = np.arange(len(alpha))[:,None]
    fringe = (rows>=last-2)&(rows>1480)&floor&(alpha>0)
    pixels[fringe,3] = 0
    return Image.fromarray(pixels)


def studio_layers(panel, base, key, angle):
    """Separate leather, skin and studio floor in the original side/rear photographs."""
    from register_turntable_footwear import spans

    rgb = np.array(panel)
    h,w = rgb.shape[:2]
    r,g,b = rgb.astype('int16').transpose(2,0,1)
    rows = np.arange(h)[:,None]
    field = rows>885
    if key=='shoes1':
        # The near-neutral gray studio is also visible under the arch.
        studio = components((r>170)&(abs(r-g)<16)&(abs(g-b)<13),450)
    else:
        studio = (g-r>4)&(b-r>1)
    skin = (r-g>38)&(g-b>11)&(r>145)
    textile = ~skin
    if key=='shoes1':
        textile |= (rows>963)&(r-g>18)
    if key=='shoes7':
        textile = (r<166)|(r-g<39)
    candidate = field & ~studio & textile
    # Use the original photo's silhouette. A rear view fitted to bare toe
    # widths would flare the tread at the sides of both heels.
    fore = ~studio
    sure = candidate & (rows>906)
    possible = cv2.dilate(sure.astype('uint8'),np.ones((5,5),np.uint8))!=0
    mask = np.full((h,w),cv2.GC_BGD,np.uint8)
    mask[possible] = cv2.GC_PR_BGD
    mask[sure] = cv2.GC_PR_FGD
    mask[cv2.erode(sure.astype('uint8'),np.ones((3,3),np.uint8))!=0] = cv2.GC_FGD
    cv2.setRNGSeed(29)
    cv2.grabCut(rgb,mask,None,None,None,3,cv2.GC_INIT_WITH_MASK)
    material = components(((mask&1)!=0) & ~studio, 22)
    core = material & sure
    _, nearest = cv2.distanceTransformWithLabels((~core).astype('uint8'),cv2.DIST_L2,5,
                                                  labelType=cv2.DIST_LABEL_PIXEL)
    rgb[material&~core] = rgb[core][nearest[material&~core]-1]
    shoe = Image.fromarray(np.dstack((rgb, cv2.GaussianBlur(np.uint8(material)*255,(3,3),.48))))
    subject = components(fore & (skin|material),50)
    exposed = np.uint8(subject & skin & ~material)*255
    scale = 1536/h
    body = np.array(base.getchannel('A'))>120
    result = Image.new('RGBA',base.size)
    protected = Image.new('L',base.size)
    for half in ((0,1) if angle==180 else (None,)):
        lo,hi = (0,w) if half is None else (half*w//2,(half+1)*w//2)
        last = np.flatnonzero(material[:,lo:hi].any(axis=1))[-1]
        dy = 1508-scale*last
        # Read the uncovered ankle immediately above the collar.
        a = spans(subject, round((1385-dy)/scale),half)
        dest = spans(body, 1385,half)
        dx = dest.mean()-a.mean()*scale
        transform = (1/scale,0,-dx/scale,0,1/scale,-dy/scale)
        isolate = shoe.copy()
        silhouette = Image.fromarray(exposed.copy())
        if half is not None:
            other = (hi,0,w,h) if half==0 else (0,0,lo,h)
            isolate.paste(0,other)
            silhouette.paste(0,other)
        result.alpha_composite(isolate.transform(base.size,Image.Transform.AFFINE,transform,Image.Resampling.BICUBIC))
        contour = silhouette.transform(base.size,Image.Transform.AFFINE,transform,Image.Resampling.BILINEAR)
        protected.paste(255,mask=contour)
    return fit_exposed_skin(clean_studio_edge(result),protected,base,angle)
