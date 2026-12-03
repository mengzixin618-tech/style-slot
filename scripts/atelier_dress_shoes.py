"""A shared section through the outsole, closed vamp, lining and visible foot."""
import math
import numpy as np


class DressLast:
    def __init__(self, kind, side, sole):
        self.pump = kind == 'pump'
        self.side = side
        self.sole = sole
        self.end = .232 if self.pump else .207
        self.throat = .105 if self.pump else .078
        self.heel = -.061
        self.back_open = -.050

    def floor(self,y):
        heel = .031*np.clip(1-(y+.045)/.15,0,1) if self.pump else 0
        return self.sole + .002 + heel + .006*np.clip((y-.135)/(.232-.135),0,1)**2

    def section(self,y):
        # Sections are measured from the ankle along each posed foot's own axis.
        where=[self.heel,-.053,-.029,.006,.049,.093,.123,.153,.177,self.end-.012,self.end]
        widths=[.002,.023,.034,.038,.041,.048,.052,.050,.040,.012,.0016]
        crown=[.026,.042,.059,.078,.074,.061,.052,.045,.037,.020,.009]
        w=np.interp(y,where,widths)
        h=np.interp(y,where,crown)
        cx=-self.side*.007*np.clip((y-.045)/.14,0,1)
        u=np.clip((y-self.back_open)/(self.throat-self.back_open),0,1)
        aperture=.90*w*np.sqrt(np.maximum(0,1-(2*u-1)**4))
        return cx,w,h,aperture

    def keep_skin(self, x, y, z, field):
        cx,w,h,hole=self.section(y)
        dx=np.abs(x-cx)
        roof=self.floor(y)+h*np.maximum(0,1-(dx/w)**2)**.43
        # Keep the natural instep through the opening. Bury the hidden mesh a
        # few millimetres below the same last used to build the opaque leather.
        interior=np.maximum.reduce(np.broadcast_arrays(dx-w+.0018,z-roof+.0028,
                                                        y-self.end+.003,self.heel+.002-y))
        aperture=np.maximum.reduce(np.broadcast_arrays(dx-hole+.0008,self.back_open-y,y-self.throat))
        return np.maximum(field,np.minimum(interior,aperture))

    def panels(self,ft,detail,leather,lining,edge,thread):
        samples=np.unique(np.r_[np.linspace(self.heel,self.end,111),self.back_open,
                                self.throat,.151,self.back_open+.001,self.throat-.001])
        for sign in (-1,1):
            panels=[];lip=[];inset=[];cap_seam=[]
            for y in samples:
                cx,w,h,opening=self.section(y)
                arc=math.acos(min(1,opening/w))
                row=[]
                for t in np.linspace(0,1,32):
                    a=t*arc
                    row.append(ft.at(cx+sign*w*math.cos(a),y,
                                     self.floor(y)+h*math.sin(a)**.86))
                panels.append(row)
                if self.back_open<=y<=self.throat:
                    lip.append(row[-1])
                    inset.append(ft.at(cx+sign*(opening-.0012),y,row[-1].z/ft.K-.0032))
                if abs(y-.151)<1e-7:
                    cap_seam=row
            detail.surface(leather,panels,loop=False)
            detail.surface(lining,[lip,inset],loop=False)
            detail.piping(edge,lip,.0014,8)
            for j in range(1,len(cap_seam)-1,3):
                detail.piping(thread,cap_seam[j:j+2],.00055,6)
            # Return the upper into the welt, including both ends of the last.
            for row in (panels[0],panels[-1]):
                y=(self.heel if row is panels[0] else self.end)
                detail.surface(leather,[row,[ft.at((p-ft.O).dot(ft.s)/ft.K,y,self.floor(y)) for p in row]],loop=False)
