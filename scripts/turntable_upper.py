"""Project each photographed arm along its own shoulder-to-fingertip contour."""
import cv2
import numpy as np
import hashlib
from PIL import Image


def arm_track(pixels):
    alpha = pixels[:,:,3] > 105
    rows = np.flatnonzero(alpha.any(axis=1))
    if len(rows) < 8 or np.count_nonzero(alpha) < 85:
        return None
    edges=[]
    for row in rows:
        xs=np.flatnonzero(alpha[row])
        edges.append([np.percentile(xs,3),np.percentile(xs,97)+1])
    return np.asarray(edges,dtype=np.float32),rows


def make_arm(w, reference, angle, side, raw):
    rgb,lab=w.registered(reference,angle)
    # Anatomical near and far arms exchange screen sides behind the profile.
    label = (15,14)[side] if angle in (3,4,5) else (14,15)[side]
    mask=(lab==label)&(w.Y>w.H*.17)&(w.Y<w.H*.635)
    if not raw:
        face=(lab==11)&(w.Y<w.H*.17)
        color=np.median(rgb[face],axis=0) if face.any() else np.asarray(w.SKIN[(reference-1)%4])
        rgb=np.uint8(np.clip(rgb.astype(float)-color+w.SKIN[0],0,255))
    arm=w.alpha_image(rgb,mask)
    return w.premul(arm),arm_track(arm)


def contour(track,u):
    edges,rows=track
    y=rows[0]+u*(rows[-1]-rows[0])
    rails=np.float32([np.interp(y,rows,c) for c in edges.T]).T
    rails=cv2.GaussianBlur(rails,(1,0),sigmaX=0,sigmaY=.85)
    return rails,y.astype(np.float32)


def segment(w,a,b,other_a,other_b,t):
    pic_a,first=a
    pic_b,second=b
    if first is None and second is None:return np.zeros_like(pic_a)
    # The far limb disappears behind the visible arm in a profile photograph.
    def collapsed(other, fallback):
        edges,rows=other if other is not None else fallback
        center=edges.mean(axis=1)
        return np.column_stack((center,center)),rows
    ca=first if first is not None else collapsed(other_a,second)
    cb=second if second is not None else collapsed(other_b,first)
    ay,az=ca[1][[0,-1]];by,bz=cb[1][[0,-1]]
    top=ay+(by-ay)*t;bottom=az+(bz-az)*t
    u=np.clip((np.arange(w.H)-top)/max(1,bottom-top),0,1)
    ra,ya=contour(ca,u);rb,yb=contour(cb,u)
    dst=ra+(rb-ra)*t
    l,r=dst[:,0:1],dst[:,1:2]
    fx=np.clip((w.X+.5-l)/np.maximum(.125,r-l),0,1)
    def sample(im,rail,y):
        sx=rail[:,0:1]+fx*(rail[:,1:2]-rail[:,0:1]-1)
        return cv2.remap(im,sx,np.broadcast_to(y[:,None],sx.shape),cv2.INTER_LINEAR)
    p=sample(pic_a,ra,ya) if first is not None and pic_a is not None else None
    q=sample(pic_b,rb,yb) if second is not None and pic_b is not None else None
    mix=p if q is None else q if p is None else cv2.addWeighted(p,1-t,q,t,0)
    alpha=mix[:,:,3]
    color=np.minimum(255,mix[:,:,:3].astype(np.float32)*255/np.maximum(1,alpha[:,:,None]))
    coverage=np.clip(np.minimum(r,w.X+1)-np.maximum(l,w.X),0,1)
    coverage*=np.clip(np.minimum(w.Y-top+1,bottom-w.Y+1),0,1)
    good=alpha>110
    missing=(coverage>.1)&~good
    if missing.any() and good.any():
        _,near=cv2.distanceTransformWithLabels((~good).astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
        palette=np.zeros((near.max()+1,3),np.uint8);palette[near[good]]=color[good]
        color[missing]=palette[near[missing]]
    return np.uint8(np.dstack((color,coverage*255)))


def hidden_wrists(w,index):
    """Restore the part hidden by the donor's skirt behind the *selected* skirt."""
    donors={k:v for k,v in w.DONORS.items() if w.SLOTS[k] in ('top','dress')}
    donors['plainTop']=27
    for k in index['captures']['uppers'].values():donors[k]=int(k[7:9])
    index['underarms']={}
    for num in sorted(set(donors.values())):
        arms=w.photographed_arms(num,False)
        repairs={}
        for i in range(8):
            for side in range(2):
                track=arms[i][side][1]
                if track is None:continue
                edges,rows=track
                if not (216<rows[-1]<270 and rows[-1]-rows[0]>42):continue
                source=None
                for offset in (1,-1,2,-2,3,-3,4):
                    pic,tr=arms[(i+offset)%8][side]
                    if tr is not None and tr[1][0]<rows[-1]-6 and tr[1][-1]>max(282,rows[-1]+20):
                        source=pic,tr
                        break
                if source is None:continue
                pic,(obs,lines)=source
                join=rows[-1]-5
                cx=float(edges[-6:].mean())
                sx=float(np.interp(join,lines,obs.mean(axis=1)))
                shape=pic.copy();shape[:join]=0
                # Crop at the elbow without copying any other part of the body.
                offset=np.float32([[1,0,cx-sx],[0,1,0]])
                piece=cv2.warpAffine(shape,offset,(w.W,w.H))
                repairs[i,side]=piece,arm_track(piece)
        if not repairs:continue
        views=[]
        for frame in range(8*w.STEPS):
            i,step=divmod(frame,w.STEPS); j=(i+1)%8
            result=np.zeros((w.H,w.W,4),np.uint8)
            for side in range(2):
                a=repairs.get((i,side));b=repairs.get((j,side))
                if a is None and b is None:continue
                def stub(camera,other):
                    tr=arms[camera][side][1] or arms[camera][1-side][1]
                    if tr is None:tr=other[1]
                    x=tr[0][-4:].mean();y=tr[1][-1]
                    return None,(np.float32([[x,x],[x,x]]),np.array([y-1,y]))
                if a is None:a=stub(i,b)
                if b is None:b=stub(j,a)
                part=segment(w,a,b,None,None,step/w.STEPS)
                result=w.over(result,part)
            views.append(result)
        y,x=np.nonzero(np.maximum.reduce([im[:,:,3] for im in views]))
        left,top=max(0,int(x.min())-2),max(0,int(y.min())-2)
        width,height=int(x.max())-left+3,int(y.max())-top+3
        sheet=Image.new('RGBA',(width*8,height*w.STEPS))
        for f,im in enumerate(views):
            i,s=divmod(f,w.STEPS)
            sheet.paste(Image.fromarray(im[top:top+height,left:left+width]),(i*width,s*height))
        key=f'underarm-{num:02}';path=w.OUT/(key+'.webp');sheet.save(path,quality=94,method=3)
        index['layers'][key]=[left,top,width,height]
        index['hashes'][key]=hashlib.sha256(path.read_bytes()).hexdigest()[:12]
        index['underarms'].update({k:key for k,donor in donors.items() if donor==num})


def join_cuffs(w,index):
    """Retain photographed seam pixels when separately cut materials meet in a turn."""
    groups=[[k[5:],k] for k in index['layers'] if k.startswith('limb-')]
    groups += [[k] for k in index['captures']['uppers'].values()]
    for keys in groups:
        sheets=[np.array(Image.open(w.OUT/(k+'.webp')).convert('RGBA')) for k in keys]
        changed=set()
        for frame in range(8*w.STEPS):
            col,row=divmod(frame,w.STEPS)
            layers=[];tiles=[]
            for key,sheet in zip(keys,sheets):
                x,y,cw,ch=index['layers'][key]
                tile=sheet[row*ch:(row+1)*ch,col*cw:(col+1)*cw]
                full=np.zeros((w.H,w.W,4),np.uint8)
                full[y:y+ch,x:x+cw]=tile
                layers.append(full);tiles.append((tile,x,y,cw,ch))
            alpha=np.maximum.reduce([im[:,:,3] for im in layers])
            mask=(alpha>185).astype(np.uint8)
            n,labels,stats,_=cv2.connectedComponentsWithStats(mask)
            if n<3:continue
            main=1+np.argmax(stats[1:,4])
            core=labels==main
            dist,near=cv2.distanceTransformWithLabels((~core).astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
            pos=np.zeros((near.max()+1,2),np.int32)
            yy,xx=np.where(core);pos[near[yy,xx]]=np.stack((xx,yy),axis=1)
            for comp in range(1,n):
                x,y,sw,sh,size=stats[comp]
                if comp==main or size<9 or y+sh<w.H*.255:continue
                ys,xs=np.where(labels==comp)
                j=dist[ys,xs].argmin();by,bx=ys[j],xs[j]
                gap=dist[by,bx]
                if gap<2:continue
                ix=int(np.argmax([im[by,bx,3] for im in layers]))
                dst=layers[ix]
                if size<45 and gap>7:
                    dst[cv2.dilate((labels==comp).astype(np.uint8),np.ones((3,3),np.uint8))>0]=0
                else:
                    target=tuple(pos[near[by,bx]].tolist())
                    # Continue the photographed edge using its adjacent pixels.
                    # Narrow wrist and cuff sections keep their own thickness.
                    binary=(labels[y:y+sh,x:x+sw]==comp).astype(np.uint8)
                    radius=cv2.distanceTransform(np.pad(binary,1),cv2.DIST_L2,5).max()
                    thick=int(np.clip(radius*1.3,2,11))
                    sample=dst[ys,xs,:3][(np.abs(xs-bx)+np.abs(ys-by))<7]
                    color=tuple(np.median(sample,axis=0).astype(int).tolist())+(255,)
                    patch=np.zeros_like(dst)
                    cv2.line(patch,(int(bx),int(by)),target,color,thick,cv2.LINE_AA)
                    dst[:]=w.over(patch,dst)
                tile,ox,oy,cw,ch=tiles[ix]
                tile[:]=dst[oy:oy+ch,ox:ox+cw];changed.add(ix)
        for ix in changed:
            key=keys[ix];path=w.OUT/(key+'.webp')
            Image.fromarray(sheets[ix]).save(path,quality=95,alpha_quality=100,method=3)
            index['hashes'][key]=hashlib.sha256(path.read_bytes()).hexdigest()[:12]

