"""Anatomical lasts sampled from smooth volumes, in the shoe's local metres."""
import math
import numpy as np
import bpy
import bmesh
from atelier_dress_shoes import DressLast
from mathutils import Vector


def calf_ring(model, side, z, angles):
    ankle = model.b[side+'Foot']
    hip = model.b[side+'UpLeg']
    t = (z-ankle.z)/(hip.z-ankle.z)
    knots = [0, .065, .18, .32, .41, .51, .58, .76]
    rx = np.interp(t, knots, [.026,.030,.037,.050,.052,.045,.051,.060])*model.w
    ry = np.interp(t, knots, [.029,.033,.041,.053,.053,.048,.053,.065])*model.d
    c = model.leg(side,z)
    return [Vector((c.x+rx*math.cos(a),c.y+ry*math.sin(a)+.004*math.sin(math.pi*t*2),z)) for a in angles]


def unite(a,b,k):
    return np.minimum(a,b)-np.maximum(k-np.abs(a-b),0)**2/(4*k)


def isosurface(field, axes):
    # Surface nets place one vertex in each boundary cell. Quads are shared
    # across the heel, arch, toe webs and shank, including their junctions.
    dims=np.array(field.shape)-1
    offsets=np.array([[i,j,k] for i in range(2) for j in range(2) for k in range(2)])
    values=[field[tuple(slice(int(a),int(a+b)) for a,b in zip(o,dims))] for o in offsets]
    active=(np.minimum.reduce(values)<0)&(np.maximum.reduce(values)>=0)
    cells=np.argwhere(active)
    corners=np.stack([v[active] for v in values],axis=1)
    points=np.zeros((len(cells),3))
    counts=np.zeros(len(cells))
    for i,a in enumerate(offsets):
        for j in range(i+1,8):
            b=offsets[j]
            if np.abs(b-a).sum()!=1:
                continue
            changed=(corners[:,i]<0)!=(corners[:,j]<0)
            t=corners[changed,i]/(corners[changed,i]-corners[changed,j])
            points[changed]+=a+t[:,None]*(b-a)
            counts[changed]+=1
    step=np.array([a[1]-a[0] for a in axes])
    verts=(cells+points/counts[:,None])*step+np.array([a[0] for a in axes])
    ids=np.full(dims,-1,dtype=int)
    ids[active]=np.arange(len(verts))
    faces=[]
    for axis in range(3):
        j,k=(axis+1)%3,(axis+2)%3
        start=[slice(1,-1)]*3
        end=start.copy()
        end[axis]=slice(2,None)
        edge=field[tuple(start)]
        crossings=np.argwhere((edge<0)!=(field[tuple(end)]<0))
        c=crossings+1
        pair=np.eye(3,dtype=int)[[j,k]]
        face=np.stack([ids[tuple((c-o).T)] for o in [pair.sum(axis=0),pair[1],np.zeros(3,int),pair[0]]],axis=1)
        flip=edge[tuple(crossings.T)]>=0
        face[flip]=face[flip,::-1]
        faces.extend(face.tolist())
    return verts,faces


class FootVolume:
    def __init__(self,ft,side,kind,sole):
        self.ft=ft
        self.kind=kind
        self.sole=sole
        self.dress=DressLast(kind,ft.outside,sole) if kind in {'pump','loafer'} else None
        self.cut=.168*ft.m.h/ft.K
        self.step=.0024
        self.axes=[np.arange(lo,hi,self.step) for lo,hi in
                   [(-.071,.071),(-.073,.224),(-.008,self.cut+.012)]]
        x,y,z=np.ix_(*self.axes)
        self.field=self.distance(x,y,z,side)
        # Highest point per vertical ray, also used to lay the leather straps
        # and the nail plates on the exact same sculpt they are rendered with.
        inside=self.field<=0
        idx=inside.shape[2]-1-np.argmax(inside[:,:,::-1],axis=2)
        idx=idx.clip(0,inside.shape[2]-2)
        d0=np.take_along_axis(self.field,idx[:,:,None],axis=2)[:,:,0]
        d1=np.take_along_axis(self.field,(idx+1)[:,:,None],axis=2)[:,:,0]
        self.surface=np.where(inside.any(axis=2),self.axes[2][idx]+self.step*
                              np.clip(-d0/np.maximum(d1-d0,1e-9),0,1),self.floor(self.axes[1]))

    def floor(self,y):
        if self.dress:
            return self.dress.floor(y)
        pump=.031*np.clip(1-(y+.045)/.15,0,1) if self.kind=='pump' else 0
        return .002+self.sole+.008*np.maximum(0,(y-.14)/.075)**2+pump

    def top(self,x,y):
        coords=[np.clip((v-a[0])/self.step,0,len(a)-1.00001) for v,a in zip((x,y),self.axes)]
        i,j=[int(c) for c in coords]
        u,v=coords[0]-i,coords[1]-j
        return ((1-u)*(1-v)*self.surface[i,j]+u*(1-v)*self.surface[i+1,j]+
                (1-u)*v*self.surface[i,j+1]+u*v*self.surface[i+1,j+1])

    def strap(self,y,angle):
        floor=self.floor(y)
        mid=floor+.40*(self.top(0,y)-floor)
        ray=np.linspace(0,.16,91)
        x=-.002*self.ft.outside+ray*np.cos(angle)
        z=mid+ray*np.sin(angle)
        coords=[np.clip((v-a[0])/self.step,0,len(a)-1.00001)
                for v,a in zip((x,y,z),self.axes)]
        index=[np.asarray(c,dtype=int) for c in coords]
        frac=[c-i for c,i in zip(coords,index)]
        d=np.zeros_like(ray)
        for a,b,c in np.ndindex(2,2,2):
            weights=[v if o else 1-v for o,v in zip((a,b,c),frac)]
            d+=weights[0]*weights[1]*weights[2]*self.field[index[0]+a,index[1]+b,index[2]+c]
        hits=np.flatnonzero(d<=0)
        if not len(hits):
            return self.ft.at(x[0],y,mid)
        i=min(hits[-1],len(ray)-2)
        r=ray[i]-d[i]*(ray[i+1]-ray[i])/max(d[i+1]-d[i],1e-6)+.0032
        xx=-.002*self.ft.outside+r*np.cos(angle)
        zz=mid+r*np.sin(angle)
        descend=np.clip(-np.sin(angle)/.64,0,1)
        return self.ft.at(xx,y,zz*(1-descend)+(floor+.001)*descend)

    def distance(self,x,y,z,side):
        ft=self.ft
        # Upper shank matches the measured calf profile and stance on both sides.
        levels=np.linspace(.047,self.cut+.012,23)
        centers=[];radii=[]
        for h in levels:
            px,py=calf_ring(ft.m,side,h*ft.K,[0,math.pi/2])
            c=Vector((py.x,px.y,0))-ft.O
            centers.append([c.x/ft.K,c.y/ft.K])
            radii.append([(px.x-py.x)/ft.K,(py.y-px.y)/ft.K])
        def lerp_column(rows,index):
            return np.interp(z,levels,np.asarray(rows)[:,index])
        dx=x*ft.s.x+y*ft.f.x-lerp_column(centers,0)
        dy=x*ft.s.y+y*ft.f.y-lerp_column(centers,1)
        rx=lerp_column(radii,0); ry=lerp_column(radii,1)
        ankle=(np.sqrt((dx/rx)**2+(dy/ry)**2)-1)*np.minimum(rx,ry)
        ankle=np.maximum(ankle,.058-z)
        ankle=np.maximum(ankle,z-self.cut-.00065)
        if self.kind not in {'sandal','slipper','pump','loafer'}:
            return ankle+np.zeros_like(x+y)
        def oval(cx,cy,cz,rx,ry,rz,slope=0):
            # Normalized ellipsoid distance in metres for smooth tissue blends.
            return (np.sqrt(((x-cx)/rx)**2+((y-cy)/ry)**2+
                     ((z-cz-slope*(y-cy))/rz)**2)-1)*min(rx,ry,rz)
        s=ft.outside
        base=self.floor(0)
        heel=oval(0,-.022,base+.021,.029,.033,.026)
        field=unite(ankle,heel,.015)
        field=unite(field,oval(0,-.015,base+.056,.024,.024,.048,-.23),.012)
        for sign,height in [(1,.085),(-1,.097)]:
            field=unite(field,oval(sign*s*.023,-.005,height,.006,.013,.011),.007)
        arch=oval(.002*s,.053,base+.026,.032,.063,.025,-.17)
        instep=oval(-.003*s,.047,base+.043,.030,.057,.021,-.52)
        ball=oval(-.002*s,.124,self.floor(.124)+.016,.043,.034,.017,-.055)
        lateral_pad=oval(.008*s,.040,base+.012,.026,.071,.016)
        field=unite(unite(unite(unite(field,lateral_pad,.012),arch,.014),instep,.014),ball,.010)
        for i,(cx,tip,width,depth) in enumerate(TOES):
            start=.134+.002*i
            mid=(start+tip)*.5
            toe=oval(s*cx,mid,self.floor(mid)+depth*.73,width,(tip-start)*.5,depth,.070)
            # A shallow distal pad and an individual proximal knuckle.
            toe=unite(toe,oval(s*(cx-.0007),tip-.011,self.floor(tip-.011)+depth*.72,
                                  width*.88,.011,depth*.84),.0028)
            field=unite(field,toe,.0025 if i else .0038)
        # Tangent plantar contact and a soft transition to the flat footbed.
        field=-unite(-field,z-self.floor(y)+.0007,.003)
        # Covered toes end inside the closed vamp so they cannot peek through
        # the textile or leather when the user looks straight at the toe box.
        covered={'slipper':.111,'pump':.143,'loafer':.133}.get(self.kind)
        return np.maximum(field,y-covered) if covered is not None else field


TOES=[(-.028,.198,.0118,.0097),(-.008,.195,.0090,.0086),
      (.009,.187,.0079,.0078),(.023,.178,.0071,.0071),(.035,.167,.0061,.0063)]


def extend_to_calf(obj,ft,side):
    # Extrude the actual upper boundary of the foot. One indexed surface now
    # spans heel, ankle and calf, with smooth normals across the entire join.
    m=ft.m
    cut=.145*m.h
    bm=bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),
                           plane_co=(0,0,cut),plane_no=(0,0,1),clear_outer=True,dist=.00001)
    rim=[e for e in bm.edges if e.is_boundary and all(abs(v.co.z-cut)<.0001 for v in e.verts)]
    links=[(e.link_loops[0].vert,e.link_loops[0].link_loop_next.vert) for e in rim]
    vs={v for pair in links for v in pair}
    def section(z):
        x,y=calf_ring(m,side,z,[0,math.pi/2])
        return y.x,x.y,x.x-y.x,y.y-x.y
    cx,cy,rx,ry=section(cut)
    uv={v:((v.co.x-cx)/rx,(v.co.y-cy)/ry) for v in vs}
    prev={v:v for v in vs}
    for z in np.linspace(cut,.73*m.h,32)[1:]:
        cx,cy,rx,ry=section(z)
        new={v:bm.verts.new((cx+u*rx,cy+t*ry,z)) for v,(u,t) in uv.items()}
        for a,b in links:
            bm.faces.new((prev[b],prev[a],new[a],new[b])).smooth=True
        prev=new
    bm.normal_update()
    bm.to_mesh(obj.data)
    bm.free()


def skin_tones(obj,ft,material):
    # Low-frequency variation survives a full-body render; fine skin creases
    # at the toe joints are confined to the foot's dorsal surface.
    mesh=obj.data
    coords=np.empty(len(mesh.vertices)*3,dtype=np.float32)
    mesh.vertices.foreach_get('co',coords)
    coords=(coords.reshape(-1,3)-np.array(ft.O))/ft.K
    x,y,z=coords@np.array(ft.s),coords@np.array(ft.f),coords[:,2]
    warmth=.48*np.exp(-((y+.026)/.034)**2-((z-.047)/.022)**2)
    warmth+=.35*np.exp(-((abs(x)-.027)/.013)**2-((z-.097)/.018)**2)
    crease=np.zeros_like(x)
    for cx,tip,width,depth in TOES:
        lateral=(x*ft.outside-cx)/width
        digit=np.exp(-lateral*lateral)
        dorsal=np.exp(-((z-.035)/.013)**2)
        warmth+=.55*digit*dorsal*np.exp(-((y-tip+.016)/.015)**2)
        joint=tip-.027+.002*lateral*lateral
        crease+=digit*dorsal*np.exp(-((y-joint)/.0015)**2)
    mottling=.014*np.sin(117*x+38*y)*np.sin(79*y-43*z)+.009*np.cos(143*z+17*x)
    value=1+mottling-.12*crease
    color=np.column_stack([value+.105*warmth,value-.042*warmth,value-.095*warmth])
    color*=np.array(material.diffuse_color[:3])
    rgba=np.ones((len(coords),4),dtype=np.float32)
    rgba[:,:3]=color.clip(0,1)
    layer=mesh.color_attributes.new(name='Skin tone',type='FLOAT_COLOR',domain='POINT')
    layer.data.foreach_set('color',rgba.ravel())
    mesh.color_attributes.active_color=layer
    nodes=material.node_tree.nodes
    if not nodes.get('Anatomical colour'):
        vertex=nodes.new('ShaderNodeVertexColor')
        vertex.name='Anatomical colour'
        vertex.layer_name=layer.name
        material.node_tree.links.new(vertex.outputs['Color'],nodes.get('Principled BSDF').inputs['Base Color'])


def lower_foot(detail,ft,side,kind,sole,nail,finish_mesh):
    vol=FootVolume(ft,side,kind,sole)
    def emit(field,mat):
        points,faces=isosurface(field,vol.axes)
        # Foot.at uses a left-handed last frame. Reverse winding on conversion.
        verts=points[:,0,None]*np.array(ft.s)+points[:,1,None]*np.array(ft.f)
        verts[:,2]=points[:,2]
        verts=verts*ft.K+np.array(ft.O)
        obj=finish_mesh('Anatomy '+detail.item+' '+side+' '+mat.name,verts.tolist(),
                        [f[::-1] for f in faces],mat,detail.slot,detail.item)
        reduce=obj.modifiers.new('Preserve toe and ankle curvature','DECIMATE')
        reduce.ratio=.20
        deps=bpy.context.evaluated_depsgraph_get()
        obj.data=bpy.data.meshes.new_from_object(obj.evaluated_get(deps),depsgraph=deps)
        obj.modifiers.clear()
        if mat==ft.m.skin:
            extend_to_calf(obj,ft,side)
            skin_tones(obj,ft,mat)
    field=vol.field
    if vol.dress:
        x,y,z=np.ix_(*vol.axes)
        field=vol.dress.keep_skin(x,y,z,field)
    elif kind=='slipper':
        x,y,z=np.ix_(*vol.axes)
        t=np.clip((y-.044)/.163,0,1)
        width=np.interp(y,[.044,.12,.15,.18,.196,.207],[.041,.051,.049,.044,.030,.003])
        dx=np.abs(x+.007*ft.outside*t)
        roof=vol.floor(y)+.001+(.059*(1-t)**.58+.008)*np.maximum(0,1-(dx/width)**2)**.4
        inside=np.maximum(z-roof+.0028,dx-width+.0015)
        field=np.maximum(field,np.minimum(y-.042,inside))
    emit(field,ft.m.skin)
    if kind=='sandal':
        for cx,tip,width,depth in TOES:
            rings=[]
            for r in np.linspace(.015,1,6):
                row=[]
                for a in np.linspace(0,math.tau,32,endpoint=False):
                    x=ft.outside*(cx-.0006+r*.64*width*math.cos(a))
                    y=tip-.0115+r*.0052*math.sin(a)
                    row.append(ft.at(x,y,vol.top(x,y)+.00036+.00017*(1-r*r)))
                rings.append(row)
            detail.surface(nail,rings)
        x,y,z=np.ix_(*vol.axes)
        toe_pocket=(np.sqrt(((x+.002*ft.outside)/.047)**2+((y-.146)/.065)**2+
                    ((z-vol.floor(y)-.010)/.014)**2)-1)*.014
        pocket=np.maximum(unite(vol.field-.00075,toe_pocket,.004),.128-y)
        pocket=np.maximum(pocket,vol.floor(y)-z-.0006)
        emit(pocket,ft.m.sock_toe)
    return vol
