"""Hand-held tote and wristwatch fitted to the pose of each avatar."""
import math
import numpy as np
from mathutils import Vector


def add_accessories(m,Sewing,flat,ray_surface):
    s=Sewing('bag','tote')
    hide=flat('Ox-blood grained tote','723449',.48)
    edge=flat('Folded leather binding','542735',.46)
    thread=flat('Waxed saddle thread','b18772',.77)
    hand=m.b['RightHand'].lerp(m.b['RightHandMiddle1'],.93)
    across=Vector((.38,.925,0));depth=Vector((-.925,.38,0));up=Vector((0,0,1))
    center=hand+depth*.041-up*.299
    def bag(x,y,z):
        return center+across*x+depth*y+up*z
    rings=[]
    for t in np.linspace(0,1,25):
        row=[]
        for a in np.linspace(0,math.tau,96,endpoint=False):
            u,v=math.cos(a),math.sin(a)
            x=(.113+.024*t)*np.sign(u)*abs(u)**.36
            y=(.041+.012*math.sin(math.pi*t))*np.sign(v)*abs(v)**.47
            row.append(bag(x,y,.183*t-.009*t*t*(1-abs(u))))
        rings.append(row)
    s.surface(hide,rings)
    s.surface(edge,[rings[0],[center]*96])
    s.piping(edge,rings[-1],.0024,closed=True)
    lining=flat('Cotton bag lining','452e36',.92)
    s.surface(lining,[[center+(p-center)*.975-up*.004 for p in row] for row in rings[::-1]])
    for side in (-1,1):
        # Handles from both walls meet at the relaxed fingers.
        handle=[]
        for a in np.linspace(0,math.pi,53):
            t=math.sin(a)
            pos=bag(.079*math.cos(a),side*.045*(1-t)-.041*t,.168+.130*t)
            handle.append(pos)
        s.piping(edge,handle,.0044,10)
        for sign in (-1,1):
            foot=bag(sign*.079,side*.045,.170)
            s.sphere(m.gold,foot,(.003,.003,.003),6,10)
        for i in range(3,44,3):
            s.piping(thread,handle[i:i+2],.00065,5)
    s.flush()

    s=Sewing('wrist','watch')
    wrist=m.b['LeftHand'];forearm=m.b['LeftForeArm']
    axis=(forearm-wrist).normalized()
    c=wrist+axis*.014
    outward=Vector((.80,-.60,0))
    outward=(outward-axis*outward.dot(axis)).normalized()
    width=axis.cross(outward).normalized()
    skin=ray_surface(m.seeds['Skin_tee'])
    band=flat('Brushed lilac watch links','a399b4',.32,.68)
    face=flat('Enamel lavender dial','cbc2da',.35,.22)
    def radius(a):
        d=outward*math.cos(a)+width*math.sin(a)
        hit,_,_,_=skin.ray_cast(c,d,.065)
        return (hit-c).length+.0022 if hit is not None else .027
    angles=np.linspace(0,math.tau,80,endpoint=False)
    band_rows=[]
    for height in (-.0075,-.006,.006,.0075):
        band_rows.append([c+axis*height+(outward*math.cos(a)+width*math.sin(a))*
                          (radius(a)+(.0008 if abs(height)<.007 else 0)) for a in angles])
    s.surface(band,band_rows)
    for a in angles[::4]:
        d=outward*math.cos(a)+width*math.sin(a)
        s.piping(m.steel,[c+d*(radius(a)+.001)+axis*v for v in (-.006,.006)],.00045,5)
    base=c+outward*(radius(0)+.001)
    def dial(x,y,z):
        return base+width*x+axis*y+outward*z
    rings=[[dial(r*math.cos(a),r*math.sin(a),z) for a in angles]
           for r,z in [(.014,0),(.016,.0015),(.016,.004),(.0145,.005)]]
    s.surface(m.steel,rings,cap=True)
    s.surface(face,[[dial(r*math.cos(a),r*math.sin(a),.0053) for a in angles] for r in [.0001,.0143]])
    ink=flat('Watch dial ink','493f52',.50)
    for a in angles[::20]:
        s.piping(ink,[dial(r*math.cos(a),r*math.sin(a),.0057) for r in [.0106,.013]],.00060,6)
    s.piping(ink,[dial(-.006,.005,.0059),dial(0,0,.0059),dial(.006,.008,.0059)],.00063,6)
    s.flush()
