"""Keep photographed, contiguous clothing regions for the model who wore them."""
import hashlib
import json
import numpy as np
from PIL import Image


def bake_captures(w, index):
    catalog=json.loads((w.ROOT/'catalog.json').read_text(encoding='utf8'))
    upper_map={}
    for look in catalog['looks']:
        number=int(look['id'][4:])
        slots={w.SLOTS[k]:k for k in look['items']}
        upper=slots.get('dress') or slots['top']
        upper_id=str(look['model'])+'/'+upper
        if upper_id in upper_map:continue
        key=f'capture{number:02}-upper'
        upper_map[upper_id]=key
        index['grips'][key]=[w.grip(number,i) for i in range(8)]
        views=[]; torsos=[]
        for angle in range(8):
            rgb,lab=w.registered(number,angle)
            shirt=np.isin(lab,[4,7,17] if 'dress' not in slots else [4,5,6,7,8,17])
            fabric=w.restore_fabric(rgb,shirt,lab,True)
            arms=np.isin(lab,[14,15])&(w.Y>w.H*.17)&(w.Y<w.H*.635)
            neck=(lab==11)&(w.Y>w.H*.164)&(w.Y<w.H*.28)
            torsos.append(w.premul(w.over(fabric,w.alpha_image(rgb,neck))))
            views.append(w.over(fabric,w.alpha_image(rgb,arms|neck)))
        volume=w.body_volume(number)
        arm_tracks=w.photographed_arms(number,True)
        y,x=np.nonzero(np.maximum.reduce([im[:,:,3] for im in views]))
        left=max(0,int(x.min())-12);top=max(0,int(y.min())-10)
        right=min(w.W,int(x.max())+13);bottom=min(w.H,int(y.max())+11)
        width,height=right-left,bottom-top
        sheet=Image.new('RGBA',(width*8,height*w.STEPS))
        for i in range(8):
            for step in range(w.STEPS):
                if step:
                    torso=volume.texture(torsos,volume.projection(i+step/w.STEPS))
                    im=w.over(torso,w.arm_view(arm_tracks,i,step,torso))
                else:im=views[i]
                sheet.paste(Image.fromarray(im[top:bottom,left:right]),(i*width,step*height))
        path=w.OUT/(key+'.webp')
        sheet.save(path,quality=93,method=3,alpha_quality=100)
        index['layers'][key]=[left,top,width,height]
        index['hashes'][key]=hashlib.sha256(path.read_bytes()).hexdigest()[:12]
    index['captures']={'uppers':upper_map}


def crown_mounts(w,index):
    mounts={}
    for key in ['head'+str(i) for i in range(4)]+sorted(w.HATS):
        x,y,cw,ch=index['layers'][key];sheet=np.asarray(Image.open(w.OUT/(key+'.webp')).convert('RGBA'))[:,:,3]
        points=[]
        for frame in range(8*w.STEPS):
            col,row=divmod(frame,w.STEPS)
            tile=sheet[row*ch:(row+1)*ch,col*cw:(col+1)*cw]
            yy,xx=np.nonzero(tile>150)
            top=int(np.percentile(yy,1))
            crown=xx[(yy>=top+2)&(yy<=top+11)]
            points.append([round(x+float(np.median(crown if crown.size else xx)),1),y+top])
        mounts[key]=points
    index['crowns']=mounts
