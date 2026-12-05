"""Extract the reviewed on-model photos. Guide coordinates use a 300px-wide portrait."""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image


SOURCES = Path(__file__).resolve().parents[1] / 'assets/fit-sources'
# Each separate visible island has its own outline (including exposed sections
# of a handle). GrabCut refines the traced edges against the actual photograph.
OUTLINES = {
    'acc0': [[(83,85),(85,58),(92,37),(104,18),(127,8),(145,5),(162,6),(185,15),(201,32),(211,62),(211,91),(205,100),(181,87),(157,81),(141,81),(119,88),(99,100),(92,99),(88,87)]],
    'acc1': [[(77,91),(76,77),(84,54),(100,30),(124,17),(141,13),(162,16),(182,21),(201,32),(213,51),(215,71),(205,88),(191,75),(174,67),(151,63),(126,67),(107,78),(96,97),(87,100)]],
    'acc13': [[(96,53),(95,31),(99,19),(115,10),(143,4),(159,5),(182,11),(201,23),(205,39),(201,56),(199,72),(178,67),(151,62),(127,66),(101,73)]],
    'acc8': [[(100,41),(108,35),(127,26),(131,12),(137,5),(156,4),(168,10),(171,27),(193,36),(201,40),(200,58),(195,64),(180,71),(172,59),(168,43),(162,30),(150,27),(137,30),(129,43),(126,59),(119,70),(103,62)],
             [(132,52),(137,63),(149,70),(161,62),(168,51),(165,62),(153,72),(161,76),(166,84),(163,87),(155,82),(152,77),(156,130),(153,131),(151,77),(147,77),(145,133),(142,133),(145,76),(139,84),(132,86),(132,81),(139,75),(146,72),(137,66)]],
    'acc16': [[(126,42),(127,26),(133,14),(143,7),(154,7),(165,14),(170,27),(172,43),(160,36),(150,33),(139,35),(129,43)]],
    'acc4': [[(183,330),(193,307),(200,298),(207,292),(214,291),(210,297),(204,299),(202,305),(211,324),(213,339),(218,337),(219,320),(226,306),(221,299),(215,296),(217,292),(226,296),(232,304),(243,321),(250,344),(248,360),(241,369),(195,371),(185,365),(181,348)]],
    'top16': [[(121,77),(126,76),(127,92),(135,98),(150,101),(168,98),(174,92),(174,76),(181,77),(182,91),(187,114),(185,141),(183,157),(188,170),(171,173),(143,173),(115,171),(120,157),(118,140),(115,118)]],
    'shoes16': [[(128,396),(132,403),(131,414),(126,419),(120,426),(108,430),(100,427),(100,421),(104,415),(117,410),(124,405)],
                [(169,395),(172,402),(181,409),(192,413),(198,420),(200,426),(195,430),(182,429),(174,424),(169,418),(166,412)]],
}

# Source row -> base row, uniform horizontal scale and horizontal translation,
# around the specified source/target anchor. Multiple rows align a shoulder,
# elbow and bag body independently while retaining the photographed perspective.
REGISTRATION = {
    'acc0': (147,150,.372,[(5,0),(100,29)]),
    'acc1': (149,149,.383,[(13,1),(100,33)]),
    'acc13': (150,150,.431,[(4,0),(72,29)]),
    'acc8': (150,149,.86,[(4,1),(38,32),(72,65),(133,125)]),
    'acc16': (149,150,1.04,[(7,0),(43,32)]),
    'acc4': (219,207,.94,[(291,241),(370,315)]),
    'top16': (149,149,1.09,[(76,79),(101,100),(118,121),(157,155),(173,175)]),
    'shoes16': (150,147,1.08,[(396,408),(412,425),(430,445)]),
}


# Guides in the 500px-wide long-sleeve try-on crop. Keep rings and the short
# return strand within the matte; the space between the straps stays empty.
SLEEVED_BAGS = {
    'acc3': [(178,65),(190,62),(198,65),(200,78),(193,124),(190,161),
             (193,165),(187,225),(181,272),(177,316),(146,319),(141,312),
             (145,270),(152,219),(163,167),(168,161),(172,114),(179,76)],
    'acc9': [(335,98),(350,96),(344,102),(337,120),(324,176),(315,221),
             (317,229),(315,237),(336,237),(337,230),(336,224),(337,199),
             (344,215),(348,224),(348,235),(352,244),(357,273),(355,303),
             (348,317),(333,323),(315,321),(300,315),(295,300),(296,267),
             (301,242),(302,233),(300,227),(305,220),(311,178),(322,125)],
    'acc15': [(169,88),(180,85),(211,158),(215,162),(217,175),(213,181),
              (260,298),(262,307),(259,314),(268,326),(279,321),(311,321),
              (333,317),(317,275),(318,260),(337,302),(343,318),(350,336),
              (358,373),(358,401),(344,406),(285,412),(269,410),(261,401),
              (258,361),(258,337),(254,325),(251,315),(247,309),(247,300),
              (204,181),(199,177),(197,167),(199,160)]
}


def sleeved_bag(key, base):
    photo=np.asarray(Image.open(SOURCES/'accessories'/f'{key}-sleeved.webp').convert('RGB'))
    scale=photo.shape[1]/500
    outline=np.int32(np.rint(np.array(SLEEVED_BAGS[key])*scale))
    guide=np.zeros(photo.shape[:2],np.uint8)
    cv2.fillPoly(guide,[outline],1)
    kernel=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(13,13))
    mask=np.full(guide.shape,cv2.GC_BGD,np.uint8)
    mask[cv2.dilate(guide,kernel)!=0]=cv2.GC_PR_BGD
    mask[guide!=0]=cv2.GC_PR_FGD
    mask[cv2.erode(guide,kernel)!=0]=cv2.GC_FGD
    r,g,b=photo.astype(np.int16).transpose(2,0,1)
    mask[(r-g>26)&(r-b>22)&(g<.67*r)]=cv2.GC_BGD  # original burgundy sleeve
    cv2.setRNGSeed(42)
    cv2.grabCut(photo,mask,None,None,None,5,cv2.GC_INIT_WITH_MASK)
    alpha=(mask&1)*255
    # Remove isolated background specks while retaining the hardware and strap.
    n,labels,stats,_=cv2.connectedComponentsWithStats(mask&1)
    for i in range(1,n):
        if stats[i,cv2.CC_STAT_AREA]<10*scale**2: alpha[labels==i]=0
    if key=='acc3':
        # The tote gusset is opaque. Its heathered fabric can otherwise be
        # classified as holes and show the selected sweater through the bag.
        for row in alpha[round(164*scale):round(318*scale)]:
            edges=np.flatnonzero(row)
            if edges.size:
                row[edges[0]:edges[-1]+1]=255
    y,x=np.indices(base.shape[:2],dtype=np.float32)
    # The edit reference was cropped from the board at (145,140)..(895,1060).
    u=(x-145)*500/750
    v=(y-140)*609/920
    if key=='acc3':
        src_y=np.interp(v,[48,97,217,342,427,475],[38,67,163,250,317,351])
        inner_arm=np.interp(v,[90,217,342,427],[157,163,148,136])
        source_arm=np.interp(src_y,[67,163,250,317],[188,164,148,142])
        mx=np.float32(((u-inner_arm)/1.38+source_arm)*scale)
        my=np.float32(src_y*scale)
    elif key=='acc9':
        # The generated model held her elbow wider than the fixed figure.
        # Bring the side of the purse into the crease of the fixed sleeve.
        dx=np.interp(v,[88,170,235,301],[17,24,31,24])
        # Seat the far strand in the sleeve crease, while keeping its buckle
        # fixed to the flap. A whole-bag translation separates that junction.
        dx-=np.clip((u-295)/15,0,1)*np.interp(v,[166,183,203,218],[0,14,6,0])
    else:
        dx=np.interp(v,[84,170,302,405],[-3,-2,0,1])
        dx-=np.clip((u-291)/14,0,1)*np.interp(v,[246,259,294,317],[0,9,4,0])
    if key!='acc3':
        mx=np.float32((u+dx)*scale)
        my=np.float32(v*(1.07 if key=='acc9' else 1.014)*scale)
    rgba=np.dstack((photo,cv2.GaussianBlur(alpha,(3,3),.55)))
    front=cv2.remap(rgba,mx,my,cv2.INTER_LINEAR)
    # Split at the inner contour of the relaxed right arm. The return strap
    # and bag edge beyond this line recede under the actual equipped sleeve.
    seam=np.interp(v,[175,211,235,261,283,308,334,361,397,419],
                   [321,320,321,324,328,334,340,347,355,353])
    # Give the sleeve-side seam allowance to the rear plane. A wider sleeve
    # then covers more of the bag; in the arm/torso gap it remains visible.
    behind=(v>(171 if key=='acc9' else 195))&(u>=seam-np.interp(v,[195,224],[0,4]))
    if key=='acc3':
        behind=(v>208)&(u<inner_arm+np.interp(v,[208,230],[0,6]))
    rear=front.copy()
    rear[~behind]=0
    front[behind]=0
    r,g,b=base.astype(np.int16).transpose(2,0,1)
    rear[(r-g>23)&(g-b>9)]=0
    return front,rear


def extract(key, base, hands):
    if key in SLEEVED_BAGS:
        return sleeved_bag(key,base)
    category = 'tops' if key.startswith('top') else 'footwear' if key.startswith('shoes') else 'accessories'
    photo = np.array(Image.open(SOURCES/category/(key+'-worn.webp')).convert('RGB'))
    scale = photo.shape[1]/300
    guide = np.zeros(photo.shape[:2], np.uint8)
    for outline in OUTLINES[key]:
        cv2.fillPoly(guide, [np.int32(np.rint(np.array(outline)*scale))], 1)
    radius = round(4*scale)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2*radius+1,)*2)
    mask = np.where(cv2.dilate(guide,kernel), cv2.GC_PR_BGD, cv2.GC_BGD).astype(np.uint8)
    mask[guide!=0] = cv2.GC_PR_FGD
    mask[cv2.erode(guide,kernel)!=0] = cv2.GC_FGD
    cv2.setRNGSeed(32)
    cv2.grabCut(photo,mask,None,None,None,5,cv2.GC_INIT_WITH_MASK)
    alpha = (mask&1)*255
    if key == 'top16':
        r,g,b=photo.astype(np.int16).transpose(2,0,1)
        alpha[(b-r<12)|(g-r<4)] = 0
    if key == 'acc4':
        # The source fingers hide the top of the gold handle. Continue the
        # photographed arc underneath the destination fingers before masking.
        for x in range(round(214*scale),round(226*scale)):
            u=x/scale
            ref=212+(x%max(1,round(2*scale)))/scale
            center=lambda t: 313.5-np.sqrt(19**2-(t-216)**2)
            rows=np.arange(round((center(u)-1.8)*scale),round((center(u)+1.8)*scale))
            original=np.int32(rows+(center(ref)-center(u))*scale)
            photo[rows,x]=photo[original,round(ref*scale)]
            alpha[rows,x]=255
    if key == 'acc8':
        # Navy chin ties run across skin, hair and the white tank.
        region = np.zeros_like(guide)
        cv2.fillPoly(region,[np.int32(np.array(OUTLINES[key][1])*scale)],1)
        region = cv2.dilate(region,kernel)
        r,g,b = photo.astype(np.int16).transpose(2,0,1)
        alpha[region!=0] = 255*((b>r)&(r<78))[region!=0]
    sx,tx,factor,rows = REGISTRATION[key]
    yy,xx = np.indices(base.shape[:2],dtype=np.float32)*300/base.shape[1]
    src,dst = np.array(rows).T
    if key in ('acc0','acc1','acc8','acc13','acc16'):
        dst=dst.copy()
        dst[0]=3
    my = np.interp(yy,dst,src)
    my=np.where(yy<dst[0],src[0]+(yy-dst[0])*(src[1]-src[0])/(dst[1]-dst[0]),my)
    mx = (xx-tx)/factor+sx
    if key=='shoes16':
        # The base's toes turn out less than the generative reference.
        mx += np.where(xx<150,-1,1)*np.interp(yy,[409,425,442],[0,2,6])
    matte = cv2.GaussianBlur(alpha,(3,3),.65)
    layer = cv2.remap(np.dstack((photo,matte)),(mx*scale).astype('f'),(my*scale).astype('f'),cv2.INTER_LINEAR)
    layer[(yy<dst[0]-1)|(yy>dst[-1]+1)] = 0
    rear = None
    if key == 'acc4':
        layer[:,:,3] = np.uint8(layer[:,:,3]*(1-hands))
    if key == 'top16':
        # Align minor neckline/armhole differences to the white foundation.
        r,g,b=base.astype(np.int16).transpose(2,0,1)
        fabric=(xx>111)&(xx<186)&(yy>78)&(yy<159)&(b>r)&(g>145)
        missing=fabric&(layer[:,:,3]<128)
        dist,labels=cv2.distanceTransformWithLabels(np.uint8(layer[:,:,3]<128),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
        missing &= dist<18
        palette=layer[layer[:,:,3]>=128]
        layer[missing]=palette[labels[missing]-1]
    return layer,rear


def ballet_floor(base,layer):
    """Clean plate under the forefeet, shared by the bare and socked preview."""
    ground=np.zeros((*base.shape[:2],4),np.uint8)
    for lo,hi in [(332,445),(552,676)]:
        x=np.linspace(0,1,hi-lo)[None,:,None]
        ground[1460:1525,lo:hi,:3]=(1-x)*base[1460:1525,lo-3:lo-2]+x*base[1460:1525,hi+2:hi+3]
        ground[1460:1525,lo:hi,3]=255
    ground[:,:,3]=cv2.GaussianBlur(ground[:,:,3],(13,13),2)*np.uint8(ground[:,:,3]>0)
    coverage=np.zeros(base.shape[:2],np.uint8)
    contours,_=cv2.findContours(np.uint8(layer[:,:,3]>100),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
    for contour in contours:
        cv2.fillConvexPoly(coverage,cv2.convexHull(contour),1)
    ground[coverage!=0,3]=0
    return ground
