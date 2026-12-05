"""Register photographic garment mattes to the fixed 1024 × 1536 fitting-room pose.

Pass a directory containing <key>-generated.png RGBA drafts. The approved
cardigan uses top15-reference.png and an optional top15-mask.png coarse matte.
Shoes and the burgundy raglan are extracted from reviewed on-model photos in assets/fit-sources.
Pass --publish after reviewing the registered layers on the fixed base.
Dependencies: numpy, Pillow, opencv-python-headless.
"""
import argparse
import hashlib
import json
import os
import sqlite3
from contextlib import closing
from pathlib import Path
from tempfile import NamedTemporaryFile

import cv2
import numpy as np
from PIL import Image

if __package__:
    from . import reviewed_tryons
    from .worn_footwear import OPENINGS as WORN_SHOES, extract_shoes
else:
    import reviewed_tryons
    from worn_footwear import OPENINGS as WORN_SHOES, extract_shoes


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "public/assets"
SIZE = (1024, 1536)
BASE_HASH = "fa614d1bd4625d40ed7a37506dd46ba619c26ed00a4b854f91a907400c8015d9"

# Sleeve tips are fractions of the trimmed draft; the other values are
# anatomical landmarks in the base photograph, in pixels.
# cuff row / left cuff center / cuff ease / hem row / half hem width / collar row
UPPER = {
    "top1": (.99, .093, 6, 711, 152, 257), "top4": (.99, .062, 4, 687, 150, 229),
    "top5": (.39, .10, 9, 623, 140, 255),
    "top8": (.36, .105, 6, 707, 145, 244), "top9": (.733, .08, 6, 839, 171, 249),
    "top10": (.861, .066, 5, 809, 166, 239),
    "dress2": (.716, .072, 4, 1045, 179, 254), "dress4": (.81, .066, 11, 933, 166, 265),
    "dress11": (.642, .092, 5, 1032, 194, 332), "dress13": (.623, .073, 6, 1063, 204, 255),
}
SKIRTS = {"bottom7", "bottom11", "bottom12", "bottom15"}
WAIST = {"bottom1":627, "bottom2":622, "bottom6":614, "bottom7":580,
         "bottom11":570, "bottom12":584, "bottom14":620, "bottom15":578}
HEM = {"bottom1":934, "bottom2":1435, "bottom6":1433, "bottom7":932,
       "bottom11":941, "bottom12":937, "bottom14":1417, "bottom15":932}
SOCK_TOP = {"socks0":1198, "socks3":1160, "socks6":1210, "socks7":1394,
            "socks10":1171, "socks12":1208, "socks14":1208, "socks15":1219}


def rgba(path):
    with Image.open(path) as image:
        if "A" not in image.getbands():
            raise ValueError(f"Expected a transparent layer: {path}")
        return np.asarray(image.convert("RGBA")).copy()


def cropped(im):
    """Remove transparent padding and practically invisible generated haze."""
    a = im[:, :, 3]
    stable = np.uint8(a > 75)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(stable)
    if n < 2 or np.mean(a < 12) < .05:
        raise ValueError("Draft does not have a usable garment alpha")
    valid = np.flatnonzero(stats[1:, cv2.CC_STAT_AREA] > max(12, stable.sum() * .0007)) + 1
    core = np.isin(labels, valid).astype('uint8')
    a[(cv2.dilate(core, np.ones((5, 5), np.uint8)) == 0) | (a < 10)] = 0
    x, y, w, h = cv2.boundingRect(core)
    return im[max(0,y-2):y+h+2, max(0,x-2):x+w+2].copy()


def sample(im, x, y):
    """Bilinear remapping in premultiplied alpha; opaque colors never bleed out."""
    premul = im.astype(np.float32)
    premul[:, :, :3] *= premul[:, :, 3:] / 255
    result = cv2.remap(premul, np.float32(x), np.float32(y), cv2.INTER_LINEAR)
    result[:, :, :3] *= 255 / np.maximum(result[:, :, 3:], 1)
    result[result[:, :, 3] < 1] = 0
    return np.uint8(np.clip(result + .5, 0, 255))


def spans(row, minimum=4):
    edges = np.flatnonzero(np.diff(np.r_[False, row, False])).reshape(-1, 2)
    return [(int(l), int(r-1)) for l,r in edges if r-l >= minimum]


def thin_plate(im, points):
    """Smooth inverse landmark transform, evaluated on a 4px grid."""
    src, dst = np.float64(points).transpose(1,0,2)
    dst /= 1024
    def radial(a, b):
        squared = ((a[:, None] - b[None, :]) ** 2).sum(axis=2)
        return squared * np.log(np.maximum(squared, 1e-12))
    linear = np.column_stack([np.ones(len(dst)), dst])
    matrix = np.block([[radial(dst, dst) + np.eye(len(dst))*1e-8, linear],
                       [linear.T, np.zeros((3,3))]])
    coeff = np.linalg.solve(matrix, np.vstack([src, np.zeros((3,2))]))
    yy, xx = np.mgrid[0:SIZE[1]+1:4, 0:SIZE[0]+1:4]
    grid = np.column_stack([xx.ravel(), yy.ravel()]) / 1024
    coords = (radial(grid, dst) @ coeff[:-3] + coeff[-3] + grid @ coeff[-2:]).reshape(*yy.shape,2)
    # Pixel centers on this lattice are at 0, 4, 8 ... , not half a cell in.
    y, x = np.mgrid[:SIZE[1], :SIZE[0]].astype('float32')
    full = cv2.remap(coords.astype('float32'), x/4, y/4, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    return sample(im, full[:,:,0], full[:,:,1])


def fit_upper(key, im):
    cuff_y, cuff_x, ease, hem, hem_width, neck = UPPER[key]
    h,w = im.shape[:2]
    alpha = im[:,:,3] > 95
    points = []
    def edge(u, bottom=False):
        rows = np.flatnonzero(alpha[:,min(w-1,round(u*(w-1)))])
        return int(rows[-1] if bottom else rows[0])
    def anchor(u, y, x2, y2):
        points.append(((u*(w-1), y), (x2,y2)))
    if key in {"top5","top8"}:
        return short_sleeves(key,im)
    for side in (0,1):
        flip = lambda x: 1-x if side else x
        for u,x2,y2 in ((.37,449,neck), (.19,345,284 if key!='dress11' else 336)):
            anchor(flip(u),edge(flip(u)),1024-x2 if side else x2,y2)
        u = flip(cuff_x)
        col = int(u*w)
        endings = np.flatnonzero(np.diff(np.r_[alpha[:,col],False].astype(int)) == -1)
        tip = min(endings, key=lambda y: abs(y/h-cuff_y))
        inside = max(0, tip-round(h*.028))
        runs = spans(alpha[inside])
        l,r = min(runs, key=lambda lr: abs((lr[0]+lr[1])/2-col))
        # A short sleeve can touch the bodice at the inner edge.
        if r-l > w*.30:
            l,r = (0,round(.20*w)) if not side else (round(.80*w),w-1)
        wrist = 310 if not side else 703
        target_y = 769
        half = 22 + ease
        for f in (.07,.50,.93):
            sx = l+f*(r-l)
            col_ends=np.flatnonzero(np.diff(np.r_[alpha[:,round(sx)],False].astype(int)) == -1)
            sy = min(col_ends,key=lambda v:abs(v-tip)) if len(col_ends) else tip
            depth = 2.8*(2*f-1)**2
            points.append(((sx,sy),(wrist+(2*f-1)*half*.86,target_y+depth)))
        for t, outer, dest_y in ((.50,309,518),(.79,287,662)):
            sy=round(neck_fraction(key)*h+(tip-neck_fraction(key)*h)*t)
            run=spans(alpha[sy])[0 if not side else -1]
            outer_x = 1017-outer if side else outer
            if key in {"top1","top9","dress11"}: outer_x += 8 if side else -8
            points.append(((run[1] if side else run[0],sy),(outer_x,dest_y)))
        uhem = .25 if not key.startswith('dress') else .13
        if key=='top9': uhem=.28
        if key=='dress4': uhem=.235
        uhem=flip(uhem)
        sy=edge(uhem,True)
        side_hem=hem-(h-sy)*.50
        if key in {'top1','top4'}:
            # The sleeve tips extend below the ribbed waistband on these products.
            side_hem=hem+np.clip((sy-edge(.5,True))*.5,-12,12)
        anchor(uhem,sy,510+(1 if side else -1)*hem_width*.88,side_hem)
    if key!='top9':
        if key not in {"top4","top10","top8"}:
            anchor(.5,edge(.5),510,{"dress11":337,"top5":303,"top1":302}.get(key,298))
        # Open shirts have a split between the hem tails.
        if key!='top8':
            anchor(.5,edge(.5,True),510,hem)
    if key=='dress4':
        # Keep horizontal knit stripes and give the skirt room around both hips.
        for u,dx in ((.18,345),(.82,674)):
            anchor(u,.85*h,dx,829)
    result=thin_plate(im,points)
    opening={"top1":13,"top4":1,"top9":6,"top10":1,
             "dress2":2,"dress4":6,"dress11":7,"dress13":4}[key]
    for wrist in (310,703):
        y,x=np.mgrid[745:788,wrist-half-3:wrist+half+4]
        curve=769-opening+(opening+2.5)*np.minimum(1,((x-wrist)/half)**2)
        region=result[745:788,wrist-half-3:wrist+half+4,3]
        region[:]=np.uint8(region*np.clip(curve-y+.5,0,1))
    return result


def short_sleeves(key, im):
    h,w=im.shape[:2]
    alpha=im[:,:,3]>100
    top,end=(255,625) if key=="top5" else (242,700)
    tip=424 if key=="top5" else 413
    y=np.arange(top-2,end+3)
    sy=np.interp(y,[top,290,tip,end],[0,h*.12,h*.39,h-1])
    # Use the outside shoulder contour only above the armscye. A rigid mesh at
    # individual short-sleeve tips can pinch the shoulder or tilt a button placket.
    stations=[top,293,320,351,378,tip,560,end]
    src_rows=np.interp(stations,[top,290,tip,end],[0,h*.12,h*.39,h-1]).astype(int)
    width=[]
    for row,half in zip(src_rows[1:5],[151,172,188,198]):
        xs=np.flatnonzero(alpha[row]);width.append(2*half/max(1,xs[-1]-xs[0]))
    base_scale=402/w
    scales=np.interp(y,stations,[width[0],*width,base_scale,base_scale,base_scale])
    x=np.arange(SIZE[0])[None,:]
    ix=(x-509)/scales[:,None]+(w-1)*.5
    board=np.zeros((SIZE[1],SIZE[0],4),np.uint8)
    board[y[0]:y[-1]+1]=sample(im,ix,np.broadcast_to(sy[:,None],ix.shape))
    return board


def neck_fraction(key):
    return .025 if key=="dress11" else .09


def cardigan(photo, coarse):
    """Use actual pixels from the approved reference, including its curved cuff openings."""
    rgb=np.asarray(Image.open(photo).convert("RGB"))
    if rgb.shape[:2] != (SIZE[1],SIZE[0]) or coarse.shape[:2]!=rgb.shape[:2]:
        raise ValueError("Cardigan reference and coarse matte must match the base canvas")
    alpha=coarse[:,:,3]
    core=np.uint8(alpha>120)
    mask=np.zeros(core.shape,np.uint8)
    mask[cv2.dilate(core,np.ones((33,33),np.uint8))>0]=cv2.GC_PR_BGD
    mask[core>0]=cv2.GC_PR_FGD
    mask[cv2.erode(core,np.ones((29,29),np.uint8))>0]=cv2.GC_FGD
    cv2.setRNGSeed(10)
    cv2.grabCut(cv2.cvtColor(rgb,cv2.COLOR_RGB2BGR),mask,None,None,None,5,cv2.GC_INIT_WITH_MASK)
    matte=np.uint8((mask&1)*255)
    # Pale jacquard stitches can be as bright as the wall. Recover the sleeve
    # contours across those bands from the adjacent rows of the same photograph.
    rows=np.arange(316,728)
    outside=[]
    for y in rows:
        silhouette=np.flatnonzero(matte[y])
        outside.append((silhouette[0],silhouette[-1]))
    outside=np.float32(outside)
    for side in (0,1):
        direction=1 if side==0 else -1
        rail=outside[:,side]*direction
        clean=cv2.morphologyEx(rail[:,None],cv2.MORPH_OPEN,np.ones((35,1),np.uint8))
        clean=cv2.GaussianBlur(clean,(1,13),3).ravel()*direction
        for y,edge in zip(rows,clean):
            x=int(round(edge))
            l,r=(x,x+32) if side==0 else (x-32,x)
            matte[y,l:r+1]=255
    # Trace the boundary between ribbing and skin in the supplied photograph.
    # Near the opening, both materials have similar colors.
    for outline in (
        [(273,752),(323,752),(325,761),(326,766),(324,770),(320,767),(312,765),
         (300,765),(290,767),(281,770),(277,774),(274,772)],
        [(680,752),(727,752),(728,767),(726,774),(723,772),(718,769),(708,766),
         (698,765),(689,765),(683,767),(679,771),(678,768)],
    ):
        xs,ys=np.array(outline).T
        matte[758:802,xs.min()-6:xs.max()+7]=0
        clip=np.zeros_like(matte)
        cv2.fillPoly(clip,[np.int32(outline)],255,lineType=cv2.LINE_AA)
        matte[758:802]=np.maximum(matte[758:802],clip[758:802])
    matte=cv2.GaussianBlur(matte,(3,3),.55)
    # Measure the same exposed hand contour below each cuff on both photos.
    base=np.asarray(Image.open(ASSETS/'base-model.png').convert('RGB'))
    offsets=[]
    for l,r in [(260,343),(670,744)]:
        offsets.append(float(np.median([
            (np.flatnonzero(skin_row(base[y,l:r])).mean()-np.flatnonzero(skin_row(rgb[y,l:r])).mean())
            for y in range(782,808)
        ])))
    y,x=np.mgrid[:SIZE[1],:SIZE[0]].astype('float32')
    rise=np.clip((y-495)/260,0,1)
    ramp=rise*rise*(3-2*rise)
    dx=ramp*(offsets[0]*np.exp(-((x-309)/83)**4)+offsets[1]*np.exp(-((x-703)/83)**4))
    return sample(np.dstack([rgb,matte]),x-dx,y),offsets


def skin_row(rgb):
    r,g,b=rgb.astype('int16').T
    return (r-g>26)&(g-b>10)


def worn_raglan(base, hands):
    """Extract the thin burgundy knit photographed on the fixed pose (crop x=128..895)."""
    with Image.open(ROOT/'assets/fit-sources/tops/top6-worn.webp') as photo:
        if photo.width*4 != photo.height*3:
            raise ValueError("Expected the fixed 3:4 upper-body crop")
        rgb=np.array(photo.convert('RGB'))
    r,g,b=rgb.astype(np.int16).transpose(2,0,1)
    seed=np.uint8((r-g>13)&(b-g>2)&(r-b>14))
    seed[:rgb.shape[0]//4]=0
    _,labels,stats,_=cv2.connectedComponentsWithStats(seed)
    core=np.uint8(labels==1+np.argmax(stats[1:,cv2.CC_STAT_AREA]))
    kernel=np.ones((7,7),np.uint8)
    mask=np.full(core.shape,cv2.GC_BGD,np.uint8)
    mask[cv2.dilate(core,kernel)>0]=cv2.GC_PR_BGD
    mask[core>0]=cv2.GC_PR_FGD
    mask[cv2.erode(core,kernel)>0]=cv2.GC_FGD
    cv2.setRNGSeed(6)
    cv2.grabCut(cv2.cvtColor(rgb,cv2.COLOR_RGB2BGR),mask,None,None,None,4,cv2.GC_INIT_WITH_MASK)
    matte=(mask&1)*255
    tile=Image.fromarray(np.dstack((rgb,matte))).resize((768,1024),Image.Resampling.LANCZOS)
    board=np.zeros((SIZE[1],SIZE[0],4),np.uint8)
    board[:1024,128:896]=np.asarray(tile)

    # Register in height, keeping the photographed shoulder slope and raglan seams.
    # The hem and the two cuffs have independent landmarks on this long tunic.
    y,x=np.mgrid[:1024,:SIZE[0]].astype('float32')
    cuff=np.interp(y,[0,200,275,435,600,768,900,1023],[0,200,281,435,600,786,900,1023])
    hem=np.interp(y,[0,200,275,435,600,832,910,1023],[0,200,281,435,600,878,910,1023])
    torso=np.exp(-((x-510)/139)**6)
    board[:1024]=sample(board,x,cuff+(hem-cuff)*torso)
    cover_foundation('top6',board,base)
    fit_sleeves(board,base)
    board=align_cuffs(board,base)
    cover_hands(board,hands)
    return board


def wrist_centers(board,base):
    centers=[]
    for lo,hi in [(255,350),(663,754)]:
        samples=[]
        for y in range(747,755):
            arm=np.flatnonzero(skin_row(base[y,lo:hi]))
            cuff=spans(board[y,lo:hi,3]>128)
            if not cuff or not len(arm):
                raise ValueError("A long sleeve misses the fixed wrist")
            l,r=min(cuff,key=lambda pair:abs(np.mean(pair)-arm.mean()))
            samples.append(((l+r)*.5+lo,(arm.min()+arm.max())*.5+lo))
        centers.append(np.median(samples,axis=0))
    return centers


def align_cuffs(board,base):
    y,x=np.mgrid[540:800,:SIZE[0]].astype('float32')
    displacement=np.zeros_like(x)
    t=np.clip((y-540)/205,0,1)
    for actual,target in wrist_centers(board,base):
        displacement+=(target-actual)*np.exp(-((x-target)/69)**4)*t*t*(3-2*t)
    result=board.copy()
    result[540:800]=sample(board,x-displacement,y)
    return result


def arm_sections(base,y):
    skin=spans(skin_row(base[y]),10)
    for centers in ([360,350,328,308],[661,665,684,706]):
        center=np.interp(y,[325,510,635,751],centers)
        yield center,min(skin,key=lambda run:abs(np.mean(run)-center))


def fit_sleeves(board,base):
    """Carry each forearm edge through the elbow to the cuff, keeping the print centered."""
    rows=np.arange(322,752)
    rails=[]; shifts=[]
    for y in rows:
        fabric=spans(board[y,:,3]>90,9)
        row=[]; shift=[]
        for right,(center,arm) in enumerate(arm_sections(base,y)):
            candidates=[run for run in fabric if run[0]-25<=center<=run[1]+25]
            if not candidates:
                row.extend(arm); shift.extend([0,0]); continue
            sleeve=min(candidates,key=lambda run: (max(run[0]-center,center-run[1],0),abs(np.mean(run)-center)))
            lo,hi=sleeve
            if hi-lo>126:
                if right: lo=arm[0]-4
                else: hi=arm[1]+4
            row.extend([lo,hi])
            shift.extend([min(0,arm[0]-3-lo),max(0,arm[1]+3-hi)])
        rails.append(row); shifts.append(shift)
    shift=cv2.GaussianBlur(np.clip(np.float32(shifts),-30,30),(1,21),4)
    shift*=np.clip(np.minimum(rows-322,751-rows)/22,0,1)[:,None]
    x=np.arange(SIZE[0])
    mx=np.array([np.interp(x,np.r_[0,np.array(rail)+delta,1023],np.r_[0,rail,1023])
                 for rail,delta in zip(rails,shift)])
    board[rows]=sample(board,mx,np.broadcast_to(rows[:,None],mx.shape))


# Side seams of the fixed pose through the torso and hips, independent of garment color.
BODY_Y=[442,480,524,550,570,600,625,650,680,710,750,796,825]
BODY_LEFT=[389,395,400,404,400,387,378,369,360,352,345,342,346]
BODY_RIGHT=[627,621,615,610,614,628,636,645,654,662,669,671,667]


def cover_foundation(key,board,base):
    """Widen only exposed shoulder/waist edges; keep the print and sleeves in position."""
    shoulder=key in {'top5','top8'}
    y0,y1=(277,401) if shoulder else (442,730)
    yy,xx=np.mgrid[y0:y1,:SIZE[0]].astype('float32')
    left=[]; right=[]
    for y in range(y0,y1):
        alpha=board[y,:,3]>95
        if shoulder:
            skin=skin_row(base[y])
            ls=np.flatnonzero(skin[300:429])+300
            rs=np.flatnonzero(skin[602:721])+602
            fabric=np.flatnonzero(alpha)
            active=len(ls)>3 and len(rs)>3 and len(fabric)>0
            if active: sl,sr,tl,tr=fabric[0],fabric[-1],ls[0]-3,rs[-1]+3
        else:
            body=next((pair for pair in spans(alpha) if pair[0]<510<pair[1]),None)
            active=body is not None
            if active:
                sl,sr=body
                tl,tr=np.interp(y,BODY_Y,BODY_LEFT)-2,np.interp(y,BODY_Y,BODY_RIGHT)+2
        if not active:
            left.append((370,0)); right.append((650,0)); continue
        left.append((tl,np.clip(sl-tl,0,30)));right.append((tr,np.clip(sr-tr,-30,0)))
    for rail in (left,right):
        rail=cv2.GaussianBlur(np.float32(rail),(1,9),2.0)
        center,delta=rail.T
        taper=np.clip(np.minimum(yy-y0,y1-1-yy)/15,0,1)
        xx+=np.exp(-((xx-center[:,None])/(55 if shoulder else 23))**4)*delta[:,None]*taper
    board[y0:y1]=sample(board,xx,yy)


# These are the reviewed fixed-pose silhouettes and the photographic accessory
# cutouts. Do not register already registered output on subsequent runs.
GUIDES = {
    "bottom1":"21b20471a4d2e815","bottom2":"2fb221887c2f3a81","bottom6":"03ddd5f27af5429d",
    "bottom7":"30058a9c9579f02c","bottom11":"e058578b0995d75c","bottom12":"596b5abc06e3d944",
    "bottom14":"204cc74bfdace820","bottom15":"97634b86427b5d46",
    "acc0":"26cee70dcab3bb75","acc1":"cd334c59dd24e9aa","acc3":"5d64c0811064a9cd",
    "acc4":"14a98d165b842a74","acc8":"6bfed5fc984c346a","acc9":"185a98ef462378c9",
    "acc13":"044b308b6b7c8907","acc15":"c2bbd5f03143cc44",
}


def guide(key):
    return rgba(ASSETS / "items" / f"{key}-{GUIDES[key]}.png")


def envelopes(mask, rows, offset=0, trim=.015):
    """Interpolate silhouette rails, ignoring isolated edge pixels and the hem tips."""
    ys = np.flatnonzero(mask.any(axis=1))
    if len(ys)<4:
        raise ValueError("Missing garment side")
    left=np.argmax(mask[ys],axis=1)
    right=mask.shape[1]-1-np.argmax(mask[ys,::-1],axis=1)
    keep=right-left>max(2, (right-left).max()*.09)
    ys,left,right=ys[keep],left[keep],right[keep]
    span=ys[-1]-ys[0]
    coords=np.clip(rows,ys[0]+span*trim,ys[-1]-span*trim)
    return (np.interp(coords,ys,left)+offset,np.interp(coords,ys,right)+offset)


def crotch(mask):
    h,w=mask.shape
    gap=~mask[:,int(w*.49):int(w*.51)+1].any(axis=1)
    for y in range(int(h*.14),int(h*.90)):
        if gap[y:y+max(3,h//80)].all(): return y
    return int(h*.38)


def fit_skirt(key,im,hands):
    """Fit the waistband and hips while retaining the photographed hem and pleats."""
    waist,hem=WAIST[key],HEM[key]
    h,w=im.shape[:2]
    # Measure away from the very top/hem, where a bow or a pleat is narrower.
    fractions=np.array([.08,.23,.49,.76,.86])
    alpha=im[:,:,3]>100
    ly,ry=envelopes(alpha,(h-1)*fractions)
    heights=waist+fractions*(hem-waist)
    flare={'bottom7':179,'bottom11':204,'bottom12':177,'bottom15':191}[key]
    half_width=np.maximum((np.interp(heights,BODY_Y,BODY_RIGHT)-np.interp(heights,BODY_Y,BODY_LEFT))/2+5,
                          np.interp(fractions,[0,.49,.86],[100,157,flare]))
    # Extrapolate the local waistband scale down to its actual photographed top.
    half_waist=(np.interp(waist,BODY_Y,BODY_RIGHT)-np.interp(waist,BODY_Y,BODY_LEFT))/2+4
    scale=2*half_width/(ry-ly)
    y,x=np.mgrid[waist:hem+1,:SIZE[0]]
    v=(y-waist)/(hem-waist)
    dip=5*np.clip(1-((x-507)/118)**2,0,1)*np.maximum(0,1-v/.32)
    sy=(y-waist-dip)*(h-1)/(hem-waist)
    factor=np.interp(v,[0,*fractions],[2*half_waist/(ry[0]-ly[0]),*scale])
    center=np.interp(v,fractions,(ly+ry)/2)
    board=np.zeros((SIZE[1],SIZE[0],4),np.uint8)
    board[waist:hem+1]=sample(im,(x-507)/factor+center,sy)
    cover_hands(board,hands)
    return board


def fit_bottom(key, im, hands):
    if key in SKIRTS: return fit_skirt(key,im,hands)
    target=guide(key)[:,:,3]>110
    sy,sx=np.nonzero(target)
    top, end = sy.min(), sy.max()
    h,w=im.shape[:2]
    src=im[:,:,3]>100
    ys=np.arange(WAIST[key]-3,HEM[key]+4)
    gy=np.interp(ys,[WAIST[key],HEM[key]],[top,end])
    target_crotch=top+crotch(target[top:end+1, sx.min():sx.max()+1])
    dest_crotch=WAIST[key]+(target_crotch-top)*(HEM[key]-WAIST[key])/(end-top)
    sy=np.interp(ys,[WAIST[key],dest_crotch,HEM[key]],[0,crotch(src),h-1])
    halves=[(0,w//2,0,510),(w//2,w,510,SIZE[0])]
    board=np.zeros((SIZE[1],SIZE[0],4),np.uint8)
    for l,r,dl,dr in halves:
        sl,sr=envelopes(src[:,l:r],sy,l,.035)
        tl,tr=envelopes(target[:,dl:dr],gy,dl,.023)
        x=np.arange(dl,dr)
        u=(x[None,:]-tl[:,None])/np.maximum(1,tr-tl)[:,None]
        mapped=sample(im[:,l:r],sl[:,None]-l+u*(sr-sl)[:,None],np.broadcast_to(sy[:,None],u.shape))
        mapped[(ys<WAIST[key])|(ys>HEM[key])]=0
        board[ys[0]:ys[-1]+1,dl:dr]=mapped
    cover_hands(board,hands)
    return board


def cover_hands(board,hands):
    board[:,:,3]=np.uint8(np.rint(board[:,:,3]*(1-hands)))


def hand_mask(base):
    y,x=np.mgrid[:SIZE[1],:SIZE[0]]
    r,g,b=base[:,:,:3].astype('int16').transpose(2,0,1)
    where=(y>=778)&(y<=907)&(((x>=274)&(x<=342))|((x>=674)&(x<=738)))
    skin=np.uint8(where&(r-g>23)&(g-b>9))*255
    skin=cv2.morphologyEx(skin,cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))
    contours,_=cv2.findContours(skin,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
    skin.fill(0)
    cv2.drawContours(skin,[c for c in contours if cv2.contourArea(c)>250],-1,255,cv2.FILLED)
    return cv2.GaussianBlur(skin,(3,3),.65).astype('float32')/255


def foot_pair(im):
    mask=im[:,:,3]>95
    # Locate the transparent gap between the legs, including asymmetrical renderings.
    count=mask.sum(axis=0); w=im.shape[1]
    lo,hi=int(w*.3),int(w*.7)
    low=np.flatnonzero(count[lo:hi]<=count[lo:hi].min()+1)+lo
    split=int(np.median(low))
    if count[split] > im.shape[0]*.13:
        raise ValueError("The footwear draft needs distinct left and right feet")
    return [cropped(im[:,:split].copy()),cropped(im[:,split:].copy())]


def fit_socks(key, im, base):
    board=np.zeros((SIZE[1],SIZE[0],4),np.uint8)
    top=SOCK_TOP[key]; end=1516
    for side,tile in enumerate(foot_pair(im)):
        dl,dr=((320,471),(535,681))[side]
        h,w=tile.shape[:2]
        r,g,b=base[1120:1516,dl:dr,:3].astype('int16').transpose(2,0,1)
        skin=(r-g>24)&(g-b>9)
        ys=np.arange(top-3,end+4)
        v=(ys-top)/(end-top)
        sy=v*(h-1)
        sl,sr=envelopes(tile[:,:,3]>90,sy,trim=.035)
        tl,tr=envelopes(skin,np.minimum(ys,1513)-1120,offset=dl,trim=.002)
        tl-=1.5; tr+=1.5
        x=np.arange(dl,dr)
        u=(x[None,:]-tl[:,None])/np.maximum(1,tr-tl)[:,None]
        source_x=sl[:,None]+u*(sr-sl)[:,None]
        source_y=sy[:,None]
        mapped=sample(tile,source_x,np.broadcast_to(source_y,u.shape))
        skin_region=np.zeros(u.shape,bool)
        valid=(ys>=1120)&(ys<1516)
        skin_region[valid]=skin[ys[valid]-1120]
        mouth={"socks7":.10,"socks10":.037,"socks3":.026,"socks15":.024}.get(key,.016)
        front=top+(end-top)*mouth*np.clip(1-(2*u-1)**2,0,1)
        keep=np.where(skin_region,np.clip(ys[:,None]-front+.5,0,1),1)
        mapped[:,:,3]=np.uint8(mapped[:,:,3]*keep)
        missing=skin_region&(mapped[:,:,3]<150)&(ys[:,None]>front+4)
        inside=mapped[:,:,3]>190
        distance,labels=cv2.distanceTransformWithLabels(np.uint8(~inside),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
        nearest=np.zeros((labels.max()+1,4),np.uint8)
        nearest[labels[inside]]=mapped[inside]
        fill=missing&(distance<6)
        mapped[fill]=nearest[labels[fill]]
        board[ys[0]:ys[-1]+1,dl:dr]=mapped
    return board


# The neckline and the two hem side seams bound the part of an inner garment
# which can show through the jacket opening or continue into a skirt.
JACKET_FIT={'top4':(452,566,243,354,663,686),'top9':(445,576,253,323,694,833),
            'top10':(467,556,247,337,680,801),'top15':(447,574,259,351,667,728)}


def underlay_clip(key):
    l,r,y,hl,hr,hem=JACKET_FIT[key]
    free=max(790,hem+48)
    return [[l,y],[r,y],[611,365],[622,531],[hr-6,hem-25],[hr,hem+1],
            [hr+13,free],[1024,free+18],[1024,1536],[0,1536],[0,free+18],
            [hl-13,free],[hl,hem+1],[hl+6,hem-25],[392,531],[405,365]]


def verify_fit(key,im,base):
    """Reject displaced assets before changing the manifest served to players."""
    if im.shape!=(1536,1024,4):
        raise ValueError(f"{key}: incorrect base canvas")
    opaque=im[:,:,3]>128
    if opaque.sum()<1000 or opaque.mean()>.46:
        raise ValueError(f"{key}: unexpected garment area")
    if key in reviewed_tryons.SLEEVED_BAGS:
        # A hit at each anchor alone cannot detect a broken strap in between.
        _,labels,stats,_=cv2.connectedComponentsWithStats(np.uint8(im[:,:,3]>40))
        component=1+np.argmax(stats[1:,cv2.CC_STAT_AREA])
        connected=labels==component
        body_row={'acc3':685,'acc9':515,'acc15':690}[key]
        if not connected[275:299].any() or not connected[body_row].any():
            raise ValueError(f"{key}: no continuous shoulder-to-bag attachment")
        if key in {'acc9','acc15'} and np.nonzero(connected[body_row])[0].max()>698:
            raise ValueError(f"{key}: bag outside the calibrated right arm")
    if key in {'acc0','acc13'}:
        _,_,width,height=cv2.boundingRect(np.uint8(opaque))
        if not (157<=width<=174 and 85<=height<=100):
            raise ValueError(f"{key}: crown no longer matches the fixed head")
    if key=='top6':
        # Thin raglan knit should follow the deltoids even when the cuffs are aligned.
        for y in range(300,351):
            skin=np.flatnonzero(skin_row(base[y,270:755]))+270
            fabric=np.flatnonzero(opaque[y])
            ease=(skin[0]-fabric[0],fabric[-1]-skin[-1])
            if min(ease)<0 or max(ease)>12:
                raise ValueError(f"{key}: shoulder edge displaced at row {y}: {ease}")
    if key in {'top6','top15'} or (key in UPPER and key not in {'top5','top8'}):
        errors=[abs(l-r) for l,r in wrist_centers(im,base)]
        if max(errors)>2:
            raise ValueError(f"{key}: cuff center offset {errors} px on the fixed wrists")
        for y in range(390,743):
            for _,(left,right) in arm_sections(base,y):
                if np.any(im[y,left+1:right,3]<100):
                    raise ValueError(f"{key}: sleeve exposes the forearm or upper arm at row {y}")
    if key in {'top5','top8'}:
        points=[(354,384),(661,384)]
    elif key in WAIST:
        points=[(408,688),(600,688)]
        if key in SKIRTS:
            y=WAIST[key]+30
            l,r=(round(np.interp(y,BODY_Y,rail)) for rail in (BODY_LEFT,BODY_RIGHT))
            if not opaque[y,l:r+1].all():
                raise ValueError(f"{key}: skirt waistband misses a side seam")
        if key in {'bottom2','bottom6','bottom14'}:
            points.extend([(403,HEM[key]-16),(601,HEM[key]-16)])
    elif key in SOCK_TOP or key in WORN_SHOES:
        points=[(385,1493),(621,1493)]
        if key=='shoes13':
            # The heel sits behind both ankles, including when the player wears dark socks.
            for cx in (404,599):
                if im[1404:1413,cx-10:cx+11,3].max()>8:
                    raise ValueError(f"{key}: rear collar crosses the ankle")
    elif key.startswith('acc'):
        points={'acc3':[(378,286),(415,548)],'acc9':[(622,300),(605,508)],'acc15':[(415,291),(604,705)],
                'acc4':[(724,965)]}.get(key,[(510,69)])
    else:
        points=[]
    for x,y in points:
        if not opaque[y-6:y+7,x-6:x+7].any():
            raise ValueError(f"{key}: missed contact near ({x},{y})")


def save_atomically(path, data):
    with NamedTemporaryFile(dir=path.parent,delete=False) as file:
        temp=Path(file.name)
        file.write(data)
    try:
        os.replace(temp,path)
    finally:
        temp.unlink(missing_ok=True)


def write_layer(im,key,output,publish):
    im[im[:,:,3]==0]=0
    out=output/f'{key}.png'
    Image.fromarray(im).save(out,optimize=True)
    if publish:
        data=out.read_bytes()
        name=key+'-'+hashlib.sha256(data).hexdigest()[:16]+'.png'
        if not (ASSETS/'items'/name).exists(): save_atomically(ASSETS/'items'/name,data)
        return '/assets/items/'+name


def run(args):
    if hashlib.sha256((ASSETS/'base-model.png').read_bytes()).hexdigest()!=BASE_HASH:
        raise ValueError("This registration is specific to the calibrated photographic pose")
    base=np.asarray(Image.open(ASSETS/'base-model.png').convert('RGB'))
    hands=hand_mask(base)
    path=ASSETS/'items.json'
    manifest=json.loads(path.read_text('utf-8'))
    if args.publish and args.only and manifest.get('baseSha256')!=BASE_HASH:
        raise ValueError("A new base requires registering the entire wardrobe before publication")
    args.output.mkdir(exist_ok=True,parents=True)
    for key in args.only or manifest['items']:
        rear=None
        ground=None
        if key not in manifest['items']: raise ValueError(f"Unknown garment: {key}")
        if key in reviewed_tryons.OUTLINES or key in reviewed_tryons.SLEEVED_BAGS:
            im,rear=reviewed_tryons.extract(key,base,hands)
            if key=='shoes16': ground=reviewed_tryons.ballet_floor(base,im)
        elif key=='top6':
            im=worn_raglan(base,hands)
        elif key=='top15':
            seed=args.drafts/'top15-mask.png'
            if not seed.is_file(): seed=ASSETS/'items/top15-f753326f31547dc2.png'
            im,deltas=cardigan(args.drafts/'top15-reference.png',rgba(seed))
            print(f"Cardigan reference-to-base hand shifts: {deltas}",flush=True)
        elif key in WORN_SHOES:
            im,ground=extract_shoes(key,base)
        else:
            draft=cropped(rgba(args.drafts/f'{key}-generated.png'))
            if key in UPPER:
                im=fit_upper(key,draft)
                if key in {'top5','top8','dress2','dress4','dress11','dress13'}:
                    cover_foundation(key,im,base)
                if key not in {'top5','top8'}:
                    fit_sleeves(im,base)
                    im=align_cuffs(im,base)
                if key.startswith('dress'): cover_hands(im,hands)
            elif key in WAIST: im=fit_bottom(key,draft,hands)
            elif key in SOCK_TOP: im=fit_socks(key,draft,base)
            else: raise ValueError(f"Missing registration: {key}")
        verify_fit(key,im if rear is None else np.maximum(im,rear),base)
        src=write_layer(im,key,args.output,args.publish)
        back=write_layer(rear,key+'-back',args.output,args.publish) if rear is not None else None
        floor_src=write_layer(ground,key+'-ground',args.output,args.publish) if ground is not None else None
        if args.publish:
            item=manifest['items'][key]
            item['src']=src
            if floor_src: item['groundSrc']=floor_src
            if key in JACKET_FIT: item['underlayClip']=underlay_clip(key)
            if back: item['backSrc']=back
            else: item.pop('backSrc',None)
            item.pop('fingerprint',None)
        print(key,flush=True)
    if args.publish:
        manifest['baseSha256']=BASE_HASH
        save_atomically(path,(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n').encode())


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('drafts',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--only',nargs='+')
    parser.add_argument('--publish',action='store_true')
    args=parser.parse_args()
    if args.publish:
        scratch=ROOT/'output'
        scratch.mkdir(exist_ok=True)
        with closing(sqlite3.connect(scratch/'generate-assets.sqlite3',timeout=0)) as lock:
            lock.execute("BEGIN IMMEDIATE")
            run(args)
    else:
        run(args)
