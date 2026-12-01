// Build a single connected skin surface from shoulder to fingertips. A smooth union forms
// the thumb base and finger webs; neither wrist has a cross-section cap or a material boundary.
const profile=[
  [82.5,28,1,1,0],[86,29.3,6.6,6.1,0],[91,31,7.8,7.1,0],[105,35.8,7.3,6.4,.2],
  [118,40,5.6,5.1,.3],[126,42.6,5.8,5.4,.6],[136,46,5.5,4.7,1.3],[147,49,4.3,3.7,2.1],
  [153,50.3,3.5,3,2.8],[156,50.9,3.6,2.9,3.2],[160,51.6,4.65,3,3.5],
  [164.5,52.6,4.85,2.7,3.7],[167.5,53.3,4.4,2.2,4.2],[169.4,53.9,3.6,1.55,4.45],[170.5,54.1,1.6,.8,4.6]
];
const digits=[[[48.9,158.8,4,1.65],[47.3,163,5.7,1.65],[46.8,167.2,6.7,1.25],[47.1,168.8,7,.9]]];
for(let i=0;i<4;i++){
  const d=50.1+i*2.14,tip=[176.3,178.1,177.4,175.1][i],r=[1.19,1.28,1.12,.98][i];
  digits.push([[d,165.7,4.05,r*1.25],[d+.85,169.8,4.45,r],[d+2,tip-2,5.1,r*.9],[d+2.13,tip,5.5,r*.72]]);
}
function capsule(x,y,z,a,b){
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
  const t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy+(z-a[2])*dz)/(dx*dx+dy*dy+dz*dz)));
  return Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy,z-a[2]-t*dz)-a[3]-t*(b[3]-a[3]);
}
function field(x,y,z){
  let k=1;
  while(k<profile.length-1&&y>profile[k][0])k++;
  const a=profile[k-1],b=profile[k],t=Math.max(0,Math.min(1,(y-a[0])/(b[0]-a[0])));
  const cx=a[1]+t*(b[1]-a[1]),cz=a[4]+t*(b[4]-a[4]);
  const rx=a[2]+t*(b[2]-a[2]),rz=a[3]+t*(b[3]-a[3]);
  let dist=(Math.hypot((x-cx)/rx,(z-cz)/rz)-1)*Math.min(rx,rz);
  dist=Math.max(dist,82.5-y,y-170.5);
  if(y<155||x<42||x>65||z<-.3||z>12)return dist;
  for(const finger of digits){
    let d=Infinity;
    for(let i=1;i<finger.length;i++)d=Math.min(d,capsule(x,y,z,finger[i-1],finger[i]));
    const blend=Math.max(.2,Math.min(1.55,(172-y)*.17));
    const h=Math.max(0,blend-Math.abs(dist-d))/blend;
    dist=Math.min(dist,d)-h*h*blend*.25;
  }
  return dist;
}

let geometry;
function build(){
  // Surface nets put one vertex in each cell crossed by the skin. Finer slices resolve the fingers.
  const xs=Array.from({length:63},(_,i)=>18+i*.75),zs=Array.from({length:34},(_,i)=>-12+i*.75);
  const ys=Array.from({length:38},(_,i)=>80+i*1.9);
  for(let y=151;y<=181;y+=.67)ys.push(y);
  const nx=xs.length,ny=ys.length,plane=nx*ny,count=plane*zs.length;
  const values=new Float32Array(count),cells=new Int32Array(count).fill(-1);
  const offsets=[0,1,nx,nx+1,plane,plane+1,plane+nx,plane+nx+1];
  const step=[1,nx,plane],points=[],indices=[];
  for(let z=0;z<zs.length;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++)
    values[z*plane+y*nx+x]=field(xs[x],ys[y],zs[z]);
  for(let z=0;z<zs.length-1;z++)for(let y=0;y<ny-1;y++)for(let x=0;x<nx-1;x++){
    const cell=z*plane+y*nx+x,inside=values[cell]<0;
    if(offsets.every(o=>(values[cell+o]<0)===inside))continue;
    const centre=[0,0,0];let hits=0;
    for(let corner=0;corner<8;corner++){
      for(let axis=0;axis<3;axis++){
        const mask=1<<axis;if(corner&mask)continue;
        const a=values[cell+offsets[corner]],b=values[cell+offsets[corner|mask]];
        if((a<0)===(b<0))continue;
        centre[0]+=corner&1;centre[1]+=(corner>>1)&1;centre[2]+=(corner>>2)&1;
        centre[axis]+=a/(a-b);hits++;
      }
    }
    const px=xs[x]+centre[0]/hits*.75,py=ys[y]+centre[1]/hits*(ys[y+1]-ys[y]),pz=zs[z]+centre[2]/hits*.75;
    const n=[field(px+.14,py,pz)-field(px-.14,py,pz),field(px,py+.14,pz)-field(px,py-.14,pz),field(px,py,pz+.14)-field(px,py,pz-.14)];
    const len=Math.hypot(...n)||1;
    cells[cell]=points.length/6;points.push(px,py,pz,n[0]/len,n[1]/len,n[2]/len);
    for(let axis=0;axis<3;axis++){
      if((values[cell+step[axis]]<0)===inside)continue;
      const u=step[(axis+1)%3],v=step[(axis+2)%3];
      const quad=[cells[cell],cells[cell-u],cells[cell-u-v],cells[cell-v]];
      if(quad.every(i=>i>=0))indices.push(quad[0],quad[1],quad[2],quad[0],quad[2],quad[3]);
    }
  }
  return {points,indices:new Uint16Array(indices)};
}
export function armMeshes(skin,centreX){
  if(!geometry){
    const {points,indices}=build();
    geometry=[-1,1].map(side=>{
      const vertices=new Float32Array(points);
      for(let i=0;i<vertices.length;i+=6){vertices[i]=centreX+side*vertices[i];vertices[i+3]*=side;}
      // All supported sleeves cover the shoulder. Conceal only fully enclosed triangles.
      const exposed=[];
      for(let i=0;i<indices.length;i+=3){
        const a=indices[i],b=indices[i+1],c=indices[i+2];
        if(Math.max(vertices[a*6+1],vertices[b*6+1],vertices[c*6+1])>=104)exposed.push(a,b,c);
      }
      return {vertices,indices:new Uint16Array(exposed),material:skin,projected:new Float32Array(vertices.length/6*5)};
    });
  }
  return geometry;
}
