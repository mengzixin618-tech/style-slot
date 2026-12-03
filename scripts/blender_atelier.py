"""Build fitted Style Slot separates in Blender 4.5 on licensed Rocketbox character meshes.

blender -b -P scripts/blender_atelier.py -- --source <full-avatar-dir> --output frontend/assets/atelier --blend <atelier.blend>
World coordinates inside Blender use metres, Z up and -Y towards the portrait camera.
"""
import argparse
import json
import math
import struct
import sys
from collections import defaultdict
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

PI = math.pi
TAU = 2 * PI
sin, cos = math.sin, math.cos
V = Vector
sys.path.insert(0, str(Path(__file__).resolve().parent))
from atelier_feet import lower_foot
from atelier_dress_shoes import DressLast
from atelier_bag_watch import add_accessories
from atelier_prints import apply_prints, PRINTS


def srgb(hex_color):
    rgb = [int(hex_color[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple((v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4) for v in rgb) + (1,)


def flat(name, color, rough=.56, metal=0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = srgb(color)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    m.diffuse_color = srgb(color)
    return m


def assign(o, material):
    o.data.materials.clear()
    o.data.materials.append(material)


def label(o, slot, item, skin=None):
    o['slot'], o['item'] = slot, item
    if skin:
        o['skin'] = skin
    for coll in list(o.users_collection):
        coll.objects.unlink(o)
    name = slot.title() + ' | ' + item
    coll = bpy.data.collections.get(name)
    if not coll:
        coll = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(coll)
    coll.objects.link(o)
    return o


def finish_mesh(name, verts, faces, mat, slot, item, skin=None):
    d = bpy.data.meshes.new(name)
    d.from_pydata(verts, [], faces)
    d.update()
    for f in d.polygons:
        f.use_smooth = True
    o = bpy.data.objects.new(name, d)
    assign(o, mat)
    return label(o, slot, item, skin)


class Sewing:
    """Collect details with the same material into one object per catalogue item."""
    def __init__(self, slot, item, skin=None):
        self.slot, self.item, self.skin = slot, item, skin
        self.batches = defaultdict(lambda: ([], []))

    def surface(self, mat, rows, loop=True, cap=False):
        verts, faces = self.batches[mat]
        start = len(verts)
        nr, nc = len(rows), len(rows[0])
        for row in rows:
            verts.extend([tuple(v) for v in row])
        for j in range(nr - 1):
            for i in range(nc if loop else nc-1):
                a = start + j*nc + i
                b = start + j*nc + ((i+1) % nc)
                faces.append((a, b, b+nc, a+nc))
        if cap:
            faces.append(tuple(start+i for i in reversed(range(nc))))
            faces.append(tuple(start+(nr-1)*nc+i for i in range(nc)))

    def sphere(self, mat, center, radii, rings=9, sides=16):
        rows = []
        for j in range(rings+1):
            phi = -PI/2 + .002 + j*(PI-.004)/rings
            rows.append([V(center)+V((radii[0]*cos(phi)*cos(i*TAU/sides),
                                      radii[1]*cos(phi)*sin(i*TAU/sides), radii[2]*sin(phi))) for i in range(sides)])
        self.surface(mat, rows, cap=True)

    def piping(self, mat, points, radius=.0012, sides=8, closed=False):
        pts = [V(x) for x in points]
        tangents = []
        for j in range(len(pts)):
            before = pts[(j-1) % len(pts)] if closed or j > 0 else pts[0]
            after = pts[(j+1) % len(pts)] if closed or j+1 < len(pts) else pts[-1]
            tangents.append((after-before).normalized())
        axis = V((0,1,0))
        if abs(axis.dot(tangents[0])) > .94:
            axis = V((1,0,0))
        rows = []
        for p, direction in zip(pts,tangents):
            axis = (axis-direction*axis.dot(direction)).normalized()
            other = direction.cross(axis)
            rows.append([p+radius*(axis*cos(i*TAU/sides)+other*sin(i*TAU/sides)) for i in range(sides)])
        if closed:
            rows.append(rows[0])
        self.surface(mat, rows, cap=not closed)

    def flush(self):
        return [finish_mesh(f'{self.slot}_{self.item}_{m.name}', v, f, m, self.slot,self.item,self.skin)
                for m,(v,f) in self.batches.items() if v]


def lerp(a,b,t):
    return a+(b-a)*max(0,min(1,t))


def profile(rows, z):
    return tuple(np.interp(z,[r[0] for r in rows],[r[i] for r in rows]) for i in range(1,len(rows[0])))


def weld_subdivide(obj, level):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00004)
    bm.to_mesh(obj.data)
    bm.free()
    if level:
        mod = obj.modifiers.new('Tailoring surface', 'SUBSURF')
        mod.levels = level
        mod.boundary_smooth = 'PRESERVE_CORNERS'
        deps = bpy.context.evaluated_depsgraph_get()
        refined = bpy.data.meshes.new_from_object(obj.evaluated_get(deps),preserve_all_data_layers=True,depsgraph=deps)
        obj.modifiers.clear()
        obj.data = refined
    for f in obj.data.polygons:
        f.use_smooth=True


def cloth_material(donor, name, color, rough, metal=0):
    m = donor.copy()
    m.name = name
    p = m.node_tree.nodes.get('Principled BSDF')
    color_node = next(n for n in m.node_tree.nodes if n.type=='TEX_IMAGE' and n.name=='Image Texture')
    mix = m.node_tree.nodes.new('ShaderNodeMixRGB')
    mix.blend_type='MULTIPLY'
    mix.inputs[0].default_value=1
    m.node_tree.links.new(color_node.outputs['Color'],mix.inputs[1])
    mix.inputs[2].default_value=srgb(color)
    m.node_tree.links.new(mix.outputs[0],p.inputs['Base Color'])
    for key,value in [('Roughness',rough),('Metallic',metal)]:
        for l in list(p.inputs[key].links):
            m.node_tree.links.remove(l)
        p.inputs[key].default_value=value
    for n in m.node_tree.nodes:
        if n.type=='NORMAL_MAP':
            n.inputs['Strength'].default_value=.75
    m.diffuse_color=srgb(color)
    return m


def ray_surface(obj):
    verts=[v.co.copy() for v in obj.data.vertices]
    faces=[list(f.vertices) for f in obj.data.polygons]
    return BVHTree.FromPolygons(verts,faces)


def front(tree, x, z, offset=.002, default=-.09):
    pos,_,_,_=tree.ray_cast(V((x,-1,z)),V((0,1,0)),2)
    return V((x, pos.y-offset if pos is not None else default, z))


def make_source(file):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(file))
    scene=bpy.context.scene
    arm=next(o for o in scene.objects if o.type=='ARMATURE')
    arm.animation_data.use_nla=False
    arm.animation_data.action=bpy.data.actions['Idle']
    frame=1+.8*scene.render.fps/scene.render.fps_base
    scene.frame_set(int(frame),subframe=frame-int(frame))
    deps=bpy.context.evaluated_depsgraph_get()
    ev=arm.evaluated_get(deps)
    bones={b.name.split(':')[-1]:ev.matrix_world@b.head.copy() for b in ev.pose.bones}
    wanted=['Body','Hair','Top_tee','Top_shirt','Skin_tee','Skin_shirt','Trousers','Shoes']
    seeds={}
    for name in wanted:
        source=bpy.data.objects[name]
        ev=source.evaluated_get(deps)
        mesh=bpy.data.meshes.new_from_object(ev,preserve_all_data_layers=True,depsgraph=deps)
        mesh.transform(ev.matrix_world)
        new=bpy.data.objects.new('Pattern '+name,mesh)
        for g in source.vertex_groups:
            new.vertex_groups.new(name=g.name)
        scene.collection.objects.link(new)
        seeds[name]=new
    for o in list(bpy.data.objects):
        if o not in seeds.values():
            bpy.data.objects.remove(o,do_unlink=True)
    floor=min(v.co.z for v in seeds['Shoes'].data.vertices)
    offset=V((-(bones['LeftFoot'].x+bones['RightFoot'].x)*.5,-bones['Hips'].y,-floor))
    for o in seeds.values():
        o.data.transform(Matrix.Translation(offset))
    bones={k:v+offset for k,v in bones.items()}
    return seeds,bones


class Model:
    def __init__(self, seeds, bones, name):
        self.seeds,self.b,self.name=seeds,bones,name
        self.h=bones['Neck'].z/1.47
        self.w=abs(bones['LeftArm'].x-bones['RightArm'].x)/.32
        self.d=min(1.2,max(.93,self.w))
        self.x=bones['Spine1'].x
        self.y=bones['Spine1'].y+.012
        skin={'mei':'b98d71','aisha':'815b47','kenji':'b88e73'}[name]
        self.skin=flat('Dermis '+name,skin,.65)
        self.gold=flat('Brushed champagne','ba9759',.27,.82)
        self.steel=flat('Antique silver','97969c',.32,.78)

    def copy(self,label_src,slot,item,skin=None):
        seed=self.seeds[label_src]
        obj=seed.copy()
        obj.data=seed.data.copy()
        obj.name=f'{slot}_{item}_{label_src}'
        return label(obj,slot,item,skin)

    def bone_line(self,side,segments,z):
        line=[self.b[side+n] for n in segments]
        for a,b in zip(line,line[1:]):
            if min(a.z,b.z)<=z<=max(a.z,b.z):
                return a.lerp(b,(z-a.z)/(b.z-a.z))
        return min(line,key=lambda v:abs(v.z-z)).copy()

    def arm(self,side,z):
        return self.bone_line(side,['Arm','ForeArm','Hand'],z)

    def leg(self,side,z):
        return self.bone_line(side,['UpLeg','Leg','Foot'],z)


def skin_foundation(model):
    m=model
    for k,it in [('Body','face'),('Hair','hair')]:
        o=m.copy(k,'base',it)
        if k=='Hair':
            # Source opacity cards need alpha clipping and two-sided shading.
            o.data.materials[0].use_backface_culling=False
    for kind in ['tee','shirt']:
        m.copy('Skin_'+kind,'skin',kind)
TOPS={
 'C003':('cardigan','d3c6ad'),'C004':('satin','315e53'),'C007':('puffer','35415b'),
 'C008':('sequin','be8558'),'C010':('coat','dbadb5'),'C011':('tee','315e53'),
 'C013':('oxford','89a2b1'),'C014':('hoodie','35415b'),'C015':('bomber','d3c5a8'),
 'C017':('linen','daadb5'),'C018':('polo','e6e0ce'),'jacket':('bomber','3558c9'),
 'C040':('tee','ab9fbd'),'C041':('bomber','c5a04e'),
 'sweater':('turtle','df7966'),'tee':('stripe','eee2c6')}
BOTTOMS={'C002':('wide','813c51'),'C006':('maxi','315b51'),'C012':('cargo','303c59'),
         'C016':('denim','be8459'),'C039':('leggings','a8aaac'),
         'pants':('wide','343743'),'skirt':('pleat','d0de76'),'denim':('denim','7ca1c1')}
SHOES={'C025':('chunky','b9bec2'),'C026':('pump','d3c5a8'),'C027':('slipper','dbadb5'),
       'C028':('chelsea','d4a6a6'),'C029':('sandal','aaa0bd'),'C030':('runner','b1b9bf'),
       'sneakers':('chunky','eae8de'),'boots':('chelsea','a2644c'),'loafers':('loafer','39313b')}


def texture_tile(kind):
    name='Atelier repeat - '+kind
    if name in bpy.data.images:
        return bpy.data.images[name]
    n=256
    y,x=np.mgrid[0:n,0:n]
    if kind=='sequin':
        # Overlapping rows of stamped, centrally pierced sequins with different
        # tilt and fine scratches. The relief remains readable at apparel scale.
        rng=np.random.default_rng(81)
        base=np.full((n,n),.24)
        for row in range(-1,9):
            for col in range(-1,9):
                xc=(col+.5*(row%2))*32+16
                yc=row*32+16
                dx=(x-xc)/18
                dy=(y-yc)/20
                radius=dx**2+dy**2
                angle=((row%8)*.49+(col%8)*.81) % TAU
                dot=dx*cos(angle)+dy*sin(angle)
                ramp=.47+.27*dot+.1*(radius>.76)+.3*np.exp(-((dot-.62)/.15)**2)
                ramp-=.39*np.exp(-radius/.022)
                base=np.where(radius<1,ramp,base)
        base=np.clip(base+rng.normal(0,.022,base.shape),.10,1.)
        rgb=np.stack((base,base*.91+.02,base*.78+.035),axis=-1)
    else:
        base=np.where(y<92,.24,np.where(y<117,.84,np.where(y<129,.26,.93)))
        rgb=np.stack((base,base*.98,base*.94),axis=-1)
    img=bpy.data.images.new(name,width=n,height=n,alpha=False)
    img.colorspace_settings.name='sRGB'
    rgba=np.concatenate((rgb,np.ones((n,n,1))),axis=2).astype('float32')
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    return img


def tile_material(obj, mat, kind):
    uv=obj.data.uv_layers.new(name='Fitted repeat')
    for f in obj.data.polygons:
        points=[obj.data.vertices[obj.data.loops[i].vertex_index].co for i in f.loop_indices]
        axis=0 if abs(f.normal.y)>.43 else 1
        for i,point in zip(f.loop_indices,points):
            uv.data[i].uv=(point[axis]*27,point.z*(27 if kind=='sequin' else 31))
    p=mat.node_tree.nodes.get('Principled BSDF')
    tex=mat.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image=texture_tile(kind)
    coord=mat.node_tree.nodes.new('ShaderNodeUVMap')
    coord.uv_map=uv.name
    mat.node_tree.links.new(coord.outputs['UV'],tex.inputs['Vector'])
    mul=next(n for n in mat.node_tree.nodes if n.type=='MIX_RGB')
    mat.node_tree.links.new(tex.outputs['Color'],mul.inputs[1])


def sew_front(detail, tree, material, coords, width=.012, lift=.003):
    rows=[]
    for x,z in coords:
        rows.append([front(tree,x+u*width,z,lift+.0008*(1-abs(u))) for u in np.linspace(-1,1,5)])
    detail.surface(material,rows,loop=False)


def ellipse(cx,cy,z,rx,ry,n=48):
    return [V((cx+rx*cos(a),cy+ry*sin(a),z)) for a in np.arange(n)*TAU/n]


def neckline(m,obj,mat,detail,tee,kind,color):
    # The donor head has a wide, angular, 30-edge collarbone boundary.
    # The upper yoke follows both donor surfaces around an independently
    # shaped neckline. Its outer edge is tucked into the existing garment.
    neck=m.b['Neck']
    head=ray_surface(m.seeds['Body'])
    cloth=ray_surface(obj)
    if tee:
        rows=[]
        for t in np.linspace(0,1,20):
            row=[]
            for angle in np.arange(96)*TAU/96:
                direction=V((cos(angle),sin(angle),0))
                f=max(0,-sin(angle))
                inner=neck.z+(.008-.047*f*f+.0014*cos(angle))*m.h
                zz=inner-t*(.046+.033*f)*m.h
                start=V((neck.x,neck.y-.003,zz))
                points=[]
                for tree in (head,cloth):
                    hit,_,_,_=tree.ray_cast(start,direction,.245)
                    if hit is not None:
                        points.append((hit-start).length)
                radius=max(points,default=.059)
                lift=.0027*(1-t)**.35+.0017-.0024*t**8
                row.append(start+direction*(radius+lift))
            rows.append(row)
        layer=Sewing('top',obj['item'],obj['skin'])
        layer.surface(mat,rows[::-1])
        yoke=layer.flush()[0]
        # The original collarbone triangles span the irregular border of two
        # different donor costumes. Cover the small portions crossing this
        # yoke with its own textile up to the new, continuous neckline.
        vertices=[]
        faces=[]
        source=m.seeds['Body'].data
        def offset_from_neck(p):
            angle=math.atan2(p.y-neck.y+.003,p.x-neck.x)
            f=max(0,-sin(angle))
            z=neck.z+(.008-.047*f*f+.0014*cos(angle))*m.h
            return z-.0022*m.h-p.z
        for face in source.polygons:
            poly=[source.vertices[i] for i in face.vertices]
            clipped=[]
            for v,wv in zip(poly,poly[1:]+poly[:1]):
                point=v.co+v.normal*.00115
                next_point=wv.co+wv.normal*.00115
                val=offset_from_neck(point)
                nxt=offset_from_neck(next_point)
                if val>=0:
                    clipped.append(point)
                if (val>=0)!=(nxt>=0):
                    clipped.append(point.lerp(next_point,val/(val-nxt)))
            if len(clipped)>=3:
                start=len(vertices)
                vertices.extend(clipped)
                faces.append(tuple(range(start,start+len(clipped))))
        lining=finish_mesh('Bias facing '+obj['item'],vertices,faces,mat,'top',obj['item'],obj['skin'])
        for panel in (lining,yoke):
            uv0=panel.data.uv_layers.new(name='Donor atlas')
            for loop in panel.data.loops:
                uv0.data[loop.index].uv=(.26,.35)
            if kind!='sequin':
                continue
            uv=panel.data.uv_layers.new(name='Fitted repeat')
            for face in panel.data.polygons:
                axis=0 if abs(face.normal.y)>.43 else 1
                for i in face.loop_indices:
                    point=panel.data.vertices[panel.data.loops[i].vertex_index].co
                    uv.data[i].uv=(point[axis]*27,point.z*27)
        edging=flat('Bound neckline '+obj['item'],color,.48,.25 if kind=='sequin' else 0)
        detail.piping(edging,rows[0],.0024,8,True)
    if not tee:
        # A few original collar/shoulder triangles on these donor shirts are
        # open. Back them using the matching section of the scan, tinted as
        # the shirt facing, without filling the genuine central shirt opening.
        bm=bmesh.new()
        bm.from_mesh(m.seeds['Body'].data)
        bm.normal_update()
        for sign in (-1,1):
            cut=bm.copy()
            for co,normal in [(V((neck.x+sign*.056*m.w,0,0)),V((sign,0,0))),
                              (V((0,0,neck.z+.022*m.h)),V((0,0,-1))),
                              (V((0,neck.y+.020*m.d,0)),V((0,-1,0)))]:
                bmesh.ops.bisect_plane(cut,geom=list(cut.verts)+list(cut.edges)+list(cut.faces),
                                       plane_co=co,plane_no=normal,clear_inner=True,dist=.000001)
            cut.normal_update()
            cut.verts.ensure_lookup_table()
            verts=[v.co+v.normal*.0019 for v in cut.verts]
            cut.verts.index_update()
            faces=[[v.index for v in f.verts] for f in cut.faces]
            if faces:
                backing=flat('Collar facing '+obj['item'],color,.58)
                finish_mesh('Collar facing '+obj['item']+str(sign),verts,faces,backing,'top',obj['item'],obj['skin'])
            cut.free()
        bm.free()


def waistband_return(detail,material,rim,center):
    # Turn the waistband over and down inside the opening. The facing also
    # closes the narrow view between a blouse and a slightly looser skirt.
    rings=[rim]
    for inset,dz in [(.003,.0004),(.020,-.003),(.032,-.014)]:
        row=[]
        for p in rim:
            direction=V((p.x-center[0],p.y-center[1],0)).normalized()
            row.append(p-direction*inset+V((0,0,dz)))
        rings.append(row)
    detail.surface(material,rings)


def measure_waists(m):
    center=m.waist_center
    sides=96
    dirs=[V((cos(a),sin(a),0)) for a in np.arange(sides)*TAU/sides]
    groups=[]
    for item in BOTTOMS:
        obs=[o for o in bpy.context.scene.objects if o.get('slot')=='bottom' and o.get('item')==item and
             (o.name.endswith('_Trousers') or 'Waistband ' in o.name or 'Textile_' in o.name)]
        trees=[ray_surface(o) for o in obs]
        top=max(v.co.z for o in obs for v in o.data.vertices)
        groups.append((trees,top))
    m.rim_high=max(h for _,h in groups)
    m.rim_low=min(h for _,h in groups)
    inside=[]
    m.clear_z=np.linspace(m.rim_low-.35*m.h,m.rim_high+.013*m.h,44)
    outside=np.zeros((len(m.clear_z),sides))
    def sample(trees,z,dir):
        origin=center+V((0,0,z))
        r=0
        for tree in trees:
            p,_,_,_=tree.ray_cast(origin+dir*.48,-dir,.46)
            if p is not None:
                r=max(r,(p-origin).dot(dir))
        return r
    for trees,h in groups:
        inside.append([max(.080,sample(trees,h-.004*m.h,d)) for d in dirs])
        for j,z in enumerate(m.clear_z):
            if z>h:
                continue
            for i,d in enumerate(dirs):
                outside[j,i]=max(outside[j,i],sample(trees,z,d))
    raw=np.min(inside,axis=0)
    m.tuck_radius=np.minimum(raw,(np.roll(raw,1)+2*raw+np.roll(raw,-1))*.25)
    # Angular guard accounts for hard pleats and the buttons on the waistband.
    m.outer_radius=np.maximum(outside,np.maximum(np.roll(outside,1,axis=1),np.roll(outside,-1,axis=1)))
    top_region=np.where(m.clear_z<=m.rim_low-.005*m.h)[0][-1]
    for j in range(top_region+1,len(m.clear_z)):
        m.outer_radius[j]=np.maximum(m.outer_radius[j],m.outer_radius[top_region])


def settle_top(m,p,sleeve,kind):
    if sleeve>.42 or p.z>m.rim_high+.09*m.h:
        return
    center=m.waist_center
    x,y=p.x-center.x,p.y-center.y
    r=math.hypot(x,y)
    if r<.035:
        return
    angular=(math.atan2(y,x)%TAU)/TAU*len(m.tuck_radius)
    i=int(angular)
    j=(i+1)%len(m.tuck_radius)
    f=angular-i
    blend=1-min(1,sleeve/.42)
    if kind in {'satin','sequin','polo','oxford','tee','stripe','turtle'}:
        # Preserve the soft volume above the belt and draw the hem firmly
        # within the narrowest of this model's seven waistbands.
        t=np.clip((m.rim_high+.076*m.h-p.z)/(.067*m.h),0,1)
        t=t*t*(3-2*t)
        p.z-=.045*m.h*t*blend
        limit=lerp(m.tuck_radius[i],m.tuck_radius[j],f)-.004
        # The tucked tail finishes inside the middle of the waistband. It
        # cannot reappear where the front trouser panel narrows below the belt.
        fold_line=m.rim_low-.010*m.h
        if p.z<fold_line:
            excess=fold_line-p.z
            limit-=.018*min(1,excess/(.031*m.h))
            p.z=fold_line-.014*m.h*(1-math.exp(-excess/(.014*m.h)))
        inside=limit
        newr=lerp(r,inside,t*blend)
    else:
        # Longer layers cover the most projecting trouser or skirt at this height.
        col=(np.interp(p.z,m.clear_z,m.outer_radius[:,i])*(1-f)+
             np.interp(p.z,m.clear_z,m.outer_radius[:,j])*f)
        t=np.clip((m.rim_high+.075*m.h-p.z)/(.065*m.h),0,1)
        t=t*t*(3-2*t)
        newr=lerp(r,max(r,col+.012*m.w),t*blend)
    p.x=center.x+x*newr/r
    p.y=center.y+y*newr/r


def make_top(m,item,kind,color):
    tee=kind in {'tee','stripe','sequin','polo'}
    fit='tee' if tee else 'shirt'
    obj=m.copy('Top_'+fit,'top',item,fit)
    bulky=kind in {'puffer','coat','bomber','hoodie','turtle','cardigan'}
    weld_subdivide(obj,2 if kind in {'puffer','sequin'} else 1)
    mat=cloth_material(obj.data.materials[0], 'Textile_'+item,color,
                       {'satin':.52,'sequin':.46,'bomber':.52,'puffer':.45,'linen':.84}.get(kind,.69),
                       .27 if kind=='sequin' else 0)
    assign(obj,mat)
    groups={g.index:g.name for g in obj.vertex_groups}
    h,w,d=m.h,m.w,m.d
    for v in obj.data.vertices:
        p=v.co
        z=p.z/h
        arm_fraction=sum(g.weight for g in v.groups if 'Arm' in groups.get(g.group,'') or 'Hand' in groups.get(g.group,''))
        arm_weight=max(0,min(1,(arm_fraction-.08)/.72))
        side='Left' if p.x>m.x else 'Right'
        arm=m.arm(side,p.z)
        cx=lerp(m.x,arm.x,arm_weight)
        cy=lerp(m.y,arm.y,arm_weight)
        # Only move torso hems. Cuff rims keep their original relationship to the hands.
        low=max(0,min(1,(1.25-z)/.38))*(1-arm_weight)
        necksafe=np.clip((1.51-z)/.12,0,1)
        gain={'cardigan':.056,'satin':.022,'linen':.082,'puffer':.145,'coat':.11,'bomber':.11,
              'hoodie':.11,'turtle':.056,'sequin':.008,'tee':.035,'polo':.04}.get(kind,.02)
        if kind=='puffer':
            gain+=(.075+.095*sin((z-.855)*TAU/.107)) * necksafe
        if kind in {'cardigan','linen','hoodie','coat'}:
            gain+=.02*sin(math.atan2(p.y-cy,p.x-cx)*11+z*7)*low
        p.x=cx+(p.x-cx)*(1+gain*necksafe)
        p.y=cy+(p.y-cy)*(1+gain*necksafe)
        if kind=='coat':
            p.z-=.24*h*low**2
            p.x+=(p.x-cx)*.12*low
            p.y+=(p.y-cy)*.24*low
        elif kind in {'satin','puffer','bomber','sequin','turtle'}:
            p.z+=h*low*{'satin':.073,'puffer':.128,'bomber':.09,'sequin':.034,'turtle':.047}[kind]
        if kind=='sequin':
            t=math.atan2(p.y-cy,p.x-cx)
            gather=.0034*sin(z*98+2.6*t)*max(0,1-abs(z-1.12)/.26)
            p.y+=sin(t)*gather
            p.x+=cos(t)*gather
        settle_top(m,p,arm_weight,kind)
    obj.data.update()
    if kind in {'sequin','stripe'}:
        tile_material(obj,mat,kind)
    tree=ray_surface(obj)
    detail=Sewing('top',item,fit)
    neckline(m,obj,mat,detail,tee,kind,color)
    trim=flat('Facing '+item,color,max(.36,.62 if bulky else .45))
    thread=flat('Topstitch '+item,{'denim':'b99c6e','coat':'baa2a2','bomber':'9b927e'}.get(kind,color),.79)
    button=flat('Mother of pearl','d4cabc',.27,.12) if kind not in {'coat','cardigan','bomber'} else flat('Dark horn','51463c',.36)
    zneck=m.b['Neck'].z
    x=m.x
    # Shape the opening and trim from actual oriented surface intersections.
    if kind in {'satin','oxford','linen','coat','cardigan','bomber','puffer'}:
        lower={'satin':.964,'oxford':.91,'linen':.92,'coat':.72,'cardigan':.90,'bomber':.979,'puffer':1.014}[kind]*h
        # Trim ends on the finished front panel, including the raised tucked hem.
        # A centre line below that panel would hang in the isolated product shot.
        hem=min(v.co.z for v in obj.data.vertices if abs(v.co.x-x)<.045*w and v.co.y<m.y-.030*d)
        lower=max(lower,hem+.009*h)
        upper=(1.36 if kind not in {'bomber','puffer'} else 1.43)*h
        coords=[(x+.004*sin(i*PI),lerp(lower,upper,i)) for i in np.linspace(0,1,43)]
        zipper=kind in {'puffer','bomber'}
        sew_front(detail,tree,trim,coords,.005 if zipper else .008,.0018)
        if zipper:
            pts=[front(tree,xx,zz,.0038) for xx,zz in coords]
            detail.piping(m.steel,pts,.0016)
            pull=pts[-1]
            detail.piping(m.steel,[pull+V((.0024*cos(a),-.002,.009*sin(a)-.006)) for a in np.arange(20)*TAU/20],.00135,closed=True)
        else:
            for zz in np.linspace(lower+.025*h,upper-.012*h,5 if kind!='coat' else 4):
                b=front(tree,x,zz,.004)
                r=.0047 if kind in {'satin','linen','oxford'} else .0071
                detail.sphere(button,b,(r,.0025,r),6,12)
                for s in [-1,1]:
                    detail.sphere(thread,b+V((s*r*.33,-.0022,0)),(.00072,.0006,.00072),4,6)
        if kind in {'coat','cardigan'}:
            for side in [-1,1]:
                coords=[(x+side*lerp(.018,.083,t)*w,(1.255+.212*t)*h) for t in np.linspace(0,1,19)]
                sew_front(detail,tree,trim,coords,.013*w,.0045)
        if kind in {'oxford','bomber','coat','cardigan'}:
            sides=[1] if kind=='oxford' else [-1,1]
            for sign in sides:
                cz=max((1.26 if kind=='oxford' else 1.01)*h,hem+.052*h)
                cx=m.x+sign*.085*w
                pts=[front(tree,cx+dx*w,cz+dz*h,.003) for dx,dz in [(-.032,.029),(-.031,-.021),(0,-.036),(.03,-.020),(.032,.029)]]
                detail.piping(thread,pts,.00145)
                detail.piping(trim,[pts[0],front(tree,cx,cz+.029*h,.0038),pts[-1]],.0027)
    if kind in {'turtle','puffer','hoodie','bomber'} and item!='C041':
        high={'turtle':.049,'puffer':.038,'hoodie':.027,'polo':.012,'bomber':.014}[kind]
        rows=[]
        neck=m.b['Neck']
        for t in np.linspace(0,1,15):
            z=neck.z+(-.043+t*(.043+high))*h
            rx=(.073-.016*t + (.0016*sin(t*PI*8) if kind=='turtle' else 0))*w
            rows.append([V((neck.x+rx*cos(a),neck.y+(.066-.013*t)*d*sin(a),z+(.008 if kind=='polo' else .004)*sin(a))) for a in np.arange(48)*TAU/48])
        detail.surface(trim,rows)
        detail.piping(trim,rows[-1],.0021,closed=True)
    if kind=='polo':
        for sign in (-1,1):
            collar=[]
            for t in np.linspace(0,1,18):
                width=.017*(1-t)+.001
                cx=x+sign*(.018+.052*t)*w
                cz=(1.426+.037*t)*h
                collar.append([front(tree,cx,cz+q*width,.0042) for q in (-1,0,1)])
            detail.surface(trim,collar,loop=False)
        coords=[(x,(1.405-t*.067)*h) for t in np.linspace(0,1,12)]
        sew_front(detail,tree,trim,coords,.007)
        for xx,zz in coords[::5]:
            detail.sphere(button,front(tree,xx,zz,.0045),(.003,.002,.003),6)
    if item=='C040':
        piping=flat('Reflective running seams','d1cbd8',.46,.18)
        for sign in (-1,1):
            line=[front(tree,m.x+sign*(.065+.073*t)*w,(1.432-.174*t)*h,.0022) for t in np.linspace(0,1,32)]
            detail.piping(piping,line,.0016)
    if kind=='hoodie' or item=='C041':
        neck=m.b['Neck']
        rows=[]
        for t in np.linspace(0,1,22):
            wid=(.04+.086*sin(t*PI*.83))*w
            cy=neck.y+.078*d
            rows.append([V((neck.x+wid*cos(a),cy+(.03+.038*sin(t*PI))*sin(a),
                            neck.z+(-.156+.181*t+.023*sin(a)) *h)) for a in np.arange(48)*TAU/48])
        detail.surface(trim,rows,cap=True)
        for sign in [-1,1]:
            pts=[front(tree,x+sign*(.036+.009*sin(t*PI))*w,(1.427-.147*t)*h,.006) for t in np.linspace(0,1,23)]
            detail.piping(flat('Natural drawcord','d3c8ae'),pts,.0024)
            detail.piping(m.steel,[pts[-1],pts[-1]+V((0,0,-.010))],.0026)
    detail.flush()
    return obj
def tailor_cuffs(obj,m,kind):
    """Replace the donor's torn, overlapping ankle topology with sewn tubes."""
    bm=bmesh.new()
    bm.from_mesh(obj.data)
    cut=.224*m.h
    bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),
                           plane_co=(0,0,cut),plane_no=(0,0,1),clear_inner=True,dist=1e-6)
    uv=bm.loops.layers.uv.active
    boundary=[e for e in bm.edges if e.is_boundary and all(abs(v.co.z-cut)<.00005 for v in e.verts)]
    endpoints={v for e in boundary for v in e.verts}
    centers={side:m.leg(side,cut) for side in ('Left','Right')}
    sides={v:min(centers,key=lambda s:(v.co-centers[s]).length) for v in endpoints}
    # The centre of the actual trouser section accounts for each different stance.
    for side in centers:
        vs=[v.co for v in endpoints if sides[v]==side]
        if vs:
            centers[side]=sum(vs,V((0,0,0)))/len(vs)
    links=[]
    for edge in boundary:
        loop=edge.link_loops[0]
        a,b=loop.vert,loop.link_loop_next.vert
        links.append((a,b,loop[uv].uv.copy(),loop.link_loop_next[uv].uv.copy()))
    previous={v:v for v in endpoints}
    rows=[(.05,0),(.19,0),(.38,0),(.60,0),(.78,0),(.92,0),(1,0),(1,-.0025),(.964,-.004)]
    previous_t=0
    for t,hem_return in rows:
        current={}
        for v in endpoints:
            side=sides[v]
            cp=centers[side]
            foot=m.b[side+'Foot']
            phi=math.atan2((v.co.y-cp.y)/.076,(v.co.x-cp.x)/.067)
            hem_z={'wide':.122,'denim':.103,'cargo':.119,'leggings':.142}[kind]*m.h
            fold=(.0027*cos(5*phi+t*1.8)+.0016*sin(3*phi-t*2))*t
            rx={'wide':.077,'denim':.067,'cargo':.058,'leggings':.038}[kind]*m.w+fold+hem_return
            ry={'wide':.080,'denim':.071,'cargo':.061,'leggings':.043}[kind]*m.d+fold+hem_return
            end=V((foot.x+rx*cos(phi),foot.y-.005+ry*sin(phi),
                   hem_z+.0027*cos(2*phi+.4)+.0016*sin(3*phi)))
            p=v.co.lerp(end,t)
            current[v]=bm.verts.new(p)
        for a,b,uva,uvb in links:
            face=bm.faces.new([previous[b],previous[a],current[a],current[b]])
            face.smooth=True
            for loop,base,depth in zip(face.loops,[uvb,uva,uva,uvb],[previous_t,previous_t,t,t]):
                # Stay on the cloth in the licensed atlas and continue the grain.
                loop[uv].uv=base+V((0,-.021*depth))
        previous=current
        previous_t=t
    bm.normal_update()
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def sew_cargo_patch(detail,m,tree,side,material,thread):
    sign=1 if side=='Left' else -1
    def panel(top,height,clearance):
        rows=[]
        for t in np.linspace(0,1,14):
            row=[]
            for u in np.linspace(-1,1,13):
                z=(top-height*t-.006*t**4*u*u)*m.h
                center=m.leg(side,z)
                a=-.54+u*.55
                direction=V((sign*cos(a),sin(a),0))
                hit,_,_,_=tree.ray_cast(center,direction,.155)
                if hit is None:
                    hit=center+direction*.063
                row.append(hit+direction*(clearance+.0014*(1-u*u)*sin(PI*t)))
            rows.append(row)
        detail.surface(material,rows,loop=False)
        return rows
    rows=panel(.74,.104,.0028)
    for points in ([r[0] for r in rows],rows[-1],[r[-1] for r in rows]):
        detail.piping(thread,points,.0011)
    flap=panel(.743,.027,.0051)
    detail.piping(thread,flap[-1],.0012)


def fit_block(m):
    # Measure the torso from inside out, avoiding the sleeves on the outer rays.
    center=m.b['Hips'].lerp(m.b['Spine1'],.59)
    m.waist_z=center.z
    m.waist_center=V((center.x,center.y,0))
    tree=ray_surface(m.seeds['Top_tee'])
    angles=np.arange(160)*TAU/160
    radii=[]
    for a in angles:
        direction=V((cos(a),sin(a),0))
        hit,_,_,_=tree.ray_cast(center,direction,.36)
        radii.append((hit-center).length if hit is not None else np.nan)
    valid=np.flatnonzero(np.isfinite(radii))
    if len(valid)<100:
        raise ValueError('Insufficient closed torso section for '+m.name)
    radius=np.interp(range(160),valid,np.array(radii)[valid],period=160)
    smooth=sum(weight*np.roll(radius,i) for i,weight in enumerate([1,2,3,2,1],-2))/9
    m.block_radius=np.clip(smooth*.97,.070,.205)+.003
    m.block_angles=angles


def block_radius(m,angle):
    return float(np.interp(angle,m.block_angles,m.block_radius,period=TAU))


def radial(tree,center,angle,z,estimate,margin=0):
    r=V((cos(angle),sin(angle),0))
    c=V((center[0],center[1],z))
    p,_,_,_=tree.ray_cast(c+r*.5,-r,.55)
    return (p+r*margin) if p else (c+r*(estimate+margin))


def make_bottom(m,item,kind,color):
    w,d,h=m.w,m.d,m.h
    detail=Sewing('bottom',item)
    facing=flat('Waistband '+item,color,.72)
    center=(m.waist_center.x,m.waist_center.y)
    if kind in {'pleat','maxi'}:
        high=m.waist_z
        low=(.24 if kind=='maxi' else .63)*h
        skirt=flat('Textile_'+item,color,.72)
        rows=[]
        for t in np.linspace(0,1,49):
            zz=high+(low-high)*t
            row=[]
            for a in np.arange(160)*TAU/160:
                fold=sin(18*a+.24*t)+.34*sin(36*a+.48*t)
                belt=block_radius(m,a)
                ease=min(1,t/.19)
                # Open the pleats gradually below the sewn hip yoke.
                hip=.034*ease*ease*(3-2*ease)
                drape=(.077 if kind=='maxi' else .064)*t**1.28
                radius=belt+hip+drape+(.0007+.009*min(1,t/.25))*fold
                vertical=zz+.004*t**3*sin(a*5)+.0025*t*t*fold
                row.append(V((center[0]+radius*cos(a)-.012*t,
                              center[1]+radius*sin(a)-.007*t,vertical)))
            rows.append(row)
        detail.surface(skirt,rows[::-1])
        detail.piping(facing,rows[-1],.0015,closed=True)
        rim=rows[0]
        upper=[V((p.x+.0009*cos(a),p.y+.0009*sin(a),p.z+.001)) for p,a in zip(rim,m.block_angles)]
        lower=[V((p.x+.001*cos(a),p.y+.001*sin(a),p.z)) for p,a in zip(rows[2],m.block_angles)]
        detail.surface(facing,[lower,upper])
        rim=upper
        waistband_return(detail,facing,rim,center)
        detail.flush()
        return
    obj=m.copy('Trousers','bottom',item)
    weld_subdivide(obj,1)
    mat=cloth_material(obj.data.materials[0],'Textile_'+item,color,.78 if kind=='denim' else .69)
    assign(obj,mat)
    old_waist=max(v.co.z for v in obj.data.vertices)
    for v in obj.data.vertices:
        p=v.co
        # Select the nearest leg centre at this height, independent of stance.
        bases=[m.leg(s,p.z) for s in ('Left','Right')]
        c=min(bases,key=lambda b:(b.x-p.x)**2+(b.y-p.y)**2)
        t=max(0,min(1,(.76*h-p.z)/(.66*h)))
        gain={'wide':.37,'denim':.105,'cargo':.235,'leggings':-.29}[kind]*t**.7
        if kind=='cargo':
            gain-=.33*max(0,1-abs(p.z/h-.093)/.08)
        a=math.atan2(p.y-c.y,p.x-c.x)
        ripple=.0025*t*sin(a*7+p.z*11)
        p.x=c.x+(p.x-c.x)*(1+gain)+cos(a)*ripple
        p.y=c.y+(p.y-c.y)*(1+gain)+sin(a)*ripple
        if kind=='wide':
            p.z+=.064*h*t**3
        if kind=='cargo':
            p.z+=.031*h*t**3
        blend=float(np.clip((p.z-old_waist+.15*h)/(.134*h),0,1))
        blend*=blend*(3-2*blend)
        if blend:
            direction=V((p.x-center[0],p.y-center[1],0))
            r=direction.length
            if r>.04:
                angle=math.atan2(direction.y,direction.x)
                fitted=block_radius(m,angle)+.009+max(0,old_waist-p.z)*.16
                shift=direction*(blend*(fitted/r-1))
                p.x+=shift.x
                p.y+=shift.y
            p.z+=blend*(m.waist_z-.036*h-old_waist)
    obj.data.update()
    tailor_cuffs(obj,m,kind)
    tree=ray_surface(obj)
    waist=max(v.co.z for v in obj.data.vertices)
    rows=[]
    for t in np.linspace(0,1,11):
        z=waist-.035*h+t*.071*h
        sample=min(waist-.012*h,z)
        row=[radial(tree,center,a,sample,.15,.002) for a in np.arange(80)*TAU/80]
        for j,p in enumerate(row):
            p.z=z
            if kind=='leggings':
                a=j*TAU/80
                ease=.012+.18*max(0,waist-z)
                taper=np.clip((waist+.036*h-z)/(.036*h),0,1)
                radius=block_radius(m,a)+.0015+ease*taper
                p.x=center[0]+radius*cos(a)
                p.y=center[1]+radius*sin(a)
                continue
            # Slight taper towards the top of a tailored high waistband.
            if z>sample:
                a=j*TAU/80
                t=min(1,(z-sample)/(.047*h))
                p.x=lerp(p.x,center[0]+block_radius(m,a)*cos(a),t)
                p.y=lerp(p.y,center[1]+block_radius(m,a)*sin(a),t)
        rows.append(row)
    detail.surface(facing,rows)
    # The inner fly facing spans the join between the waistband and the
    # slightly curved top edge of the original trouser front.
    underlap=[]
    for dz,inset in [(0,.0015),(-.012,.0035),(-.026,.0090)]:
        ring=[]
        for p in rows[0]:
            direction=V((p.x-center[0],p.y-center[1],0)).normalized()
            ring.append(p-direction*inset*m.w+V((0,0,dz*m.h)))
        underlap.append(ring)
    detail.surface(facing,underlap[::-1])
    waistband_return(detail,facing,rows[-1],center)
    detail.piping(facing,rows[-1],.0015,closed=True)
    if kind=='leggings':
        # A broad integrated yoga waistband has neither belt loops nor a fly.
        for side in ('Left','Right'):
            points=[]
            sign=1 if side=='Left' else -1
            for z in np.linspace(.157*h,.86*h,75):
                origin=m.leg(side,z)+V((sign*.27,-.005,0))
                hit,_,_,_=tree.ray_cast(origin,V((-sign,0,0)),.5)
                if hit is not None:
                    points.append(hit+V((sign*.0008,0,0)))
            if len(points)>1:
                detail.piping(flat('Flatlock yoga seam','838a91',.83),points,.0013)
        detail.flush()
        return
    stitch=flat('Denim topstitch' if kind=='denim' else 'Thread '+item,'b89b69' if kind=='denim' else color,.83)
    for a in [-2.28,-.88,.87,2.20]:
        ix=round(a/TAU*80)%80
        strips=[]
        for j in range(1,10):
            c=rows[j][ix]+V((.003*cos(a),.003*sin(a),0))
            strips.append([c+V((-sin(a),cos(a),0))*v for v in [-.0042,.0042]])
        detail.surface(facing,strips,loop=False)
    b=rows[-4][60]
    detail.sphere(m.gold if kind=='denim' else m.steel,b+V((0,-.003,0)),(.0048,.002,.0048),7)
    for sign in [-1,1]:
        pts=[front(tree,center[0]+sign*(.058+.067*t)*w,(.935-.083*t)*h,.0025) for t in np.linspace(0,1,17)]
        detail.piping(stitch,pts,.0013)
        if kind=='cargo':
            sew_cargo_patch(detail,m,tree,'Left' if sign>0 else 'Right',facing,stitch)
    detail.flush()


class Foot:
    def __init__(self,m,side):
        self.m=m
        b=m.b[side+'Foot']
        toe=m.b[side+'ToeBase']
        forward=V((toe.x-b.x,toe.y-b.y,0)).normalized()
        self.f=forward
        self.s=V((-forward.y,forward.x,0))
        self.O=V((b.x,b.y,0))
        self.K=min(1.19,max(.90,(toe-b).length/.155))
        self.outside=1 if side=='Left' else -1

    def at(self,lateral,longitudinal,z):
        return self.O+self.s*(lateral*self.K)+self.f*(longitudinal*self.K)+V((0,0,z*self.K))

    def outline(self,kind,n=72):
        pointed=kind=='pump'
        rows=[(-.061,.006),(-.053,.029),(-.025,.039),(.028,.037),(.073,.040),(.112,.050),
              (.145,.049),(.170,.040 if not pointed else .035),(.19,.025 if not pointed else .024),
              (.205 if not pointed else .233,.004)]
        if kind=='sandal':
            rows=rows[:7]+[(.170,.047),(.190,.038),(.203,.026),(.211,.012),(.215,.003)]
        pts=[]
        for a in np.arange(n)*TAU/n:
            u=(1-cos(a))*.5
            t=lerp(rows[0][0],rows[-1][0],u)
            weight=(1 if sin(a)>=0 else -1)
            rx=profile(rows,t)[0]
            # The toe box follows the first metatarsal on the medial side.
            x=weight*rx-.008*self.outside*u**2
            pts.append((x,t))
        return pts


def make_shoes(m,item,kind,color):
    detail=Sewing('shoes',item)
    leather=flat('Upper_'+item,color,.58 if kind in {'slipper','runner','chunky'} else .4)
    elastic=flat('Gusset_'+item,{'C028':'ad8386','boots':'775146'}.get(item,color),.82)
    rubber=flat('EVA outsole','d1cdc2',.79) if kind in {'chunky','runner','slipper','sandal'} else flat('Stacked leather sole','443b37',.61)
    edge=flat('Welt '+item,{'chelsea':'916f66','pump':'ab9480','loafer':'534842'}.get(kind,'bdbaaf'),.60)
    lining=flat('Lining '+item,{'C028':'835d5e','boots':'60453d'}.get(item,'867b71'),.75)
    lace=flat('Woven cotton laces','e3e0d6',.84)
    for side in ('Left','Right'):
        ft=Foot(m,side)
        soleh={'pump':.010,'loafer':.015,'sandal':.013,'chelsea':.022,'runner':.030,'chunky':.040,'slipper':.022}[kind]
        outline=ft.outline(kind)
        dress=DressLast(kind,ft.outside,soleh) if kind in {'pump','loafer'} else None
        if dress:
            outline=[]
            for a in np.linspace(0,TAU,144,endpoint=False):
                y=lerp(dress.heel,dress.end,(1-cos(a))*.5)
                cx,w,_,_=dress.section(y)
                outline.append((cx+np.sign(sin(a))*w,y))
        sole_rows=[]
        for t in np.linspace(0,1,7):
            row=[]
            for x,y in outline:
                toe=max(0,(y-.14)/.075)
                lift=(.031*max(0,1-(y+.045)/.15) if kind=='pump' else .008*toe**2)
                if dress:
                    lift=dress.floor(y)-soleh-.002
                row.append(ft.at(x*(1+.035*sin(PI*t)),y,.002+lift+t*soleh))
            sole_rows.append(row)
        detail.surface(rubber,sole_rows,cap=True)
        detail.piping(edge,sole_rows[-1],.0018,closed=True)
        if kind=='pump':
            heelrows=[]
            for z,rx,ry,cy in [(0,.010,.010,-.027),(.005,.010,.010,-.028),(.029,.014,.017,-.027),(.043,.022,.026,-.025)]:
                heelrows.append([ft.at(rx*cos(a),cy+ry*sin(a),z) for a in np.arange(24)*TAU/24])
            detail.surface(leather,heelrows,cap=True)
        nail=flat('Dermis nail '+m.name,{'mei':'c39984','aisha':'936c59','kenji':'b78f79'}[m.name],.46)
        foot=lower_foot(detail,ft,side,kind,soleh,nail,finish_mesh)
        if dress:
            dress.panels(ft,detail,leather,lining,edge,flat('Dress shoe saddle stitch '+item,color,.76))
            if kind=='loafer':
                pts=[ft.at(x,.095,foot.floor(.095)+dress.section(.095)[2]*
                           max(0,1-((x-dress.section(.095)[0])/dress.section(.095)[1])**2)**.43+.001)
                     for x in np.linspace(-.036,.036,26)]
                detail.piping(edge,pts,.0035)
            continue
        if kind=='sandal':
            for longitudinal,width,incline in [(.132,.015,.009),(.090,.014,-.018),(.054,.010,.011)]:
                rows=[]
                for a in np.linspace(-.7,PI+.7,55):
                    row=[]
                    for dj in np.linspace(-1,1,9):
                        y=longitudinal+incline*cos(a)+width*dj
                        row.append(foot.strap(y,a))
                    rows.append(row)
                detail.surface(leather,rows,loop=False)
                detail.piping(edge,[r[0] for r in rows],.0011)
                detail.piping(edge,[r[-1] for r in rows],.0011)
            continue
        if kind=='slipper':
            # High-pile mule vamp, open at the heel.
            rows=[]
            for t in np.linspace(0,1,27):
                y=.044+.163*t
                width=profile([(.044,.041),(.12,.051),(.15,.049),(.18,.044),(.196,.030),(.207,.003)],y)[0]
                high=.059*(1-t)**.58+.008
                rows.append([ft.at(width*cos(a)-.007*ft.outside*t,y,foot.floor(y)+.001+high*sin(a)**.8) for a in np.linspace(0,PI,35)])
            detail.surface(leather,rows,loop=False)
            detail.surface(leather,[rows[-1],[ft.at(-.007*ft.outside,.207,foot.floor(.207))]*len(rows[-1])],loop=False)
            detail.piping(leather,rows[0],.006)
            continue
        isboot=kind=='chelsea'
        rows=[]
        for t in np.linspace(0,1,28):
            row=[]
            for x,y in outline:
                collar_y=(y+.061)/.266
                topy=lerp(-.046,.050,collar_y)
                topx=x*(.74 if isboot else .79)
                high=(.170 if isboot else .096)+(.013 if isboot else .008)*cos(collar_y*TAU)
                # Delayed forward contraction preserves a shaped toe and instep.
                u=t**(2.7 if isboot else 1.75)
                if isboot:
                    u=min(1,t/.69)**2.2
                xx=lerp(x,topx,u)+.002*sin(PI*t)*cos(14*y)
                yy=lerp(y,topy,u)
                if isboot and t>.69:
                    xx*=1+.1*(t-.69)/.31
                zz=soleh+(high-soleh)*t
                zz-=(.040 if isboot else .021)*max(0,(y-.06)/.15)*sin(t*PI)
                row.append(ft.at(xx,yy,zz))
            rows.append(row)
        detail.surface(leather,rows)
        if kind in {'runner','chunky'}:
            overlay=flat('Suede panels '+item,'889891' if kind=='runner' else 'bcb7a7',.87)
            stripe=flat('Foxing stripe '+item,'455e59',.79)
            detail.piping(stripe,sole_rows[-3],.0016,closed=True)
            # Cut and topstitch heel and toe overlays on the shaped upper.
            for toe in (False,True):
                patch=[]
                for j,row in enumerate(rows[:15]):
                    patch_row=[]
                    for k,(xx,yy) in enumerate(outline):
                        level=(.141+.026*j/14 if toe else -.010-.021*j/14)
                        if (yy>=level if toe else yy<=level):
                            patch_row.append(k)
                    if j==0:
                        if not toe:
                            patch_row.sort(key=lambda k:(k+len(outline)//2)%len(outline))
                        columns=patch_row
                    # Constant vertex count; the curved leading edge follows the toe.
                    if not toe:
                        patch_row.sort(key=lambda k:(k+len(outline)//2)%len(outline))
                    if len(patch_row)>1:
                        line=[]
                        for q in np.linspace(0,len(patch_row)-1,len(columns)):
                            lo=int(q);hi=min(lo+1,len(patch_row)-1)
                            p=row[patch_row[lo]].lerp(row[patch_row[hi]],q-lo)
                            direction=(p-ft.at(0,.055,.017)).normalized()
                            line.append(p+direction*.0012)
                        patch.append(line)
                if patch:
                    detail.surface(overlay,patch,loop=False)
                    detail.piping(lace,patch[-1],.00068)
        detail.piping(lining,rows[-1],.0024,closed=True)
        if isboot:
            for s in (-1,1):
                # Elastic Chelsea gores sit on the actual lateral shaft.
                verts=[]
                for t in np.linspace(0,1,14):
                    verts.append([ft.at(s*(.0355+.0026*t),.001+.019*q*(.48+.52*t),.091+.078*t-.006*q*q)
                                  for q in np.linspace(-1,1,9)])
                detail.surface(elastic,verts,loop=False)
                detail.piping(edge,[r[0] for r in verts],.0011)
                detail.piping(edge,[r[-1] for r in verts],.0011)
            loop=[ft.at(.004*cos(a),-.045-.003*sin(a),.172+.013*sin(a)) for a in np.arange(24)*TAU/24]
            detail.piping(edge,loop,.0032,closed=True)
        if kind in {'runner','chunky'}:
            # Surface hits place eyelets, laces and overlays above the shoe vamp.
            def shoe_top(x,y):
                closest=min((p for row in rows for p in row),
                            key=lambda p:(ft.at(x,y,0).x-p.x)**2+(ft.at(x,y,0).y-p.y)**2-.000018*p.z)
                return closest.z/ft.K
            for j in range(5):
                cy=.046+j*.011
                ends=[ft.at(s*.025,cy,shoe_top(s*.025,cy)+.002) for s in [-1,1]]
                for s,anchor in zip([-1,1],ends):
                    detail.sphere(edge,anchor,(.0045,.0045,.002),5,10)
                    y2=cy+.01
                    pts=[]
                    for t in np.linspace(0,1,13):
                        xx=lerp(s*.025,-s*.025,t)
                        yy=lerp(cy,y2,t)
                        pts.append(ft.at(xx,yy,shoe_top(xx,yy)+.003+.0015*sin(t*PI)))
                    detail.piping(lace,pts,.0019,6)
            if kind=='runner':
                for sign in [-1,1]:
                    for j in [-1,1]:
                        ix=(int(len(outline)*(.27 if sign>0 else .73))+j*2)%len(outline)
                        detail.piping(edge,[r[(ix+i//4)%len(outline)] for i,r in enumerate(rows[5:21])],.0025)
    detail.flush()
def make_accessories(m):
    left,right=m.b['LeftEye'],m.b['RightEye']
    eye=(left+right)*.5
    u=(left-right).normalized()
    q=V((u.y,-u.x,0)).normalized()
    up=u.cross(-q).normalized()
    eye_span=(left-right).length
    def local(x,forward,z):
        return eye+u*x+q*forward+up*z
    head_tree=ray_surface(m.seeds['Body'])
    ears=[]
    for sign in [-1,1]:
        approximate=local(sign*.10,-.056,-.039)
        p,_,_,_=head_tree.ray_cast(approximate,-u*sign,.065)
        ears.append((p+u*sign*.003) if p is not None else local(sign*.071,-.056,-.039))
    for kind in ('pearl','hoop','drop'):
        s=Sewing('ear',kind)
        for sign,ear in zip([-1,1],ears):
            s.sphere(m.gold,ear,(.0037,.0037,.0038),9)
            if kind=='pearl':
                s.piping(m.gold,[ear,ear-up*.009],.00105)
                s.sphere(flat('Verdigris freshwater pearl','829f89',.18,.32),ear-up*.014,(.0065,.0059,.0077),12,20)
                s.sphere(m.gold,ear-up*.008,(.0035,.0028,.0022),7)
            if kind=='hoop':
                points=[ear+u*(.0087*cos(a))+q*(.0033*cos(a))+up*((sin(a)-1)*.015) for a in np.arange(56)*TAU/56]
                s.piping(m.gold,points,.00125,10,closed=True)
            if kind=='drop':
                for j in range(2):
                    c=ear-up*(.006+j*.006)
                    s.piping(m.gold,[c+u*(.0025*cos(a))+up*(.004*sin(a)) for a in np.arange(22)*TAU/22],.00075,7,True)
                crystal=flat('Faceted amethyst','a89dbb',.16,.38)
                rows=[]
                for z,r in [(-.039,.0007),(-.035,.0050),(-.030,.0055),(-.020,.003),(-.017,.0009)]:
                    rows.append([ear+V((r*cos(a),r*.76*sin(a),z)) for a in np.arange(8)*TAU/8])
                s.surface(crystal,rows,cap=True)
        s.flush()
    for kind in ('wire','amber'):
        s=Sewing('eyes',kind)
        mat=m.gold if kind=='wire' else flat('Polished tortoiseshell acetate','63442e',.23,.16)
        width=eye_span*.46
        centerx=eye_span*.52
        lens=flat('Amber optical lens','805c39',.15,.14)
        if kind=='amber':
            lens.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value=.82
        for sign in [-1,1]:
            def shape(a,scale=1):
                dx=width*cos(a)*scale
                dz=(.0175 if kind=='wire' else .020)*sin(a)*scale
                if kind=='amber':
                    dz+=.007*sign*dx/width*max(0,sin(a)+.25)
                fx=centerx*sign+dx
                return local(fx,.028-.011*(abs(fx)/(.065))**2,.001+dz)
            pts=[shape(a) for a in np.arange(64)*TAU/64]
            s.piping(mat,pts,.00125 if kind=='wire' else .0026,10,True)
            if kind=='amber':
                s.surface(lens,[[shape(a,t)+q*.0008*sin(t*PI) for a in np.arange(64)*TAU/64] for t in np.linspace(.002,.98,9)])
            outer=local(sign*(centerx+width),.017,.004)
            ear=ears[1 if sign>0 else 0]
            s.piping(mat,[outer,local(sign*.066,.010,.006),local(sign*.071,-.020,.006),
                          ear+up*.034,ear+up*.025-q*.009],.0014 if kind=='wire' else .0025)
        s.piping(mat,[local((t-.5)*2*(centerx-width),.031+.003*sin(PI*t),.002+.0043*sin(PI*t)) for t in np.linspace(0,1,17)],.0013)
        s.flush()
    neck=m.b['Neck']
    for kind in ('silk','tie','scarf'):
        mat=flat('Silk twill '+kind,{'silk':'416755','tie':'833d52','scarf':'485974'}[kind],.38 if kind!='scarf' else .77)
        accent=flat('Jacquard border '+kind,{'silk':'d3bd89','tie':'c3927d','scarf':'b69d80'}[kind],.54)
        s=Sewing('neck',kind)
        rows=[]
        for t in np.linspace(0,1,17):
            row=[]
            for a in np.arange(72)*TAU/72:
                rx=(.073+.010*(1-t)+.0014*sin(3*PI*t+a))*m.w
                ry=(.070+.011*(1-t)+.0023*sin(3*PI*t+a))*m.d
                if kind=='tie':
                    rx*=.73
                    ry*=.76
                z=neck.z+(-.040+.022*t+.012*sin(a))*m.h if kind=='tie' else neck.z+(-.025+.036*t+.012*sin(a)+.010*cos(a))*m.h
                row.append(V((neck.x+rx*cos(a),neck.y+ry*sin(a),z)))
            rows.append(row)
        s.surface(mat,rows)
        s.piping(accent,rows[2],.00095,7,True)
        s.piping(mat,rows[-1],.0015,7,True)
        lengths=[.119,.084] if kind=='silk' else ([.275,.190] if kind=='scarf' else [.290])
        for j,length in enumerate(lengths):
            startx=neck.x+(-.051 if kind=='silk' else .012 if kind=='scarf' else -.002)*m.w
            startz=neck.z-(.065 if kind=='tie' else .029)*m.h
            rows=[]
            for t in np.linspace(0,1,33):
                drift=({'silk':-.047 if j==0 else .028,'tie':.009,'scarf':.060 if j==0 else -.035}[kind])*t*m.w
                x=startx+drift+.009*sin(t*PI*1.5)
                z=startz-length*t*m.h
                width={'silk':.020,'scarf':.030,'tie':.021}[kind]*m.w
                width*=.43+.57*min(1,t/.22) if kind=='silk' else .49+.51*t
                if kind in {'silk','tie'}:
                    width*=min(1,max(.025,(1-t)/(.11 if kind=='tie' else .24)))
                row=[]
                for v in np.linspace(-1,1,9):
                    p=front(m.neck_tree,x+v*width,z+.003*v,m.d*(.011+.004*j+.003*cos(v*PI)+.002*sin(3*PI*t+v)))
                    row.append(p)
                rows.append(row)
            s.surface(mat,rows,loop=False)
            s.piping(accent,[r[1] for r in rows],.0009,6)
            if kind!='silk':
                for k in range(4,30,5):
                    points=[rows[min(32,k+i//3)][i]+V((0,-.001,0)) for i in range(9)]
                    s.piping(accent,points,.00105,6)
            knot=rows[1][4]-V((0,.002,0))
            if kind=='tie':
                knotrows=[]
                for dz,rx in [(-.012,.006),(-.007,.009),(.004,.014),(.011,.011)]:
                    knotrows.append([knot+V((rx*cos(a),.006*sin(a),dz)) for a in np.arange(16)*TAU/16])
                s.surface(mat,knotrows,cap=True)
            else:
                s.sphere(mat,knot,(.012,.009,.012),9)
        s.flush()
    # Preserve the source strand alpha and UVs when dressing a second, longer silhouette.
    wave=m.copy('Hair','hair','wave')
    for v in wave.data.vertices:
        p=v.co
        delta=p-eye
        side=delta.dot(u)
        depth=delta.dot(q)
        below=max(0,min(1,(-delta.z+.033)/.115))
        outer=max(0,min(1,(abs(side)-.031)/.042))
        back=max(0,min(1,(-depth+.034)/.078))
        t=below*max(outer,back)
        p+=u*(.007*sin(t*10+side*49)*t)+q*(.015*sin(t*7+side*49)*t)-up*(.090*t)
    return eye,ears


def framing(m,eye,ears):
    def gl(v):
        return [round(float(v[0]),5),round(float(v[2]),5),round(float(-v[1]),5)]
    top=max(v.co.z for v in m.seeds['Hair'].data.vertices)
    ankle=(m.b['LeftFoot']+m.b['RightFoot'])*.5
    return {'height':round(top,4),'eye':gl(eye),'ears':[gl(v) for v in ears],'ear':gl(ears[1]),
            'hand':gl(m.b['LeftHand'].lerp(m.b['LeftHandMiddle1'],.75)),'feet':gl(ankle+V((0,-.036,-.033))),
            'neck':gl(m.b['Neck']+V((0,-.060,-.034))),'fabric':gl(m.b['Spine2']+V((0,-.090,-.021))),
            'full':gl(V((m.b['Hips'].x,0,top*.49))),'bottom':gl(m.b['Hips']+V((0,-.065,-.27)))}


def confirm_export_colors(target):
    # Blender's exporter does not consistently reduce a multiply node to a
    # glTF baseColorFactor when a second UV set or COLOR_0 is also present.
    # Preserve the atlas, normal and roughness while making the factor explicit.
    data=target.read_bytes()
    length=struct.unpack_from('<I',data,12)[0]
    document=json.loads(data[20:20+length])
    dyes={item:color for item,(_,color) in {**TOPS,**BOTTOMS}.items()}
    for material in document['materials']:
        if material['name'].startswith('Textile_'):
            item=material['name'][8:]
            material['pbrMetallicRoughness']['baseColorFactor']=([1,1,1,1] if item in PRINTS else list(srgb(dyes[item])))
    payload=json.dumps(document,separators=(',',':'),ensure_ascii=False).encode('utf-8')
    payload+=b' '*(-len(payload)%4)
    binary=data[20+length:]
    target.write_bytes(struct.pack('<4sIII4s',b'glTF',2,20+len(payload)+len(binary),len(payload),b'JSON')+payload+binary)


def build(name,args):
    seeds,bones=make_source(args.source/(name+'.glb'))
    model=Model(seeds,bones,name)
    model.sock_toe=flat('Hosiery toe pocket','efe9da',.93)
    fit_block(model)
    skin_foundation(model)
    for item,(kind,color) in BOTTOMS.items():
        make_bottom(model,item,kind,color)
    measure_waists(model)
    for item,(kind,color) in TOPS.items():
        o=make_top(model,item,kind,color)
        if item=='C004':
            model.neck_tree=ray_surface(o)
    for item,(kind,color) in SHOES.items():
        make_shoes(model,item,kind,color)
    sys.path.insert(0,str(Path(__file__).resolve().parent))
    from atelier_leather import finish_boots
    finish_boots(model,Foot,Sewing,flat)
    apply_prints(model)
    eye,ears=make_accessories(model)
    add_accessories(model,Sewing,flat,ray_surface)
    frame=framing(model,eye,ears)
    for o in seeds.values():
        bpy.data.objects.remove(o,do_unlink=True)
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    target=args.output/(name+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',export_extras=True,
                              export_animations=False,export_skins=False,export_morph=False,
                              export_image_format='WEBP',export_image_quality=86,export_tangents=False,
                              export_vertex_color='MATERIAL',export_cameras=False,export_lights=False)
    confirm_export_colors(target)
    if args.blend:
        scene=bpy.context.scene
        looks={'mei':('Top | C018','Bottom | C006','Shoes | C025','Ear | pearl'),
               'aisha':('Top | C003','Bottom | C006','Shoes | C026','Ear | hoop','Eyes | wire'),
               'kenji':('Top | C013','Bottom | C012','Shoes | C025','Eyes | wire','Neck | tie')}
        active={'Base | face','Base | hair','Skin | tee' if name=='mei' else 'Skin | shirt',*looks[name]}
        for coll in list(scene.collection.children):
            visible=coll.name in active
            coll.hide_viewport=coll.hide_render=not visible
        for scr in bpy.data.screens:
            for area in scr.areas:
                if area.type=='VIEW_3D':
                    from mathutils import Quaternion
                    space=area.spaces.active
                    space.region_3d.view_rotation=Quaternion((1,0,0),PI/2)
                    space.region_3d.view_perspective='ORTHO'
                    space.region_3d.view_distance=2.55
                    space.region_3d.view_location=V((0,0,.88))
                    space.shading.type='MATERIAL'
                    space.overlay.show_overlays=False
        args.blend.parent.mkdir(parents=True,exist_ok=True)
        bpy.context.preferences.filepaths.save_version=0
        blend=args.blend if name=='mei' else args.blend.with_stem(args.blend.stem+'-'+name)
        bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)
    print('FITTED',name, target.stat().st_size,frame,flush=True)
    return frame


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source',type=Path,required=True)
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--blend',type=Path)
    parser.add_argument('--models',nargs='+',default=['mei','aisha','kenji'])
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    args.output.mkdir(parents=True,exist_ok=True)
    camera=args.output/'framing.json'
    frames=json.loads(camera.read_text('utf-8')) if camera.exists() else {}
    for name in args.models:
        frames[name]=build(name,args)
        camera.write_text(json.dumps(frames,ensure_ascii=False,indent=2)+'\n','utf-8')


if __name__=='__main__':
    main()
