// An orthographic camera with a depth buffer. The offline viewer also works without a GPU context.
const frames={full:[97.5,171,145,334],face:[97.5,53,90,94],fabric:[97.5,149,131,98],feet:[97.5,306,133,59]};
const clamp=v=>Math.min(1,Math.max(0,v));
export function solid(hex){
  return {rgb:[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))};
}
export function paintTexture(draw,[x,y,w,h],scale=3){
  const canvas=document.createElement('canvas');canvas.width=w*scale;canvas.height=h*scale;
  const c=canvas.getContext('2d',{willReadFrequently:true});
  c.scale(scale,scale);c.translate(-x,-y);c.lineCap='round';c.lineJoin='round';draw(c);
  return {data:c.getImageData(0,0,canvas.width,canvas.height).data,x,y,w:canvas.width,h:canvas.height,scale};
}

function project(part,cam,bounds){
  const {vertices:v,projected:p}=part;
  for(let i=0,j=0;i<v.length;i+=6,j+=5){
    const x=v[i]-cam.cx,y=v[i+1]-cam.cy,z=v[i+2];
    const depth=z*cam.cos-x*cam.sin;
    const px=cam.ox+(x*cam.cos+z*cam.sin)*cam.scale;
    const py=cam.oy+(y*.999+depth*.043)*cam.scale;
    p[j]=px;p[j+1]=py;p[j+2]=depth*.999-y*.043;
    const nx=v[i+3]*cam.cos+v[i+5]*cam.sin,nz=v[i+5]*cam.cos-v[i+3]*cam.sin;
    const light=-.34*nx-.45*v[i+4]+.81*nz;
    p[j+3]=.76+.24*Math.max(0,light)+.055*nz;
    p[j+4]=v[i+5];
    bounds[0]=Math.min(bounds[0],px);bounds[1]=Math.min(bounds[1],py);
    bounds[2]=Math.max(bounds[2],px);bounds[3]=Math.max(bounds[3],py);
  }
}

function raster(part,target){
  const {projected:p,vertices:v,indices:idx,material:m}=part;
  const {rgba,zbuf,left,top,w,h}=target;
  for(let k=0;k<idx.length;k+=3){
    const a=idx[k]*5,b=idx[k+1]*5,c=idx[k+2]*5;
    const ax=p[a]-left,ay=p[a+1]-top,bx=p[b]-left,by=p[b+1]-top,cx=p[c]-left,cy=p[c+1]-top;
    const area=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay);
    if(Math.abs(area)<.015)continue;
    const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),x1=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)-.5));
    const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),y1=Math.min(h-1,Math.floor(Math.max(ay,by,cy)-.5));
    const du=(cy-ay)/area,dv=(ay-by)/area,uy=(ax-cx)/area,vy=(bx-ax)/area;
    const i=idx[k]*6,j=idx[k+1]*6,l=idx[k+2]*6;
    const front=p[a+4]+p[b+4]+p[c+4]>=0,tex=front?m.front:m.back;
    const sign=front?1:-1;
    const axis=Math.abs(v[i+3]+v[j+3]+v[l+3])>Math.abs(v[i+5]+v[j+5]+v[l+5])?2:0;
    for(let y=y0;y<=y1;y++){
      let u=du*(x0+.5-ax)+uy*(y+.5-ay),t=dv*(x0+.5-ax)+vy*(y+.5-ay);
      for(let x=x0;x<=x1;x++,u+=du,t+=dv){
        const s=1-u-t;if(u<-.00001||t<-.00001||s<-.00001)continue;
        const dest=y*w+x,z=s*p[a+2]+u*p[b+2]+t*p[c+2];if(z<=zbuf[dest])continue;
        zbuf[dest]=z;
        let r=m.rgb[0],g=m.rgb[1],blue=m.rgb[2];
        if(m.tile){
          const tx=Math.floor((s*v[i+axis]+u*v[j+axis]+t*v[l+axis])*4)&15;
          const ty=Math.floor((s*v[i+1]+u*v[j+1]+t*v[l+1])*4)&15;
          const n=(ty*16+tx)*4,colors=m.tile.data;r=colors[n];g=colors[n+1];blue=colors[n+2];
        }
        if(tex){
          const tx=Math.floor((s*v[i]+u*v[j]+t*v[l]-tex.x)*tex.scale);
          const ty=Math.floor((s*v[i+1]+u*v[j+1]+t*v[l+1]-tex.y)*tex.scale);
          if(tx>=0&&tx<tex.w&&ty>=0&&ty<tex.h){
            const n=(ty*tex.w+tx)*4;
            const mix=clamp((sign*(s*p[a+4]+u*p[b+4]+t*p[c+4])-.02)*2.5)*tex.data[n+3]/255;
            r+=(tex.data[n]-r)*mix;g+=(tex.data[n+1]-g)*mix;blue+=(tex.data[n+2]-blue)*mix;
          }
        }
        const shade=s*p[a+3]+u*p[b+3]+t*p[c+3],d=dest*4;
        rgba[d]=r*shade;rgba[d+1]=g*shade;rgba[d+2]=blue*shade;rgba[d+3]=255;
      }
    }
  }
}

export function renderTurntable(canvas,parts,view,degrees){
  const [cx,cy,fw,fh]=frames[view]||frames.full;
  const {width,height}=canvas,scale=Math.min(width/fw,height/fh);
  const theta=degrees*Math.PI/180;
  const cam={cx,cy,scale,ox:width/2,oy:height/2,cos:Math.cos(theta),sin:Math.sin(theta)};
  const bounds=[Infinity,Infinity,-Infinity,-Infinity];
  for(const part of parts)project(part,cam,bounds);
  const left=Math.max(0,Math.floor(bounds[0])),top=Math.max(0,Math.floor(bounds[1]));
  const w=Math.min(width,Math.ceil(bounds[2])+1)-left,h=Math.min(height,Math.ceil(bounds[3])+1)-top;
  const ctx=canvas.getContext('2d');ctx.clearRect(0,0,width,height);
  if(w<=0||h<=0)return;
  const img=ctx.createImageData(w,h),zbuf=new Float32Array(w*h);zbuf.fill(-Infinity);
  const target={rgba:img.data,zbuf,w,h,left,top};
  for(const part of parts)raster(part,target);
  ctx.putImageData(img,left,top);
  if(view==='full'){
    ctx.save();ctx.globalCompositeOperation='destination-over';
    const x=cam.ox,y=cam.oy+(331-cy)*scale;
    ctx.translate(x,y);ctx.scale(scale*(34+22*Math.abs(cam.cos)),scale*3);
    const shadow=ctx.createRadialGradient(0,0,0,0,0,1);shadow.addColorStop(0,'#28374b38');shadow.addColorStop(1,'#28374b00');
    ctx.fillStyle=shadow;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
}
