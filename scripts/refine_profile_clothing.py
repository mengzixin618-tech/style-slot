"""Recover photographic garment edges where the donor studio touched the fabric."""
import cv2
import numpy as np
from PIL import Image

from register_turntable_review import BOARDS


def fit_rear_tee(layer, photo):
    # The white shorts and studio are both close to the shirt colour. Follow
    # the two side seams and the curved stitched hem in the worn reference.
    y, x = np.indices(layer.shape[:2])
    rows = [433,452,475,500,525,550,575,598,620,640,652,667]
    src_left = np.interp(y[:,0], rows, [393,396,397,402,405,408,405,401,394,383,376,371])[:,None]
    src_right = np.interp(y[:,0], rows, [637,633,627,621,616,614,615,619,626,635,642,650])[:,None]
    left = np.interp(y[:,0],rows,[393,396,397,402,405,408,404,397,387,379,373,369])[:,None]
    right = np.interp(y[:,0],rows,[637,633,627,621,616,615,620,631,640,646,653,658])[:,None]
    hem = np.interp(x,[371,389,422,463,501,537,575,613,650],
                      [666,663,662,663,664,661,656,654,655])
    inside = np.minimum(np.minimum(x-left,right-x),hem-y)
    mix = np.clip((y-433)/15,0,1)*np.clip((685-y)/14,0,1)
    # The short sleeves finish above this area; keep the exposed arms.
    alpha = np.clip(inside+.65,0,1)
    sx = src_left + np.clip((x-left)/(right-left),0,1)*(src_right-src_left)
    sx = np.clip(sx,src_left+2,src_right-2)
    sy = np.minimum(y,hem-2)
    fabric = cv2.remap(photo,np.float32(sx),np.float32(sy),cv2.INTER_LINEAR)
    layer[:,:,:3] = np.rint(layer[:,:,:3]*(1-mix[:,:,None])+fabric*mix[:,:,None])
    layer[:,:,3] = np.rint(layer[:,:,3]*(1-mix)+255*alpha*mix)


def fit_rear_jacket(layer, photo):
    # Both sleeves contrast with the studio even at the burgundy/gold
    # joins. Use that outline through the ribbed waistband and cuffs.
    y,x = np.indices(layer.shape[:2])
    bg = np.median(photo[:,220:262],axis=1)
    silhouette = (np.max(np.abs(photo-bg[:,None]),axis=2)>22) & (x>279) & (x<747)
    left = np.where(silhouette,x,1024).min(axis=1).astype(np.float32)
    right = np.where(silhouette,x,-1).max(axis=1).astype(np.float32)
    left = cv2.GaussianBlur(cv2.medianBlur(left[:,None],5),(1,5),.8)
    right = cv2.GaussianBlur(cv2.medianBlur(right[:,None],5),(1,5),.8)
    distance = np.minimum(x-left,right-x)
    mix = np.clip((37-distance)/18,0,1)*np.clip((y-291)/13,0,1)*np.clip((722-y)/9,0,1)
    fabric = cv2.remap(photo,np.float32(np.clip(x,left+1.5,right-1.5)),
                       np.float32(y),cv2.INTER_LINEAR)
    layer[:,:,:3] = np.rint(layer[:,:,:3]*(1-mix[:,:,None])+fabric*mix[:,:,None])
    layer[:,:,3] = np.rint(layer[:,:,3]*(1-mix)+255*np.clip(distance+.6,0,1)*mix)
    # The donor's sleeves separate from the centre panel at the waist.
    # The thin visible studio between them is transparent in the layer.
    rows = [511,528,548,565,585,602,625,650,674,693,709,716]
    sleeve = np.interp(y[:,0],rows,[397,394,391,388,380,378,368,366,363,358,356,354])[:,None]
    waist = np.interp(y[:,0],rows,[397,397,396,393,387,379,373,370,369,366,364,364])[:,None]
    gap = np.clip(np.minimum(x-sleeve,waist-x),0,1)
    layer[:,:,3] = np.rint(layer[:,:,3]*(1-gap*((y>=511)&(y<=716))))
    # Recover subpixel coverage in the narrow opening between the two
    # burgundy panels, before the ivory waistband starts. A studio pixel
    # may be quite pink along this shadow, so brightness alone is ambiguous.
    for row in range(511,656):
        idx = np.flatnonzero((x[row]>=sleeve[row,0]-9)&(x[row]<=waist[row,0]+10))
        dark = np.flatnonzero((photo[row,:,1]<84)&(np.abs(x[row]-waist[row,0])<40))
        if not dark.size:
            continue
        closest = dark[np.argmin(np.abs(idx[:,None]-dark),axis=1)]
        cloth = photo[row,closest].astype(float)
        backdrop = bg[row]
        dim = backdrop-cloth
        coverage = np.clip(np.sum((backdrop-photo[row,idx])*dim,axis=1)/np.sum(dim*dim,axis=1),0,1)
        coverage = np.clip((coverage-.11)/.80,0,1)
        faint = photo[row,idx,1]>85
        layer[row,idx[faint],:3] = cloth[faint]
        layer[row,idx[faint],3] = np.rint(255*coverage[faint])
    opposite = np.interp(y[:,0],[650,675,697,713],[649,654,660,662])[:,None]
    hem = np.interp(x,[362,393,461,531,612,664],[711,713,716,716,714,709])
    band = np.clip((y-659)/12,0,1)*np.clip((hem-y+.5),0,1)
    band *= np.clip(np.minimum(x-waist,opposite-x)+.5,0,1)
    layer[:,:,:3] = np.rint(layer[:,:,:3]*(1-band[:,:,None])+photo*band[:,:,None])
    layer[:,:,3] = np.rint(layer[:,:,3]*(1-band)+255*band)


def fit_rear_shoulders(layer, base, photo, key):
    """Keep the fixed shoulder inside the fabric up to the sleeve cap."""
    xs = np.arange(layer.shape[1])
    for y in range(252,405):
        shoulder = np.flatnonzero(base[y,:,3]>200)
        row = photo[y].astype(np.int16)
        opaque = layer[y,:,3]>182
        if key != 'top5':
            wine = (row[:,0]-row[:,1]>23)&(row[:,2]>row[:,1]*.88)&(row[:,1]<158)
            gold = (row[:,0]>145)&(row[:,1]>80)&(row[:,2]<row[:,1]*.59)
            opaque &= (wine|gold) if key=='top10' else wine
        fabric = np.flatnonzero(opaque)
        if not shoulder.size or not fabric.size:
            continue
        blend = min(1,(y-252)/14,(405-y)/12)
        for side,idx in ((1,0),(-1,-1)):
            original = fabric[idx]
            if abs(original-shoulder[idx]) > 25:
                continue
            boundary = (min(shoulder[idx],original)-1.0 if idx==0 else max(shoulder[idx],original)+1.0)
            d = side*(xs-boundary)
            use = (d>=-21)&(d<22)
            w = np.clip((18-d[use])/9,0,1)*blend
            sample = original+side*np.clip(d[use],6,22)
            for c in range(3):
                colors = np.interp(sample,xs,photo[y,:,c])
                layer[y,use,c] = np.rint(colors*w+layer[y,use,c]*(1-w))
            layer[y,use,3] = np.rint(255*np.clip(d[use]+.65,0,1)*w+layer[y,use,3]*(1-w))


def dyed_profile(layer, photo, base, key, angle):
    """Use the on-model dye boundary as the outer matte, retaining internal piping."""
    if key=='dress13' and angle==180:
        fit_rear_dress(layer,photo,base)
        return
    if key not in ('dress13','top10') or angle not in (90,270):
        return
    rows, cols = np.indices(layer.shape[:2])
    r,g,b = photo.astype(np.int16).transpose(2,0,1)
    wine = (r-g>24) & (g<r*.76) & (b>g*.85) & (r>41)
    textile = wine
    if key=='top10':
        textile = wine | ((r>128) & (g>77) & (g>r*.49) & (b<g*.60))
    near = cv2.dilate(np.uint8(layer[:,:,3]>150),np.ones((25,25),np.uint8))!=0
    mask = np.uint8(textile & near)
    # Isolated donor hair highlights can have the same hue as burgundy.
    count, ids, stats, _ = cv2.connectedComponentsWithStats(mask)
    if count<2:
        raise ValueError(f'Missing dyed fabric in {key} at {angle} degrees')
    mask = np.isin(ids,np.flatnonzero(stats[1:,cv2.CC_STAT_AREA]>600)+1)
    first = np.where(mask,cols,1024).min(axis=1).astype(float)
    last = np.where(mask,cols,-1).max(axis=1).astype(float)
    left = cv2.medianBlur(first.astype(np.float32)[:,None],5)[:,0]
    right = cv2.medianBlur(last.astype(np.float32)[:,None],5)[:,0]
    if key=='top10':
        # Metal snaps and ivory stripes interrupt the dye along the
        # silhouette. They are inside the photographic outline.
        bg = np.median(photo[:,200:275],axis=1)
        body = np.max(np.abs(photo-bg[:,None,:]),axis=2)>20
        band = (cols>=left[:,None]-13) & (cols<=right[:,None]+13)
        # Stop at the actual garment behind the donor's long hair.
        if angle==90:
            band &= (rows>488) | (cols<right[:,None]+1.5)
        else:
            band &= (rows>488) | (cols>left[:,None]-1.5)
        body &= band
        left = np.where(body,cols,1024).min(axis=1).astype(np.float32)
        right = np.where(body,cols,-1).max(axis=1).astype(np.float32)
        left=cv2.GaussianBlur(cv2.medianBlur(left[:,None],5),(1,9),1.7)[:,0]
        right=cv2.GaussianBlur(cv2.medianBlur(right[:,None],5),(1,9),1.7)[:,0]
    # Fit the front panel to the actual tank at bust and waist. This also
    # prevents the tank itself appearing along the edge of the dark garment.
    body = base[:,:,3]>170
    body_left = np.where(body,cols,1024).min(axis=1)
    body_right = np.where(body,cols,-1).max(axis=1)
    stretch = np.clip((rows[:,0]-296)/43,0,1)*np.clip((625-rows[:,0])/46,0,1)
    new_left = left - (np.clip(left-body_left+1,0,35)*stretch if angle==90 else 0)
    new_right = right + (np.clip(body_right-right+1,0,35)*stretch if angle==270 else 0)
    # Sample inward at the subpixel rim. Exterior studio colors are never
    # used as the foreground RGB of an antialiased garment pixel.
    mx = cols + (left-new_left)[:,None]*np.clip((new_left[:,None]+77-cols)/76,0,1)
    mx -= (new_right-right)[:,None]*np.clip((cols-new_right[:,None]+77)/76,0,1)
    mx = np.clip(mx,left[:,None]+1.1,right[:,None]-1.1)
    rgb = photo
    if key=='dress13':
        # The donor's fingers differ from the fixed hand at the side.
        # Reconstruct the knit hidden behind those fingers before cutting
        # the hand opening against the fixed model below.
        donor = (rows>755) & (rows<918) & (cols>448) & (cols<594)
        donor &= (r-g>22) & (g-b>11) & (b<g*.91) & (g>66)
        hole = cv2.dilate(np.uint8(donor),np.ones((7,7),np.uint8))
        rgb = cv2.inpaint(photo,hole,6,cv2.INPAINT_TELEA)
    color = cv2.remap(rgb,np.float32(mx),np.float32(rows),cv2.INTER_LINEAR)
    a = np.clip(np.minimum(cols-new_left[:,None],new_right[:,None]-cols)+.55,0,1)
    # The striped waistband is already registered. Its ivory bands go
    # past the coloured silhouette used to recover the jacket side.
    start, end = (290,951) if key=='dress13' else (292,660)
    active = (rows>=start) & (rows<end) & (right-left>50)[:,None]
    distance = np.minimum(cols-new_left[:,None],new_right[:,None]-cols)
    weight = np.clip((67-distance)/27,0,1)
    if key=='dress13':
        weight[rows>744] = 1
        skirt = Image.open(BOARDS/f'skirt-{angle:03}.webp').convert('RGBA')
        reference = Image.alpha_composite(Image.fromarray(base),skirt)
        red,green,blue = np.asarray(reference).astype(np.int16)[:,:,:3].transpose(2,0,1)
        hand = (red-green>23) & (green-blue>13) & (green>62)
        if angle==90:
            wrist = np.interp(cols,[466,482,534,551],[770,774,787,789])
            hand &= (cols>450)&(cols<553)
        else:
            wrist = np.interp(cols,[493,510,557,575],[790,787,773,771])
            hand &= (cols>494)&(cols<585)
        hand &= (rows>=wrist) & (rows<904)
        opacity = cv2.GaussianBlur(np.uint8(hand)*255,(3,3),.55)
        a *= 1-opacity/255.
    weight *= np.clip((rows-start)/14,0,1)*np.clip((end-rows)/12,0,1)
    weight = np.where(active,weight,0)
    layer[:,:,:3] = np.uint8(np.rint(layer[:,:,:3]*(1-weight[:,:,None])+color*weight[:,:,None]))
    layer[:,:,3] = np.uint8(np.rint(layer[:,:,3]*(1-weight)+255*a*weight))


def fit_rear_dress(layer,photo,base):
    # Registered bounds of the two sleeves and central panel of the
    # on-model reference. Keep the open spaces between sleeves and waist.
    rows = [310,385,426,448,480,515,545,570,595,620,645,675,695,715,735,758,770,800,850,905,949]
    src_l = [350,336,335,335,336,332,326,322,319,316,315,313,311,309,307,307]
    src_li = [415,398,398,399,397,394,393,389,382,375,368,361,356,351,350,347]
    src_tl = [415,398,402,407,413,419,420,412,402,391,382,373,369,364,360,356,353,347,339,331,322]
    src_tr = [622,634,631,626,619,612,612,620,632,643,653,661,666,671,675,679,682,687,695,702,708]
    src_ri = [622,634,634,633,635,639,641,645,652,659,666,675,680,684,685,687]
    src_r = [680,695,697,697,698,701,708,713,716,716,716,716,716,716,716,716]
    dst_li = [417,402,398,395,392,388,388,384,377,371,363,354,348,342,338,339]
    dst_tl = [417,402,398,395,402,409,413,409,398,388,379,368,364,360,356,353,351,346,339,331,322]
    dst_tr = [613,625,631,631,622,616,614,622,633,644,654,662,667,672,676,680,683,688,695,702,708]
    dst_ri = [613,625,631,631,633,637,637,641,648,654,662,671,676,682,685,684]
    # The studio is uniform. The fixed skin/shorts are used only to
    # locate the body; all opaque output pixels come from real fabric.
    target=np.zeros_like(layer)
    xs=np.arange(layer.shape[1])
    def project(y,sy,l,r,sl,sr):
        if r<=l or sr<=sl:
            return
        pos=np.arange(int(l),int(r)+2)
        coverage=np.clip(np.minimum(pos-l,r-pos)+.7,0,1)
        uv=np.clip(sl+(pos-l)*(sr-sl)/(r-l),sl+1,sr-1)
        for c in range(3):
            target[y,pos,c]=np.rint(np.interp(uv,xs,photo[sy,:,c]))
        target[y,pos,3]=np.maximum(target[y,pos,3],np.uint8(coverage*255))
    for y in range(rows[0],rows[-1]+1):
        span=lambda trace: np.interp(y,rows[:len(trace)],trace)
        project(y,y,span(dst_tl),span(dst_tr),span(src_tl),span(src_tr))
        if y>770:
            continue
        body=np.flatnonzero(base[y,:,3]>180)
        if not body.size:
            continue
        sy=min(y,758)
        project(y,sy,body[0]-2,span(dst_li),span(src_l),span(src_li))
        project(y,sy,span(dst_ri),body[-1]+2,span(src_ri),span(src_r))
    yy,xx=np.indices(layer.shape[:2])
    # Put the registered hands in front of the long skirt. The dark skirt
    # reference distinguishes fingers from legs at the same skin tone.
    ref=Image.alpha_composite(Image.fromarray(base),Image.open(BOARDS/'skirt-180.webp').convert('RGBA'))
    r,g,b=np.array(ref)[:,:,:3].astype(np.int16).transpose(2,0,1)
    hand=(r-g>23)&(g-b>13)&(yy>765)&(yy<896)&((xx<356)|(xx>669))
    target[:,:,3]=np.uint8(target[:,:,3]*(1-cv2.GaussianBlur(np.uint8(hand)*255,(3,3),.55)/255))
    mix=np.clip((yy-rows[0])/14,0,1)*np.clip((rows[-1]-yy)/14,0,1)
    # The existing fixed hair overlaps the central collar; retain the
    # fabric reconstructed beneath it above the ends of the locks.
    center=np.clip((np.abs(xx-513)-74)/27,0,1)
    mix*=np.maximum(center,np.clip((yy-423)/25,0,1))
    layer[:]=np.uint8(np.rint(layer*(1-mix[:,:,None])+target*mix[:,:,None]))


def cardigan_profile(angle, original, seam=None):
    """Separate the whole hem and cuffs from the original registered worn image."""
    rows,cols = np.indices(original.shape[:2])
    if angle==90:
        # The rear hem of the ribbed cardigan caught the pale studio sweep.
        edge = np.interp(rows,[647,659,670,680,690,700,710,717,723,727],
                         [626,625,625,627,631,634,638,639,637,633])
        band = (rows>647)&(rows<728)&(cols>edge-2)
        original[band,3] = np.uint8(original[band,3]*np.clip(edge[band]+.5-cols[band],0,1))
        original[(rows>744)&(cols<492)] = 0
        return original
    if angle==180:
        polygons=[
            [(288,674),(367,674),(360,706),(355,719),(347,733),(342,745),(343,759),
             (345,770),(334,772),(302,772),(296,770),(297,748),(293,731),(287,712)],
            [(367,674),(656,674),(664,721),(660,724),(602,726),(488,727),(409,727),(362,724)],
            [(657,674),(739,674),(736,716),(732,735),(731,753),(732,769),(724,772),
             (702,773),(688,771),(688,756),(686,744),(680,733),(670,720)]]
    else:
        polygons=[
            [(409,675),(618,675),(619,696),(618,717),(616,721),(561,722),(550,721),
             (547,731),(549,747),(556,766),(548,770),(503,782),(498,782),(496,760),
             (490,745),(480,738),(475,730),(474,725),(410,721),(406,719)]]
    guide=np.zeros(rows.shape,np.uint8)
    cv2.fillPoly(guide,[np.int32(vertices) for vertices in polygons],255)
    # The fabric is warm beige, the studio and black skirt are neutral.
    rgb=np.asarray(seam).astype(np.int16)
    r,g,b=rgb[:,:,:3].transpose(2,0,1)
    knit=(r-g>11) & (r-b>20) & (r>83) & (rgb[:,:,3]>0)
    near_contour=cv2.dilate(guide,np.ones((15,15),np.uint8))>0
    matte=np.uint8(knit & near_contour)
    matte=cv2.morphologyEx(matte,cv2.MORPH_CLOSE,np.ones((5,5),np.uint8))
    contours,_=cv2.findContours(matte,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
    matte[:]=0
    cv2.drawContours(matte,[c for c in contours if cv2.contourArea(c)>190],-1,255,cv2.FILLED)
    # Skin shares the hue of the knit. Enforce the photographed cuff
    # boundary where the two materials meet.
    if angle==180:
        cuff=np.interp(cols,[287,300,326,344,686,705,721,735],[768,770,771,769,770,772,771,769])
    else:
        cuff=np.interp(cols,[492,500,520,543,557],[779,781,777,771,766])
    matte=np.minimum(matte,np.uint8(np.clip(cuff+.5-rows,0,1)*255))
    matte=cv2.GaussianBlur(matte,(3,3),.52)
    mix=np.clip((rows-683)/9,0,1)
    original[:,:,:3] = np.uint8(np.rint(original[:,:,:3]*(1-mix[:,:,None])+rgb[:,:,:3]*mix[:,:,None]))
    original[:,:,3] = np.uint8(np.rint(original[:,:,3]*(1-mix)+matte*mix))
    return original
