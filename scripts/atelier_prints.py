"""Original repeating textiles. Repeat sizes are in metres on the cut fabric."""
import math
import struct
import tempfile
import zlib
from pathlib import Path
import bpy
import numpy as np


# Ground, motif, accent and the physical width of one repeat.
PRINTS = {
    'C039': ('mesh','aaaeb2','949aa1','b6babe',.038),
    'C040': ('mesh','a99ab8','bfb4ca','8d7b9e',.071),
    'C041': ('ripstop','b89746','887940','ded1a1',.088),
    'C003': ('fairisle','d8c9ad','596652','a56c50',.155),
    'C004': ('sprig','315e53','e8d7a9','b3c3a6',.108),
    'C007': ('ripstop','35415b','5c6983','939daf',.092),
    'C010': ('window','dbaeb6','a37582','f0d9d1',.142),
    'C011': ('breton','315e53','eee6ce','a8bba6',.105),
    'C013': ('oxford','92aabb','e7e8e0','527184',.089),
    'C014': ('breton','35415b','94a7af','e0d8bf',.148),
    'C015': ('ripstop','cfbfa1','a49b7d','eee5cf',.115),
    'C017': ('sprig','d9a9b3','fff1dd','7b775d',.088),
    'C018': ('breton','eee7d4','243d39','90a295',.105),
    'C002': ('window','793b4f','54323f','c5a189',.160),
    'C006': ('tartan','31594d','203b36','d5c7a2',.143),
    'C012': ('ripstop','334157','52637b','85929a',.096),
    'C016': ('denim','ae7959','8c604a','e1bc91',.097),
    'C025': ('checker','63736b','e4dfcc','998d75',.062),
    'C026': ('woven','c6ae8d','e6d5b6','9d8264',.055),
    'C027': ('fairisle','c48e99','eed0ce','835c6f',.092),
    'C029': ('woven','a69bbb','d7cce1','756783',.051),
    'C030': ('mesh','566f77','cdd7d2','9fad91',.060)
}


def make_tile(item, directory):
    motif,ground,ink,accent,_ = PRINTS[item]
    def rgb(s):
        return np.array([int(s[i:i+2],16) for i in (0,2,4)], dtype=float)
    n=768
    y,x=np.mgrid[:n,:n]/n
    canvas=np.broadcast_to(rgb(ground),(n,n,3)).copy()
    def dye(mask,color,amount=1.):
        alpha=(np.asarray(mask)*amount)[...,None]
        canvas[:]=canvas*(1-alpha)+rgb(color)*alpha
    def line(v,period,width,offset=0.):
        return np.abs((v-offset+period/2)%period-period/2)<width/2
    if motif=='sprig':
        for cx,cy,scale,angle in [(.25,.26,1.,.25),(.73,.75,.69,-.56),(.77,.24,.36,.8)]:
            xx,yy=x-cx,y-cy
            u=(xx*math.cos(angle)-yy*math.sin(angle))/scale
            v=(xx*math.sin(angle)+yy*math.cos(angle))/scale
            dye((abs(u-.018*np.sin(v*12))<.006)&(v>0)&(v<.175),accent)
            dye(((u-.035+(v-.10)*.70)/.043)**2+((v-.10)/.023)**2<1,accent)
            for p in np.arange(5)*math.tau/5:
                a=u*math.cos(p)+v*math.sin(p)
                b=-u*math.sin(p)+v*math.cos(p)
                dye(((a-.045)/.052)**2+(b/.030)**2<1,ink)
            dye(u*u+v*v<.00049,accent)
    elif motif in ('window','tartan'):
        if motif=='tartan':
            dye(line(x,.5,.14)|line(y,.5,.14),ink,.78)
            dye(line(x,.5,.047,.16)|line(y,.5,.047,.16),accent,.51)
        for axis in (x,y):
            dye(line(axis,1,.019,.31)|line(axis,1,.019,.36),accent,.88)
            dye(line(axis,.5,.017),ink)
    elif motif=='fairisle':
        a=abs((x*4)%1-.5)*2
        dye(abs(y-.44)<.03,ink); dye(abs(y-.82)<.019,accent)
        dye(abs(abs(y-.62)-.12*(1-a))<.025,ink)
        dye((a+abs(y-.20)*5)<.64,accent)
        dye(line(x,.125,.04)&(abs(y-.36)<.025),ink)
    elif motif=='breton':
        dye((y>.21)&(y<.45),ink); dye(line(y,1,.034,.54),accent)
    elif motif=='oxford':
        dye(line(x,.25,.050)|line(x,.25,.017,.06),ink)
        dye(line(x,.5,.016,.125),accent)
    elif motif=='checker':
        dye((np.floor(x*4)+np.floor(y*4))%2==1,ink)
        dye(line(x,.25,.014)|line(y,.25,.014),accent,.42)
    elif motif=='ripstop':
        dye(line(x,.25,.017)|line(y,.25,.017),ink,.62)
        dye(line(x,1,.013,.033)|line(y,1,.013,.033),accent,.34)
    elif motif=='mesh':
        dye((np.cos(x*math.tau*12)+np.cos(y*math.tau*9))>1,ink,.52)
        dye(line(x-y,1,.10),accent,.74)
    else:
        dye(line(x-y,1/16,.024),ink,.66)
        dye(line(x+y,1/32,.009),accent,.58)
    yarn=np.sin(math.tau*(x*78+.20*np.sin(math.tau*y*66)))
    noise=np.random.default_rng(34).normal(0,1.45,(n,n))
    pixels=np.uint8(np.clip(canvas*(1+.031*yarn[...,None])+
                            (noise+1.8*np.cos(math.tau*y*65))[...,None],0,255))
    def chunk(kind,data):
        return struct.pack('>I',len(data))+kind+data+struct.pack('>I',zlib.crc32(kind+data)&0xffffffff)
    path=directory/(item+'.png')
    rows=b''.join(b'\x00'+row.tobytes() for row in pixels)
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',n,n,8,2,0,0,0))+
                     chunk(b'IDAT',zlib.compress(rows,3))+chunk(b'IEND',b''))
    return path


def apply_prints(model):
    images={}
    with tempfile.TemporaryDirectory() as folder:
        for obj in bpy.context.scene.objects:
            item=obj.get('item')
            mat=obj.active_material if obj.type=='MESH' else None
            if item not in PRINTS or not mat or mat.name not in ('Textile_'+item,'Upper_'+item):
                continue
            if item not in images:
                img=bpy.data.images.load(str(make_tile(item,Path(folder))))
                img.name='Woven print '+item
                img.pack()
                images[item]=img
            nt=mat.node_tree
            uv=obj.data.uv_layers.new(name='Printed cloth')
            size=PRINTS[item][-1]
            for face in obj.data.polygons:
                points=[obj.data.vertices[obj.data.loops[i].vertex_index].co for i in face.loop_indices]
                if item=='C006':
                    angles=[math.atan2(p.x-model.waist_center.x,model.waist_center.y-p.y)/math.tau for p in points]
                    if max(angles)-min(angles)>.5:
                        angles=[a+1 if a<0 else a for a in angles]
                    coords=[(a*8,p.z/size) for a,p in zip(angles,points)]
                elif obj['slot']=='shoes':
                    side='Left' if points[0].x>model.x else 'Right'
                    origin=model.b[side+'Foot']
                    forward=model.b[side+'ToeBase']-origin
                    forward.z=0
                    forward.normalize()
                    coords=[]
                    for p in points:
                        dx,dy=p.x-origin.x,p.y-origin.y
                        lateral=-dx*forward.y+dy*forward.x
                        angle=math.atan2(lateral,max(.001,p.z-.021))
                        coords.append((angle*.055/size,(dx*forward.x+dy*forward.y)/size))
                else:
                    coords=[((p.x+.38*p.y)/size,p.z/size) for p in points]
                for i,coord in zip(face.loop_indices,coords):
                    uv.data[i].uv=coord
            tex=nt.nodes.new('ShaderNodeTexImage')
            tex.image=images[item]
            coords=nt.nodes.new('ShaderNodeUVMap')
            coords.uv_map=uv.name
            nt.links.new(coords.outputs['UV'],tex.inputs['Vector'])
            nt.links.new(tex.outputs['Color'],nt.nodes.get('Principled BSDF').inputs['Base Color'])
