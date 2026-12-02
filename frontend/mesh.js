// Model space uses the illustration's x/y coordinates; positive z points towards the front.
const TAU=2*Math.PI;
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(a=>a/l);};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const diff=(a,b)=>a.map((v,i)=>v-b[i]);

function surface(material,rows,segments,point,closed=true){
  const points=[],vertices=[],indices=[];
  const cols=closed?segments:segments+1;
  for(let r=0;r<=rows;r++)for(let s=0;s<cols;s++)points.push(point(r,s/segments));
  for(let r=0;r<=rows;r++)for(let s=0;s<cols;s++){
    const i=r*cols+s;
    const prev=closed?(s+cols-1)%cols:Math.max(0,s-1);
    const next=closed?(s+1)%cols:Math.min(cols-1,s+1);
    const du=diff(points[r*cols+next],points[r*cols+prev]);
    const dv=diff(points[Math.min(rows,r+1)*cols+s],points[Math.max(0,r-1)*cols+s]);
    vertices.push(...points[i],...unit(cross(du,dv)));
    if(r<rows && (closed||s<segments)){
      const j=r*cols+next;
      indices.push(i,j,i+cols,j,j+cols,i+cols);
    }
  }
  return {material,vertices:new Float32Array(vertices),indices:new Uint16Array(indices),
    projected:new Float32Array(points.length*5)};
}

// A section is [height, centreX, radiusX, depth, centreZ]. End faces close the volume.
export function loft(material,sections,{segments=32,adjust,arc,smooth=false}={}){
  const profile=sections.map(([y,x,rx,rz,z=0])=>[y,x,rx,rz,z]);
  const rows=smooth?profile.flatMap((a,i)=>{
    if(i===profile.length-1)return [a];
    const b=profile[i+1],prior=profile[i-1]||a,next=profile[i+2]||b;
    return [0,.25,.5,.75].map(t=>a.map((start,k)=>{
      const d=b[k]-start;
      if(k===0)return start+t*d;
      const v=start+.5*t*((b[k]-prior[k])+t*((2*prior[k]-5*start+4*b[k]-next[k])+t*(-prior[k]+3*start-3*b[k]+next[k])));
      return k===2||k===3?Math.max(.03,v):v;
    }));
  }):profile;
  if(!arc){
    for(const end of [0,1]){
      const [y,x,,,z]=end?rows.at(-1):rows[0], cap=[y+(end?.02:-.02),x,.03,.03,z];
      if(end)rows.push(cap);else rows.unshift(cap);
    }
  }
  return surface(material,rows.length-1,segments,(r,u)=>{
    const [y,x,rx,rz,z]=rows[r],a=arc?arc[0]+(arc[1]-arc[0])*u:u*TAU;
    const p=[x+rx*Math.sin(a),y,z+rz*Math.cos(a)];
    return adjust?adjust(p,a):p;
  },!arc);
}
export function ellipsoid(material,x,y,z,rx,ry,rz,segments=24){
  const sections=[];
  for(let i=0;i<=14;i++){
    const a=(i/14-.5)*Math.PI,r=Math.max(.003,Math.cos(a));
    sections.push([y+ry*Math.sin(a),x,rx*r,rz*r,z]);
  }
  return loft(material,sections,{segments});
}
export function tube(material,points,radius,segments=8){
  return surface(material,points.length-1,segments,(i,u)=>{
    const p=points[i],axis=unit(diff(points[Math.min(points.length-1,i+1)],points[Math.max(0,i-1)]));
    const side=unit(cross(Math.abs(axis[1])<.85?[0,1,0]:[0,0,1],axis)),other=cross(side,axis);
    const a=u*TAU,r=Array.isArray(radius)?radius[i]:radius;
    return p.map((v,k)=>v+r*(Math.sin(a)*side[k]+Math.cos(a)*other[k]));
  });
}
