"""Extract shoes from reviewed on-model photographs in the fixed ankle crop."""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image


SOURCES = Path(__file__).resolve().parents[1] / 'assets/fit-sources/footwear'
CROP = (256, 1232, 768, 1536)
# Approximate top of the upper and lowest exposed instep, in the 512 × 304 crop.
OPENINGS = {'shoes0': (180, 224), 'shoes1': (148, 205), 'shoes3': (145, 237),
            'shoes6': (168, 230), 'shoes7': (162, 216), 'shoes9': (162, 231),
            'shoes13': (165, 206), 'shoes15': (170, 242)}

# The exposed skin borders warm suede or cork on these three shoes. These
# guides bound the color segmentation so it cannot eat into a similarly colored bow or sole.
SKIN_WINDOWS={
    'shoes7':[(109,140),(187,140),(174,166),(172,182),(165,206),(157,201),
              (148,197),(136,196),(127,198),(118,203),(123,177)],
    'shoes6':[(108,140),(189,140),(175,172),(177,192),(183,207),(181,214),
              (167,225),(154,219),(115,211),(109,203),(119,188),(124,169)],
    'shoes13':[(108,140),(188,140),(175,169),(170,192),(168,195),(151,191),
               (137,189),(121,187),(124,170)],
}


def two_feet(mask):
    n,labels,stats,_=cv2.connectedComponentsWithStats(np.uint8(mask))
    ids=[i for i in range(1,n) if stats[i,cv2.CC_STAT_AREA]>2500]
    if len(ids)!=2: raise ValueError('The on-foot photo must contain two separate feet')
    return np.uint8(np.isin(labels,ids))


def align_openings(rgb,alpha,subject,reference,top,instep):
    """Bring exposed instep edges onto the fixed ankle without rescaling the toe or sole."""
    h,w=alpha.shape
    r,g,b=reference.astype(np.int16).transpose(2,0,1)
    bare=(r-g>23)&(g-b>9)
    mx=np.broadcast_to(np.arange(w,dtype=np.float32),(h,w)).copy()
    for lo,hi in ((120,415),(565,870)):
        rows=np.arange(2*(top-4),2*(instep+1))
        rails=[]; shifts=[]
        for y in rows:
            ankle=np.flatnonzero(bare[y,lo:hi])+lo
            open_skin=np.flatnonzero((subject[y,lo:hi]!=0)&(alpha[y,lo:hi]<10))+lo
            if not ankle.size or not open_skin.size:
                rails.append([lo+80,hi-80]); shifts.append([0,0]); continue
            left,right=ankle[0],ankle[-1]
            rails.append([left,right])
            shifts.append([max(0,left-open_skin[0]),min(0,right-open_skin[-1])])
        shifts=cv2.GaussianBlur(np.clip(np.float32(shifts),-16,16),(1,9),1.8)
        shifts*=np.clip(np.minimum(rows-rows[0],rows[-1]-rows)/10,0,1)[:,None]
        x=mx[0,lo:hi].copy()
        for y,(l,r),(dl,dr) in zip(rows,rails,shifts):
            mx[y,lo:hi]-=dl*np.exp(-((x-l)/38)**4)+dr*np.exp(-((x-r)/38)**4)
    my=np.broadcast_to(np.arange(h,dtype=np.float32)[:,None],(h,w)).copy()
    return (cv2.remap(rgb,mx,my,cv2.INTER_LINEAR),cv2.remap(alpha,mx,my,cv2.INTER_LINEAR),
            cv2.remap(subject,mx,my,cv2.INTER_NEAREST))


def extract_shoes(key, base, source_dir=SOURCES):
    with Image.open(source_dir / f'{key}-worn.webp') as photo:
        if photo.size != (1024, 608): raise ValueError(f'{key}: unexpected ankle crop')
        rgb=np.array(photo.convert('RGB'))
    x0,y0,x1,y1=CROP
    h,w=rgb.shape[:2]
    yy,xx=np.mgrid[:h,:w]/2
    top,instep=OPENINGS[key]
    # The edit retains the fixed camera. Segment at 2× resolution in the shared
    # coordinate system so the original foreshortening and asymmetry survive.
    r,g,b=rgb.astype(np.int16).transpose(2,0,1)
    floor=(r>143)&(abs(r-g)<20)&(abs(g-b)<14)
    skin=(r>145)&(r-g>31)&(g-b>10)&(g-b<(r-g)*1.08)&(yy<instep)
    mask=np.full((h,w),cv2.GC_BGD,np.uint8)
    for cx in (148,345):
        toe=cx+(-19 if cx<250 else 20)
        center=np.interp(yy,[155,210,271],[cx,cx,toe])
        half=np.interp(yy,[155,186,214,260,295],[34,41,54,59,54])
        field=(abs(xx-center)<half)&(yy>=135)&(yy<298)
        mask[field]=cv2.GC_PR_BGD
        mask[field&~floor]=cv2.GC_PR_FGD
        # Interior toe leather, away from the sole seam and from any open straps.
        mask[(abs(xx-toe)<16)&(yy>249)&(yy<267)]=cv2.GC_FGD
        mask[(abs(xx-cx)<13)&(yy>139)&(yy<156)]=cv2.GC_FGD
    cv2.setRNGSeed(33)
    bgr=cv2.cvtColor(rgb,cv2.COLOR_RGB2BGR)
    cv2.grabCut(bgr,mask,None,None,None,4,cv2.GC_INIT_WITH_MASK)
    subject=two_feet(mask&1)
    contours,_=cv2.findContours(subject,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
    cv2.drawContours(subject,contours,-1,1,cv2.FILLED)
    possible=yy<instep
    if key in SKIN_WINDOWS:
        outline=np.array(SKIN_WINDOWS[key])*2
        mirror=outline.copy(); mirror[:,0]=984-mirror[:,0]
        window=np.zeros_like(subject)
        cv2.fillPoly(window,[outline,mirror],1)
        possible=cv2.dilate(window,np.ones((9,9),np.uint8))>0
    material=np.where(subject,cv2.GC_PR_FGD,cv2.GC_BGD).astype(np.uint8)
    material[(subject!=0)&~possible]=cv2.GC_FGD
    material[(possible&skin)|(yy<top-4)]=cv2.GC_BGD
    cv2.grabCut(bgr,material,None,None,None,3,cv2.GC_INIT_WITH_MASK)
    alpha=two_feet(material&1)*255
    if key in {'shoes6','shoes15'}:
        # Skin visible through yarn/weave should pick up the selected sock.
        for cx in (131,362):
            vamp=((xx-cx)/35)**2+((yy-248)/23)**2<1
            warmth=r-g if key=='shoes15' else (r-g)-(g-b)*.32
            transmission=np.clip((warmth-(5 if key=='shoes15' else 23))/24,0,1)
            alpha[vamp]=np.rint(alpha[vamp]*(1-transmission[vamp]))

    ref=np.asarray(Image.fromarray(base[y0:y1,x0:x1,:3]).resize((w,h),Image.Resampling.BILINEAR))
    rgb,alpha,subject=align_openings(rgb,alpha,subject,ref,top,instep)
    # Keep the true contact shadow and cover the bare toes where a fitted shoe
    # changes their silhouette. This plane sits above socks but below the shoe.
    distance=cv2.distanceTransform(1-subject,cv2.DIST_L2,5)/2
    ground=np.clip((31-distance)/15,0,1)*np.clip((yy-top-7)/14,0,1)*(1-subject)
    ground[yy<160]=0
    # Sample untouched floor to match the tone of the unedited studio backdrop.
    empty=(xx>215)&(xx<277)&(yy>180)
    bias=np.median(rgb[empty].astype(float)-ref[empty],axis=0)
    floor_rgb=np.uint8(np.clip(rgb-bias,0,255))

    def on_canvas(color,matte):
        board=np.zeros((*base.shape[:2],4),np.uint8)
        tile=Image.fromarray(np.dstack([color,matte])).resize((x1-x0,y1-y0),Image.Resampling.LANCZOS)
        board[y0:y1,x0:x1]=np.asarray(tile)
        return board
    return on_canvas(rgb,alpha),on_canvas(floor_rgb,np.uint8(ground*255))
