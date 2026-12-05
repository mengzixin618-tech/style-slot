"""Orthographic photo reprojection from the eight silhouettes of a catalogue model."""
import cv2
import numpy as np


class PhotoVolume:
    def __init__(self, masks):
        self.height,self.width=masks[0].shape
        self.origin=self.width*.5
        self.spacing=2
        extent=int(self.width*.43)
        self.axis=np.arange(-extent,extent+1,self.spacing,dtype=np.float32)
        z,x=np.meshgrid(self.axis,self.axis,indexing='ij')
        self.x,self.z=x.ravel(),z.ravel()
        # The least consistent silhouette may contain a handbag occluding the
        # hand. Keep the second smallest signed distance as well as the first.
        shape=((self.height+1)//2,len(self.x))
        first=np.full(shape,1e3,np.float32);second=first.copy()
        for angle,mask in enumerate(masks):
            theta=np.pi*angle/4
            px=np.rint(self.origin+self.x*np.cos(theta)-self.z*np.sin(theta)).astype(int).clip(0,self.width-1)
            m=mask.astype(np.uint8)
            sd=cv2.distanceTransform(m,cv2.DIST_L2,3)-cv2.distanceTransform(1-m,cv2.DIST_L2,3)
            dist=sd[::2,px]
            second=np.minimum(second,np.maximum(first,dist))
            first=np.minimum(first,dist)
        self.occupied=(second>=-2)&(first>=-10)
        self.cameras=[]
        for i,m in enumerate(masks):
            outside=(~m.astype(bool)).astype(np.uint8)
            distance,nearest=cv2.distanceTransformWithLabels(outside,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
            yy,xx=np.nonzero(outside==0)
            edge_x=np.zeros(nearest.max()+1,np.float32);edge_y=edge_x.copy()
            edge_x[nearest[yy,xx]]=xx;edge_y[nearest[yy,xx]]=yy
            self.cameras.append((self.surface(i)[1],distance,edge_x[nearest],edge_y[nearest]))

    def surface(self,angle):
        theta=angle*np.pi/4
        # Traverse each ray from front to back. Every colour sampled from either
        # photograph is projected from the same visible surface in world space.
        u=self.axis[:,None]
        d=self.axis[::-1][None,:]
        cos,sin=np.cos(theta),np.sin(theta)
        wx=u*cos+d*sin;wz=-u*sin+d*cos
        ix=np.rint((wx-self.axis[0])/self.spacing).astype(int)
        iz=np.rint((wz-self.axis[0])/self.spacing).astype(int)
        valid=(ix>=0)&(iz>=0)&(ix<len(self.axis))&(iz<len(self.axis))
        ix=ix.clip(0,len(self.axis)-1);iz=iz.clip(0,len(self.axis)-1)
        hits=self.occupied[:,(iz*len(self.axis)+ix).ravel()].reshape(-1,len(self.axis),len(self.axis))&valid
        covered=hits.any(axis=2)
        depth=self.axis[::-1][hits.argmax(axis=2)]
        # Extend boundary depth into the small margin between a photographed
        # silhouette and the reconstructed hull. This preserves stray hair.
        depth=np.stack([np.interp(self.axis,self.axis[m],row[m]) if m.any() else np.zeros_like(row)
                        for row,m in zip(depth,covered)]).astype(np.float32)
        depth=cv2.resize(depth,(2*len(self.axis),self.height),interpolation=cv2.INTER_LINEAR)
        depth=cv2.GaussianBlur(depth,(3,3),.8)
        pad=self.width-depth.shape[1]
        depth=np.pad(depth,((0,0),(pad//2,pad-pad//2)),mode='edge')
        x=np.arange(self.width,dtype=np.float32)[None,:]-self.origin
        cover=cv2.resize(covered.astype(np.uint8)*255,(2*len(self.axis),self.height),interpolation=cv2.INTER_LINEAR)
        cover=np.pad(cover,((0,0),(pad//2,pad-pad//2)))
        return x,depth,cover

    def projection(self,angle):
        x,depth,cover=self.surface(angle)
        y=np.broadcast_to(np.arange(self.height,dtype=np.float32)[:,None],depth.shape)
        slope=np.gradient(cv2.GaussianBlur(depth,(0,0),3.5),axis=1)
        cameras=[]
        for i,(observed,distance,edge_x,edge_y) in enumerate(self.cameras):
            phi=(i-angle)*np.pi/4
            cs,sn=np.cos(phi),np.sin(phi)
            if cs<.35:continue
            sx=np.float32(self.origin+x*cs-depth*sn)
            projected=x*sn+depth*cs
            def sample(im):return cv2.remap(im,sx,y,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
            occluded=np.maximum(0,sample(observed)-projected-2)
            outside=sample(distance)
            facing=np.clip((cs-slope*sn)/np.sqrt(1+slope*slope),.06,1)
            confidence=np.float32(cs**20)*facing**5*np.exp(-np.minimum(22,occluded**2/65+outside**2/35))
            # Project the real colour at a silhouette edge instead of sampling
            # the floor when the capture and hull differ by a couple of pixels.
            mx=np.where(outside>.6,sample(edge_x),sx).astype(np.float32)
            my=np.where(outside>.6,sample(edge_y),y).astype(np.float32)
            cameras.append((i,mx,my,confidence))
        return cameras,cover

    @staticmethod
    def texture(frames,projection):
        cameras,cover=projection
        opacity=np.zeros(cover.shape,np.float32)
        weight=np.zeros_like(opacity)
        color=np.zeros((*cover.shape,3),np.float32)
        for i,mx,my,confidence in cameras:
            src=cv2.remap(frames[i],mx,my,cv2.INTER_LINEAR)
            alpha=src[:,:,3]*np.float32(1/255)
            weight+=confidence
            opacity+=confidence*alpha
            color+=src[:,:,:3]*confidence[:,:,None]  # premultiplied photograph
        color/=np.maximum(opacity[:,:,None],1e-18)
        coverage=opacity/np.maximum(weight,1e-18)
        # A shirt and the adjacent forearm share the same surface. Their
        # boundary stays opaque when the dominant observation changes.
        coverage=np.clip((coverage-.42)/.16,0,1)
        coverage=coverage*coverage*(3-2*coverage)
        return np.uint8(np.clip(np.dstack((color,cover*coverage)),0,255))
