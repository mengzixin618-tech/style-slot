"""Bake registered, rotatable photographic layers from the catalogue.
Usage: python scripts/build_wearables.py --masks <indexed label directory>
Masks use the SegFormer clothes labels, one PNG per catalogue view. With --model,
missing views are inferred using the same preprocessing as build_fitting_masks.py.
"""
import argparse
import hashlib
import json
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
try:
    from .turntable_upper import make_arm, segment
except ImportError:
    from turntable_upper import make_arm, segment

ROOT = Path(__file__).resolve().parents[1] / "frontend/assets/ai-wardrobe"
OUT = ROOT / "wearables"
W, H = 270, 520
BODY = 16
HEADS = [33, 30, 31, 16]
# Clearest catalogue views of each garment: minimal occlusion by hand or bag.
DONORS = dict(top1=28, top4=31, top5=16, top6=20, top8=19, top9=12, top10=8, top15=1,
              bottom1=21, bottom2=19, bottom6=29, bottom7=1, bottom11=26, bottom12=6,
              bottom14=27, bottom15=16, dress2=39, dress4=38, dress11=37, dress13=36,
              shoes0=1, shoes1=5, shoes3=9, shoes6=7, shoes7=3, shoes9=13, shoes13=26,
              shoes15=18, socks0=13, socks3=5, socks6=26, socks7=10, socks10=1,
              socks12=2, socks14=23, socks15=3, acc0=1, acc1=34, acc8=35, acc13=37,
              acc3=5, acc4=9, acc9=2, acc15=7)
HATS = {'acc0','acc1','acc8','acc13'}
SLOTS = {k:('hat' if k in HATS else 'bag' if k.startswith('acc') else
            ''.join(c for c in k if not c.isdigit())) for k in DONORS}
Y, X = np.mgrid[:H,:W].astype(np.float32)
cv2.setNumThreads(3)


def prepare_masks(cache, model):
    import onnxruntime as ort
    options=ort.SessionOptions()
    options.intra_op_num_threads=4
    session=ort.InferenceSession(str(model),options,providers=['CPUExecutionProvider'])
    catalog=json.loads((ROOT/'catalog.json').read_text(encoding='utf8'))
    for idx in sorted({int(look['id'][4:]) for look in catalog['looks']}):
        for angle in range(8):
            name=f'look{idx:02}-{angle}'
            if (cache/(name+'.png')).exists(): continue
            rgb=np.asarray(Image.open(ROOT/(name+'.webp')).convert('RGB').resize((512,512), Image.Resampling.BILINEAR),np.float32)
            x=(rgb/255-np.array([.485,.456,.406],np.float32))/np.array([.229,.224,.225],np.float32)
            logits=session.run(None,{session.get_inputs()[0].name:x.transpose(2,0,1)[None]})[0][0]
            labels=cv2.resize(logits.transpose(1,2,0),(362,483)).argmax(axis=2).astype('uint8')
            cv2.imwrite(str(cache/(name+'.png')),labels)


@lru_cache(maxsize=64)
def registered(idx, angle):
    name=f'look{idx:02}-{angle}'
    rgb=np.asarray(Image.open(ROOT/(name+'.webp')).convert('RGB'))
    label=cv2.resize(np.asarray(Image.open(CACHE/(name+'.png'))),rgb.shape[1::-1],interpolation=cv2.INTER_NEAREST)
    floor=np.percentile(np.nonzero(np.isin(label,[9,10,12,13]))[0],99.8)
    crown=np.percentile(np.nonzero(np.isin(label,[1,2,11]))[0],.5)
    scale=H*.924/(floor-crown)
    ys,xs=np.nonzero(np.isin(label,[4,7,17]))
    torso=(ys>crown+(floor-crown)*.22)&(ys<crown+(floor-crown)*.32)
    mid=np.median(xs[torso])
    width=scale/([.98,1.075,1.,1.0][(idx-1)%4])
    mat=np.array([[width,0,W*.5-mid*width],[0,scale,H*.962-floor*scale]],np.float32)
    return (cv2.warpAffine(rgb,mat,(W,H),flags=cv2.INTER_LINEAR),
            cv2.warpAffine(label,mat,(W,H),flags=cv2.INTER_NEAREST))


def alpha_image(rgb, mask):
    m=mask.astype(np.uint8)*255
    m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))
    n,lab,stats,_=cv2.connectedComponentsWithStats(m)
    for i in range(1,n):
        if stats[i,4]<9:m[lab==i]=0
    # Pull edge colour from inside the same garment. Sampling the studio floor
    # here leaves a pale line on dark fabric and opens gaps at sleeve seams.
    core=cv2.erode(m,np.ones((3,3),np.uint8))
    border=(m>0)&(core==0)
    if border.any() and core.any():
        _,indices=cv2.distanceTransformWithLabels(255-core,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
        colors=np.zeros((indices.max()+1,3),np.uint8)
        colors[indices[core>0]]=rgb[core>0]
        rgb=rgb.copy()
        rgb[border]=colors[indices[border]]
    a=cv2.GaussianBlur(m,(3,3),.42)
    out=np.dstack((rgb,a))
    out[a==0,:3]=0
    return out


def portrait(key, angle):
    role=int(key[-1])
    head,labels=registered(HEADS[role],angle)
    mask=np.isin(labels,[2,11]) & (Y<H*.31)
    if role==0:
        _,xc=np.nonzero((labels==11)&(Y<H*.18))
        if len(xc):
            mask&=(labels==2)|(Y<H*.179)|(np.abs(X-np.median(xc))<W*.042)
    if role==2:
        # The lower hair matte contains reflected red from this portrait's
        # original sweatshirt. Match those edge pixels to the surrounding hair.
        rgb=head.astype(float)
        excess=rgb[:,:,0]-np.maximum(rgb[:,:,1],rgb[:,:,2])
        weight=np.clip((excess-12)/25,0,1)*np.clip((Y/H-.123)/.045,0,1)*(labels==2)
        luma=cv2.cvtColor(head,cv2.COLOR_RGB2GRAY).astype(float)
        hair=np.stack((luma*.80,luma*.73,luma*.69),axis=2)
        head=np.uint8(rgb*(1-weight[:,:,None])+hair*weight[:,:,None])
    return alpha_image(head,mask)


@lru_cache(maxsize=256)
def grip(idx,angle):
    _,labels=registered(idx,angle)
    desired=W*(.50-.17*np.cos(np.pi*angle/4))
    options=[]
    for label in (14,15):
        yy,xx=np.nonzero((labels==label)&(Y>H*.40)&(Y<H*.65))
        if len(yy)>3:
            low=np.percentile(yy,99)
            options.append((float(np.median(xx[yy>low-5])),float(low-4)))
    return min(options,key=lambda pt:abs(desired-pt[0])) if options else (desired,H*.548)


@lru_cache(maxsize=8)
def bag_source(key):
    rgb,lab=registered(DONORS[key],0)
    mask=lab==16
    _, components, stats, _=cv2.connectedComponentsWithStats(mask.astype(np.uint8))
    mask=components==(1+np.argmax(stats[1:,cv2.CC_STAT_AREA]))
    y,x=np.nonzero(mask)
    first=np.percentile(y,1.2)
    return alpha_image(rgb,mask),float(np.median(x[y<first+3])),float(first+2)


def bag_pose(key,angle):
    bag,cx,cy=bag_source(key)
    whole=int(angle)%8;f=angle%1
    a=np.array(grip(BODY,whole));b=np.array(grip(BODY,(whole+1)%8))
    hx,hy=a*(1-f)+b*f
    width=.32+.68*abs(np.cos(np.pi*angle/4))
    mat=np.float32([[width,0,hx-cx*width],[0,1,hy-cy]])
    return cv2.warpAffine(bag,mat,(W,H),flags=cv2.INTER_LINEAR)


def runs(mask):
    edges=np.flatnonzero(np.diff(np.r_[False,mask,False]))
    return [(a,b) for a,b in zip(edges[::2],edges[1::2]) if b-a>=2]


LEG_REFERENCE = 3


def leg_edges(row, paired):
    """Four ordered rails, including the gap between two visible calves."""
    spans = runs(row)
    if not spans:
        return None
    spans = sorted(sorted(spans, key=lambda p: p[1]-p[0], reverse=True)[:2])
    left, right = spans[0][0], spans[-1][1]
    if paired and len(spans) == 2:
        return np.float32([left, spans[0][1], spans[1][0], right])
    mid = (left+right)*.5
    return np.float32([left, mid-.12, mid+.12, right])


def ankle_edges(idx, angle):
    _, labels = registered(idx, angle)
    bands = [leg_edges(labels[y]!=0, angle not in (2,6)) for y in range(447,454)]
    return np.median([b for b in bands if b is not None], axis=0)


@lru_cache(maxsize=192)
def ankle_grid(idx, angle):
    # Match ankle centres as well as span. A single translation makes the
    # second foot miss its shoe whenever two photographers' stances differ.
    source, target = ankle_edges(idx, angle), ankle_edges(LEG_REFERENCE, angle)
    # Outside the ankles translate rigidly, so side views retain their toes.
    xp = np.r_[0,target,W-1]
    fp = np.r_[source[0]-target[0],source,W-1+source[-1]-target[-1]]
    return np.interp(np.arange(W), xp, fp).astype(np.float32)


def align_lower(image, idx, angle):
    weight = np.clip((Y/H-.43)/.38,0,1)
    weight *= weight*(3-2*weight)
    return cv2.remap(image, X+(ankle_grid(idx,angle)-X)*weight, Y, cv2.INTER_LINEAR)


def resample_row(edges, target):
    # Keep the two fabric/skin surfaces separate even when their projections touch.
    knots = np.r_[0,target,W-1]
    return np.interp(np.arange(W),knots,np.r_[edges[0],edges,edges[-1]-1]).clip(0,W-1)


def shoe_parts(key, angle):
    idx = 27 if key=='plainShoes' else DONORS[key]
    rgb, lab = registered(idx,angle)
    r,g,b = rgb.astype(np.int16).transpose(2,0,1)
    foot = (lab!=0)&(lab!=16)&(Y>H*.844)
    # A light sock against the floor is sometimes labelled background across
    # its entire width. Bridge the gap between the two photographed edges.
    foot = cv2.morphologyEx(foot.astype(np.uint8), cv2.MORPH_CLOSE,
                            cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,25))).astype(bool)
    if key in ('shoes0','shoes1','shoes3','plainShoes'):
        dye = np.maximum(np.maximum(r,g),b)<115
    elif key in ('shoes7','shoes9'):
        dye = (r<170)&(g<133)&(b<118)&(r>=g)
    elif key=='shoes13':
        dye = (r-b>36)&(g-b>17)
    elif key=='shoes15':
        dye = (b>=r-7)&(b>=g-5)&(r<229)
    else:
        dye = (r>b+12)&(r>145)
    # Learn the collar at each pixel; tiny isolated motifs higher on the sock
    # cannot enter unless connected to the shoe near its sole.
    candidate = foot & (Y>H*.886) & (dye | (Y>H*.948))
    closed=cv2.morphologyEx(candidate.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))
    _,regions,stats,_=cv2.connectedComponentsWithStats(closed)
    ids=np.unique(regions[(Y>H*.938)&candidate])
    shoe=foot & np.isin(regions,ids[ids!=0])
    if key=='plainShoes':
        lum=cv2.cvtColor(rgb,cv2.COLOR_RGB2GRAY)
        rgb=np.uint8(np.clip(lum[:,:,None]*.72+[28,27,25],0,255))
    return align_lower(alpha_image(rgb,shoe),idx,angle), align_lower(foot.astype(np.uint8)*255,idx,angle)


def leg_surface(shoe, angle):
    """A photographic calf terminating inside *this* shoe's footprint."""
    rgb, lab=registered(LEG_REFERENCE,angle)
    _,foot=shoe_parts(shoe,angle)
    skin=np.isin(lab,[12,13])
    body=(lab!=0)&(lab!=16)&~np.isin(lab,[14,15])
    paired=angle not in (2,6)
    # The original calf is unobscured to just above the patterned sock cuff.
    # Extend its longitudinal texture smoothly over the narrow ankle.
    median=np.median(rgb[skin&(Y>H*.60)&(Y<H*.78)],axis=0)
    tone=np.clip(rgb.astype(float)-median+[205,165,136],0,255).astype(np.uint8)
    out=np.zeros((H,W,4),np.uint8)
    columns=np.arange(W)
    for y in range(int(.466*H),H):
        sy=int(np.interp(y,[.466*H,.57*H,.714*H,.92*H,H],[.554*H,.57*H,.714*H,.806*H,.806*H]))
        source=leg_edges(skin[sy],paired)
        if source is None: continue
        ref=leg_edges(body[int(np.clip(y,H*.595,H*.869))],paired)
        fitted=leg_edges(foot[y]>120,paired)
        if y>=H*.874 and fitted is None: continue
        edge=ref if fitted is None else fitted if ref is None else (
            ref+(fitted-ref)*np.clip((y/H-.85)/.024,0,1))
        if edge is None: continue
        sx=resample_row(source,edge)
        lo=np.floor(sx).astype(int); fraction=(sx-lo)[:,None]
        out[y,:,:3]=tone[sy,lo]*(1-fraction)+tone[sy,np.minimum(W-1,lo+1)]*fraction
        inside=(columns>=edge[0])&(columns<edge[3])
        if paired: inside &= (columns<edge[1])|(columns>=edge[2])
        out[y,:,3]=foot[y] if y>=H*.874 else inside*255
    out[:,:,3]=cv2.GaussianBlur(out[:,:,3],(3,3),.52)
    return out


def stocking(key, angle):
    """A colour field clipped to the dressed foot at composition time."""
    idx=DONORS[key]
    rgb,lab=registered(idx,angle)
    rgb=align_lower(rgb,idx,angle)
    fg=align_lower(((lab!=0)&(lab!=16)).astype(np.uint8)*255,idx,angle)>128
    cuff=int(H*SOCK_TOP[key])
    # Above the shoe, keep the complete sock print. Below it continue the knit
    # so that openings in a Mary Jane show this selected sock.
    out=np.zeros((H,W,4),np.uint8)
    for y in range(cuff,int(H*.976)):
        sy=min(int(H*.876), y)
        if y>sy: sy-=int((y-sy)/3)%6
        xs=np.flatnonzero(fg[sy])
        if xs.size<2:continue
        pick=np.searchsorted(xs,np.arange(W)).clip(1,len(xs)-1)
        nearest=np.where(abs(xs[pick]-np.arange(W))<abs(xs[pick-1]-np.arange(W)),xs[pick],xs[pick-1])
        out[y,:, :3]=rgb[sy,nearest]
        out[y,:,3]=np.uint8(255*min(1,(y-cuff+.5)/1.5))
    return out


def limb(key, angle):
    item=key.removeprefix('limb-')
    basic=item.startswith('plain')
    slot={'plainTop':'top','plainBottom':'bottom'}.get(item,SLOTS.get(item))
    idx=27 if basic else DONORS[item]
    rgb,lab=registered(idx,angle)
    arm=np.isin(lab,[14,15])&(Y>H*.17)&(Y<H*.66)
    skin=(lab==11)&(Y<H*.17)
    source=np.median(rgb[skin],axis=0) if skin.any() else np.array(SKIN[(idx-1)%4])
    tone=np.uint8(np.clip(rgb.astype(float)-source+np.array(SKIN[0]),0,255))
    mask=arm.copy()
    if slot in ('top','dress'):
        mask|=(lab==11)&(Y>H*.174)&(Y<H*.31)
        # A donor's hair can hide the back of its collar. Supply a shoulder
        # underneath the replacement portrait and stop exactly at the shirt.
        cloth=np.isin(lab,[4,7,17])
        center=W*.5-3*np.sin(angle*np.pi/4)
        span=np.interp(Y[:,0],[H*.146,H*.17,H*.206,H*.245],[9,15,40,53])[:,None]
        inside=np.isin(lab,[2,11])&(np.abs(X-center)<span)&(Y>H*.143)&(Y<H*.249)
        distance=cv2.distanceTransform((~cloth).astype(np.uint8),cv2.DIST_L2,3)
        patch=inside&(distance<H*.062)&~mask
        shade=np.clip((Y-H*.20)*.44-abs(X-center)*.12,-18,3)
        tone[patch]=np.clip(np.array(SKIN[0])+shade[patch,None],0,255)
        mask|=patch
    return alpha_image(tone,mask)


def fit_waist(cut):
    # Map a band of photographed fabric up to the waist. All columns retain their
    # folds, shading and outline; below the upper hip the garment stays in place.
    y,x=np.nonzero(cut[:,:,3]>128)
    if not len(y):return cut
    middle=np.abs(x-np.median(x))<max(5,np.ptp(x)*.24)
    edge=float(np.percentile(y[middle],2)) if middle.any() else float(y.min())
    rise=np.clip(edge-H*.356,0,H*.115)
    if rise<1:return cut
    end=min(float(np.percentile(y,90)),edge+H*.095)
    blend=np.clip((end-Y)/max(1,end-edge+rise),0,1)
    center=float(np.median(x[middle]))
    taper=1-.18*blend
    return cv2.remap(cut,np.float32(center+(X-center)/taper),(Y+rise*blend).astype(np.float32),cv2.INTER_LINEAR)


def restore_fabric(rgb,mask,labels,upper=False):
    """Continue photographed fabric behind the source hand, bag or hair."""
    mask=mask.astype(np.uint8)
    repaired=cv2.morphologyEx(mask,cv2.MORPH_CLOSE,
                              cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(23,65)))
    add=(repaired>0)&(mask==0)&np.isin(labels,[1,2,11,14,15,16])
    if upper:
        # Hair hanging over a collar often cuts a square hole in the back once
        # the source portrait is replaced. Continue shoulders only inside them.
        for y in range(int(H*.174),int(H*.31)):
            xs=np.flatnonzero(mask[y])
            if xs.size>1:
                add[y,xs[0]:xs[-1]] |= np.isin(labels[y,xs[0]:xs[-1]],[2,16])
    if add.any():
        inner=cv2.erode(mask,np.ones((5,5),np.uint8))
        if not inner.any():inner=mask
        _,near=cv2.distanceTransformWithLabels(1-inner,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
        palette=np.zeros((near.max()+1,3),np.uint8)
        palette[near[inner>0]]=rgb[inner>0]
        rgb=rgb.copy();rgb[add]=palette[near[add]]
    return alpha_image(rgb,(mask>0)|add)


def behind_bag(mask,labels,angle):
    """Interpolate the two photographed contours above and below an occlusion."""
    mask=mask.astype(bool)
    bag=labels==16
    if not bag.any():return np.zeros_like(mask)
    paired=angle not in (2,6)
    rows=np.arange(H)
    rails=np.full((H,4),np.nan)
    for y in np.flatnonzero(mask.any(axis=1)):
        edge=leg_edges(mask[y],paired)
        if edge is not None:rails[y]=edge
    valid=np.isfinite(rails[:,0]) & (rows>H*.45)
    if valid.sum()<3:return np.zeros_like(mask)
    # Compare to a smooth coarse track first, so a handbag next to the leg
    # does not become part of it. Completely hidden rows have no measurements.
    coarse=np.column_stack([np.interp(rows,rows[valid],v[valid]) for v in rails.T])
    candidates=bag & (X>coarse[:,0:1]-8) & (X<coarse[:,3:4]+8)
    clean=valid & ~candidates.any(axis=1)
    if clean.sum()<3:return np.zeros_like(mask)
    outline=np.column_stack([np.interp(rows,rows[clean],v[clean]) for v in rails.T])
    occluded=candidates.any(axis=1)&(rows>rows[clean][0])&(rows<rows[clean][-1])
    inside=(X>=outline[:,0:1])&(X<outline[:,3:4])
    if paired:inside &= (X<outline[:,1:2])|(X>=outline[:,2:3])
    return bag&inside&occluded[:,None]&~mask


def waist_panel(rgb,mask,labels,long,angle):
    # Shirts, forearms and handbag handles obscure the middle of several
    # photographed waistbands. Reconstruct the cloth inside its two outer
    # edges before stretching it up to the new top.
    mask=mask.astype(np.uint8)
    yy,xx=np.nonzero(mask)
    if not len(yy):return alpha_image(rgb,mask)
    top,hem=np.percentile(yy,[1,98])
    last=int(min(hem-2,top+(hem-top)*(.31 if long else .9)))
    repaired=np.zeros_like(mask)
    for y in range(int(top),last):
        row=np.flatnonzero(mask[y])
        if row.size<3:continue
        # Isolated stripes outside a skirt belong to its source accessory.
        lo,hi=row[0],row[-1]
        repaired[y,lo:hi+1]=1
    fill=(repaired>0)&(mask==0)
    if long: fill |= behind_bag(mask,labels,angle)
    # Keep the front panel continuous across the hand up to the hem.
    fill |= (cv2.morphologyEx(mask,cv2.MORPH_CLOSE,
              cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(17,33)))>0)&(mask==0)&(labels==16)
    if fill.any():
        inner=cv2.erode(mask,np.ones((5,5),np.uint8))
        # Sample the fabric several pixels inside its cut edge: a parser
        # boundary can retain the colour of the overlying hand or bag.
        if not inner.any():inner=mask
        _,near=cv2.distanceTransformWithLabels(1-inner,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
        palette=np.zeros((near.max()+1,3),np.uint8)
        palette[near[inner>0]]=rgb[inner>0]
        rgb=rgb.copy();rgb[fill]=palette[near[fill]]
    return restore_fabric(rgb,(mask>0)|fill,labels)


@lru_cache(maxsize=1)
def catalogue_looks():
    return json.loads((ROOT/'catalog.json').read_text(encoding='utf8'))['looks']


def bottom_source(key,angle):
    preferred=DONORS[key]
    def visible(number):
        _,lab=registered(number,angle)
        return np.count_nonzero(np.isin(lab,[5,6])&(Y>H*.40)&(Y<H*.56))
    if visible(preferred)>350:return preferred
    choices=[int(look['id'][4:]) for look in catalogue_looks() if key in look['items']]
    return max(choices,key=visible)


def pleated_panel(rgb,labels):
    # The white pleated skirt has no brown belt. A sleeve, hand or belt in the
    # original styling is frequently included in the skirt segmentation.
    r,g,b=rgb.astype(np.int16).transpose(2,0,1)
    mask=np.isin(labels,[5,6])&(Y>H*.34)&(Y<H*.69)
    white=mask&(np.minimum.reduce([r,g,b])>115)&(r-b<31)&(r-g<24)
    _,cc,stats,_=cv2.connectedComponentsWithStats(white.astype(np.uint8))
    ids=[i for i in range(1,len(stats)) if stats[i,cv2.CC_STAT_AREA]>65]
    clean=np.isin(cc,ids)
    ys,xs=np.nonzero(clean)
    if not len(xs):return alpha_image(rgb,mask)
    y0,y1=np.percentile(ys,[1,99])
    body=np.zeros_like(mask)
    for y in range(int(y0),int(y1)+1):
        band=clean[max(0,y-3):y+4].any(axis=0)
        bounds=np.flatnonzero(band)
        if bounds.size:body[y,bounds[0]:bounds[-1]+1]=True
    source=cv2.erode(clean.astype(np.uint8),np.ones((3,3),np.uint8))
    _,near=cv2.distanceTransformWithLabels(1-source,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
    palette=np.zeros((near.max()+1,3),np.uint8)
    palette[near[source>0]]=rgb[source>0]
    colors=rgb.copy();repair=body&~clean;colors[repair]=palette[near[repair]]
    return alpha_image(colors,body)


def garment(key, angle):
    basic=key.startswith('plain')
    product={'plainTop':'top5','plainBottom':'bottom2','plainShoes':'shoes0'}.get(key,key)
    slot=SLOTS[product]
    idx=DONORS[product]
    if slot=='bottom' and not basic:idx=bottom_source(key,angle)
    if slot=='bag':return bag_pose(key,angle)
    rgb,lab=registered(idx,angle)
    if basic:
        rgb,lab=registered(27,angle)
    if slot=='socks':return stocking(key,angle)
    if slot=='shoes':return shoe_parts(key,angle)[0]
    if slot=='top':mask=np.isin(lab,[4,17])
    elif slot=='bottom':mask=np.isin(lab,[5,6,8])&(Y<H*.965)
    elif slot=='dress':mask=np.isin(lab,[4,5,6,7,8,17])&(Y<H*.93)
    elif slot=='hat':mask=(lab==1)&(Y<H*.21)
    else:raise ValueError(f'Unknown garment slot {slot}')
    if slot=='bottom' and not basic:
        if key=='bottom11':return align_lower(fit_waist(pleated_panel(rgb,lab)),idx,angle)
        if key=='bottom6':
            # Find the pronounced wide-denim-hem to narrow-sock transition.
            width=mask.sum(axis=1);band=np.arange(int(H*.80),int(H*.90))
            ratio=np.array([np.mean(width[y:y+4])/max(1,np.mean(width[y-8:y-4])) for y in band])
            hem=int(band[np.argmin(ratio)])
            if ratio.min()<.70:mask &= Y<hem+1
        # Only the garment connected to the hip belongs to this layer. Socks can
        # receive the same label as trousers in the original segmentation.
        count,components,stats,_=cv2.connectedComponentsWithStats(mask.astype(np.uint8))
        selected=[i for i in range(1,count) if stats[i,cv2.CC_STAT_AREA]>=30
                  and np.any((components==i)&(Y>H*.385)&(Y<H*.54))]
        long=key in ('bottom2','bottom6','bottom14')
        if long:
            # A handbag can fully cover both trouser legs in profile. Keep
            # the photographed cuffs on the other side of that occlusion.
            selected.extend(i for i in range(1,count) if i not in selected
                            and stats[i,cv2.CC_STAT_AREA]>45
                            and H*.52<stats[i,cv2.CC_STAT_TOP]<H*.85)
        cut=waist_panel(rgb,np.isin(components,selected),lab,long,angle)
        return align_lower(fit_waist(cut),idx,angle)
    if basic and mask.any():
        grey=cv2.cvtColor(rgb,cv2.COLOR_RGB2GRAY).astype(float)
        color={'top':[215,210,200],'bottom':[72,71,70],'shoes':[72,66,61]}[slot]
        luminance=np.median(grey[mask])
        rgb=np.uint8(np.clip(np.array(color)[None,None,:]*(.32+.68*(cv2.GaussianBlur(grey,(0,0),2.1) if slot=='top' else grey)[:,:,None]/max(luminance,12)),0,255))
    cut=waist_panel(rgb,mask,lab,True,angle) if slot=='bottom' else restore_fabric(rgb,mask,lab,slot in ('top','dress'))
    if slot=='bottom':return align_lower(fit_waist(cut),27 if basic else idx,angle)
    return align_lower(cut,idx,angle) if slot=='dress' else cut


SKIN=[[203,163,137],[145,94,69],[185,137,102],[214,166,139]]
SOCK_TOP={'socks0':.809,'socks3':.792,'socks6':.820,'socks7':.829,'socks10':.804,'socks12':.820,'socks14':.818,'socks15':.825}

STEPS=6


def over(bottom,top):
    a=top[:,:,3:].astype(np.float32)/255
    b=bottom[:,:,3:].astype(np.float32)/255*(1-a)
    return np.uint8(np.dstack(((top[:,:,:3]*a+bottom[:,:,:3]*b)/np.maximum(a+b,1e-6),(a+b)*255)).clip(0,255))


def premul(im):
    result=im.copy()
    result[:,:,:3]=np.uint8(np.rint(im[:,:,:3]*np.float32(1/255)*im[:,:,3:]))
    return result


def body_reference(key):
    if key.startswith('leg-'):return key
    if key=='plainShoes' or SLOTS.get(key)=='shoes':return 'leg-'+key
    if key.startswith('head'):return HEADS[int(key[-1])]
    if key.startswith('socks'):return LEG_REFERENCE
    item=key.removeprefix('limb-')
    return 27 if item.startswith('plain') else DONORS[item]


@lru_cache(maxsize=2)
def body_volume(reference):
    try:
        from .turntable_volume import PhotoVolume
    except ImportError:
        from turntable_volume import PhotoVolume
    masks=[]
    for i in range(8):
        idx=LEG_REFERENCE if isinstance(reference,str) else reference
        _,lab=registered(idx,i)
        mask=(lab!=0)&(lab!=16)
        mask|=behind_bag(mask,lab,i)
        if isinstance(reference,str):
            calf=leg_surface(reference[4:],i)[:,:,3]>100
            mask[int(H*.566):]=calf[int(H*.566):]
        mask=cv2.morphologyEx(mask.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((5,3),np.uint8))>0
        masks.append(mask)
    return PhotoVolume(masks)


def leg_tracks(im):
    alpha=im[:,:,3]>90
    rows=np.flatnonzero(alpha.any(axis=1))
    spans=[];known=[]
    for y in rows:
        edge=leg_edges(alpha[y],True)
        if edge is not None:spans.append(edge);known.append(y)
    coords=np.float32([np.interp(np.arange(H),known,column) for column in np.float32(spans).T]).T
    coords=cv2.GaussianBlur(coords,(1,0),sigmaX=0,sigmaY=1.15)
    return coords,float(known[0]),float(known[-1])


def lower_view(a,b,first,second,t,solid):
    # Keep each trouser leg, ankle and shoe on its own tracked surface. At a
    # profile the two inner contours meet; an accessory cannot create a third leg.
    ca,ay,az=first;cb,by,bz=second
    top=ay+(by-ay)*t;bottom=az+(bz-az)*t
    v=(Y[:,0]-top)/max(1,bottom-top)
    ya=np.float32(ay+v*(az-ay));yb=np.float32(by+v*(bz-by))
    def sample(curve,y):
        return np.float32([np.interp(y,np.arange(H),c) for c in curve.T]).T
    ra,rb=sample(ca,ya),sample(cb,yb)
    dest=ra+(rb-ra)*t
    alpha=np.zeros((H,W),np.float32)
    out=np.zeros((H,W,4),np.float32)
    for side in (0,2):
        left,right=dest[:,side:side+1],dest[:,side+1:side+2]
        coverage=np.maximum(0,np.minimum(right,X+1)-np.maximum(left,X))
        u=np.clip((X+.5-left)/np.maximum(.25,right-left),0,1)
        def tex(im,rail,y):
            sx=rail[:,side:side+1]+u*(rail[:,side+1:side+2]-rail[:,side:side+1]-1)
            return cv2.remap(im,sx,np.broadcast_to(y[:,None],X.shape),cv2.INTER_LINEAR)
        p,q=tex(a,ra,ya),tex(b,rb,yb)
        # A material point follows its leg around the turn. The nearer
        # observation carries the pattern as the far foot passes behind it.
        f=np.clip((t-.31+(u-.5)*.20)/.38,0,1)
        f=(f*f*(3-2*f))[:,:,None]
        mix=p*(1-f)+q*f
        strongest=np.where(p[:,:,3:]>q[:,:,3:],p,q)
        if solid:
            mix=np.where(mix[:,:,3:]<36,strongest,mix)
        out+=mix*coverage[:,:,None]
        alpha+=coverage
    available=out[:,:,3].copy()
    out[:,:,:3]=np.minimum(255,out[:,:,:3]*255/np.maximum(1,available[:,:,None]))
    if solid:
        # Texture is extrapolated only inside the reconstructed material outline.
        invalid=(available<32)&(alpha>.1)&(Y>=top)&(Y<=bottom)
        if invalid.any():
            core=available>100
            _,nearest=cv2.distanceTransformWithLabels((~core).astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
            palette=np.zeros((nearest.max()+1,3),np.uint8)
            palette[nearest[core]]=out[core,:3]
            out[invalid,:3]=palette[nearest[invalid]]
        out[:,:,3]=np.minimum(alpha,1)*255
    out[:,:,3]*=np.clip(np.minimum(Y-top+1,bottom-Y+1),0,1)
    return np.uint8(np.clip(out,0,255))


@lru_cache(maxsize=24)
def photographed_arms(reference,raw):
    import sys
    return [[make_arm(sys.modules[__name__],reference,i,side,raw) for side in range(2)] for i in range(8)]


def arm_view(arms,i,step,cloth):
    import sys
    a,b=arms[i],arms[(i+1)%8];t=step/STEPS
    layers=[]
    shirt=(cloth[:,:,3]>128).astype(np.uint8)
    distance,nearest=cv2.distanceTransformWithLabels(1-shirt,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
    coords=np.zeros((nearest.max()+1,2),np.int32)
    yy,xx=np.where(shirt)
    coords[nearest[yy,xx]]=np.stack((xx,yy),axis=1)
    for side in range(2):
        im=segment(sys.modules[__name__],a[side],b[side],a[1-side][1],b[1-side][1],t)
        # Sleeve and skin belong to independent materials. Join the upper end
        # of the visible wrist/forearm to the nearest point of its actual cuff.
        ys,xs=np.where(im[:,:,3]>115)
        if len(ys) and len(yy):
            root=ys<ys.min()+max(6,(ys.max()-ys.min())*.14)
            yy0,xx0=ys[root],xs[root]
            k=distance[yy0,xx0].argmin();y0,x0=yy0[k],xx0[k]
            if distance[y0,x0]>1:
                endpoint=tuple(coords[nearest[y0,x0]].tolist())
                width=round(np.clip(np.ptp(xs[ys==y0]) if (ys==y0).any() else 3,3,12))
                bridge=np.zeros_like(im)
                cv2.line(bridge,(int(x0),int(y0)),endpoint,tuple(map(int,im[y0,x0,:3]))+(255,),width,cv2.LINE_AA)
                im=over(bridge,im)
        layers.append(im)
    near=0 if i<4 else 1
    far=layers[1-near]
    far[:,:,3]=np.uint8(far[:,:,3].astype(np.float32)*(1-cloth[:,:,3]/255.))
    return over(far,layers[near])


def bake(key,frames):
    y,x=np.nonzero(np.maximum.reduce([im[:,:,3] for im in frames]))
    if not len(x):return None
    left,top=max(0,int(x.min())-9),max(0,int(y.min())-8)
    right,bottom=min(W,int(x.max())+10),min(H,int(y.max())+9)
    cw,ch=right-left,bottom-top
    sheet=Image.new('RGBA',(cw*8,ch*STEPS))
    pre=[premul(im) for im in frames]
    lower=key.startswith(('leg-','bottom','shoes')) or key in ('plainBottom','plainShoes')
    solid=not (key.startswith('shoes') or key=='plainShoes')
    if lower:
        shape=frames if solid else [leg_surface(key,i) for i in range(8)]
        tracks=[leg_tracks(im) for im in shape]
    volume=None if lower or SLOTS.get(key)=='bag' else body_volume(body_reference(key))
    arms=None
    if key.startswith('limb-'):
        ref=body_reference(key)
        arms=photographed_arms(ref,False)
        cloth=[premul(garment(key[5:],i)) for i in range(8)]
        neck=[]
        for i,im in enumerate(frames):
            part=im.copy()
            part[(Y>H*.28)|np.isin(registered(ref,i)[1],[14,15])]=0
            neck.append(premul(part))
    for i in range(8):
        for step in range(STEPS):
            t=step/STEPS
            if not step: im=frames[i]
            elif lower:im=lower_view(pre[i],pre[(i+1)%8],tracks[i],tracks[(i+1)%8],t,solid)
            elif arms is not None:
                view=volume.projection(i+t)
                im=over(volume.texture(neck,view),arm_view(arms,i,step,volume.texture(cloth,view)))
            elif volume is None:im=bag_pose(key,i+t)
            else:im=volume.texture(pre,volume.projection(i+t))
            sheet.paste(Image.fromarray(im[top:bottom,left:right]),(i*cw,step*ch))
    sheet.save(OUT/(key+'.webp'),quality=92,method=3,alpha_quality=100)
    return [left,top,cw,ch]

if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--masks',required=True,type=Path)
    args.add_argument('--model',type=Path)
    args.add_argument('--output',type=Path,default=OUT)
    opts=args.parse_args();CACHE=opts.masks
    OUT=opts.output
    if opts.model:
        CACHE.mkdir(parents=True,exist_ok=True);prepare_masks(CACHE,opts.model)
    OUT.mkdir(exist_ok=True)
    index={'width':W,'height':H,'steps':STEPS,'slots':SLOTS,'layers':{},'targets':{}}
    anchors={'base':BODY,'plainTop':27,**{k:v for k,v in DONORS.items() if SLOTS[k] in ('top','dress')}}
    index['grips']={k:[grip(v,i) for i in range(8)] for k,v in anchors.items()}
    feet=['leg-'+key for key in ['plainShoes',*[k for k,v in SLOTS.items() if v=='shoes']]]
    arms=['limb-'+key for key in ['plainTop',*[k for k,v in SLOTS.items() if v in ('top','dress')]]]
    for key in ['head'+str(i) for i in range(4)]+['plainTop','plainBottom','plainShoes',*DONORS,*feet,*arms]:
        frames=[portrait(key,i) if key.startswith('head') else limb(key,i) if key.startswith('limb-')
                else leg_surface(key[4:],i) if key.startswith('leg-') else garment(key,i) for i in range(8)]
        rect=bake(key,frames)
        if rect is None:continue
        index['layers'][key]=rect
        if key in SLOTS:
            y,x=np.nonzero(frames[0][:,:,3]>100)
            if x.size:index['targets'][key]=[float(np.median(x)/W),float(np.median(y)/H)]
    index['hashes']={key:hashlib.sha256((OUT/(key+'.webp')).read_bytes()).hexdigest()[:12]
                     for key in index['layers']}
    import sys
    from build_captured_clothing import bake_captures,crown_mounts
    from turntable_upper import hidden_wrists,join_cuffs
    bake_captures(sys.modules[__name__],index)
    hidden_wrists(sys.modules[__name__],index)
    join_cuffs(sys.modules[__name__],index)
    crown_mounts(sys.modules[__name__],index)
    (OUT/'index.json').write_text(json.dumps(index,separators=(',',':')),encoding='utf-8')
