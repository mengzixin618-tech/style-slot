/* Project the supplied photographs into the rotating bag's local coordinates.
   The shooting angles differ slightly between the portrait and the two stills. */
window.loadBagPhotography = async function loadBagPhotography() {
  const W = 900, H = 800;
  const canvas = (w,h) => Object.assign(document.createElement('canvas'), {width:w,height:h});
  async function photo(name) {
    const image = new Image();
    image.src = window.photoPack?.bagPhotos?.[name] || './assets/shopping-bag/'+name+'?v=sheen1';
    await image.decode();
    return image;
  }
  const [portrait, sequence] = await Promise.all([photo('bag-portrait.jpg'),photo('ribbon-sequence.jpg')]);
  const closed = [[177,344],[1026,374],[960,1162],[105,1076]];
  const pulled = [[489,123],[792,134],[776,410],[464,380]];
  const opened = [[915,127],[1204,151],[1203,411],[890,380]];

  // Affine texture mapping on a pair of triangles, with a small seam overlap.
  function triangle(g,image,[a,b,c],[u,v,w]) {
    const bx=b[0]-a[0], by=b[1]-a[1], cx=c[0]-a[0], cy=c[1]-a[1];
    const det=bx*cy-by*cx;
    const ax=((v[0]-u[0])*cy-(w[0]-u[0])*by)/det;
    const ay=((v[1]-u[1])*cy-(w[1]-u[1])*by)/det;
    const dx=(bx*(w[0]-u[0])-cx*(v[0]-u[0]))/det;
    const dy=(bx*(w[1]-u[1])-cx*(v[1]-u[1]))/det;
    g.save(); g.beginPath(); g.moveTo(...u);g.lineTo(...v);g.lineTo(...w);g.closePath();g.clip();
    g.transform(ax,ay,dx,dy,u[0]-ax*a[0]-dx*a[1],u[1]-ay*a[0]-dy*a[1]);
    g.drawImage(image,0,0);g.restore();
  }
  function at(q,x,y) {
    return [0,1].map(i=>(1-y)*((1-x)*q[0][i]+x*q[1][i])+y*((1-x)*q[3][i]+x*q[2][i]));
  }
  function flatten(image,quad) {
    const result=canvas(W,H),g=result.getContext('2d');
    // Small opaque overlaps keep paper continuous at the shared triangle edges.
    for(let row=0;row<8;row++) {
      const y=row/8, end=(row+1)/8;
      const tl=at(quad,0,y),tr=at(quad,1,y),bl=at(quad,0,end),br=at(quad,1,end);
      g.save();g.beginPath();g.rect(0,y*H,W,H/8+1);g.clip();
      // Each scan band is thin enough for an affine approximation to the photo plane.
      const xx=tr[0]-tl[0],xy=tr[1]-tl[1],yx=(bl[0]+br[0]-tl[0]-tr[0])/2,yy=(bl[1]+br[1]-tl[1]-tr[1])/2;
      const det=xx*yy-xy*yx, a=W*yy/det,b=-H/8*xy/det,c=-W*yx/det,d=H/8*xx/det;
      g.transform(a,b,c,d,-a*tl[0]-c*tl[1],y*H-b*tl[0]-d*tl[1]);
      g.drawImage(image,0,0);g.restore();
    }
    return result;
  }
  const tied=flatten(portrait,closed), tension=flatten(sequence,pulled), open=flatten(sequence,opened);
  // Map the long satin tail into a strip which can follow the pointer.
  const edges=[
    [[605,457],[652,452]],[[616,506],[709,488]],[[653,572],[755,545]],
    [[712,653],[811,621]],[[761,739],[859,701]],[[807,829],[905,792]],
    [[849,916],[941,883]],[[891,1019],[941,885]]
  ];
  function local(point) {
    let x=.5,y=.5;
    for(let i=0;i<6;i++){
      const p=at(closed,x,y),u=at(closed,x+.001,y),v=at(closed,x,y+.001);
      const ax=(u[0]-p[0])*1000,ay=(u[1]-p[1])*1000,bx=(v[0]-p[0])*1000,by=(v[1]-p[1])*1000;
      const det=ax*by-ay*bx,dx=point[0]-p[0],dy=point[1]-p[1];
      x+=(dx*by-dy*bx)/det; y+=(dy*ax-dx*ay)/det;
    }
    return [x*W,y*H];
  }
  const restEdges=edges.map(pair=>pair.map(local));
  const clean=canvas(W,H),cg=clean.getContext('2d');
  cg.drawImage(tied,0,0);
  const outline=[...restEdges.map(e=>e[0]),...restEdges.map(e=>e[1]).reverse()];
  const tailArea=new Path2D();
  outline.forEach(([x,y],i)=>i?tailArea.lineTo(x,y):tailArea.moveTo(x,y));tailArea.closePath();
  const patch=canvas(W,H),pg=patch.getContext('2d');
  pg.strokeStyle=pg.fillStyle='#fff';pg.lineWidth=30;pg.lineJoin='round';pg.fill(tailArea);pg.stroke(tailArea);
  pg.globalCompositeOperation='source-in';pg.drawImage(tension,0,0);
  cg.drawImage(patch,0,0);

  // Extract the braided cord above the lip, retaining its photographed highlights.
  const handle=canvas(900,420),hg=handle.getContext('2d');
  hg.drawImage(portrait,177,21,849,350,0,0,900,420);
  const pixels=hg.getImageData(0,0,900,420);
  for(let y=0;y<420;y++)for(let x=0;x<900;x++){
    const i=(y*900+x)*4,grey=pixels.data[i];
    pixels.data[i+3]=y>386+x*.038?0:Math.min(255,Math.max(0,(142-grey)*7));
  }
  // Assign the two braided arches to their respective paper faces so the
  // rear handle moves behind the lip when the bag turns.
  const rearHandle=canvas(900,420),rear=rearHandle.getContext('2d');
  const rearPixels=rear.createImageData(900,420);
  const arches=[
    [[351,416],[390,297],[434,196],[504,100],[564,60],[620,44],[667,70],[720,172],[767,322],[799,438]],
    [[496,355],[517,236],[553,137],[596,73],[643,44],[680,48],[735,91],[797,184],[844,281],[882,370]]
  ];
  function distance(x,y,line){
    let best=Infinity;
    for(let j=1;j<line.length;j++){
      const [ax,ay]=line[j-1],dx=line[j][0]-ax,dy=line[j][1]-ay;
      const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy)));
      best=Math.min(best,(x-ax-t*dx)**2+(y-ay-t*dy)**2);
    }
    return best;
  }
  for(let i=0;i<pixels.data.length;i+=4){
    if(!pixels.data[i+3])continue;
    const x=177+(i/4%900)*849/900,y=21+Math.floor(i/3600)*350/420;
    if(distance(x,y,arches[1])<distance(x,y,arches[0])){
      rearPixels.data.set(pixels.data.subarray(i,i+4),i);pixels.data[i+3]=0;
    }
  }
  hg.putImageData(pixels,0,0);rear.putImageData(rearPixels,0,0);

  function paint(g,w,h,pose) {
    g.save();g.scale(w/W,h/H);
    const pull=Math.min(1,pose.pull),drop=pose.drop;
    if(pull<.001&&drop<.001)g.drawImage(tied,0,0);
    else {
      g.drawImage(clean,0,0);
      const joint=[...restEdges[0][0]];
      const angle=-pull*(.88+Math.max(-.2,Math.min(.3,-pose.y)));
      const ca=Math.cos(angle),sa=Math.sin(angle);
      const positions=restEdges.map((pair,i)=>pair.map(([x,y])=>{
        const dx=x-joint[0],dy=y-joint[1],t=i/(edges.length-1);
        return [joint[0]+dx*ca-dy*sa+pose.x*W*t*.16,joint[1]+dx*sa+dy*ca];
      }));
      for(let i=0;i<edges.length-1;i++){
        const [a,b]=edges[i],[c,d]=edges[i+1],[u,v]=positions[i],[s,t]=positions[i+1];
        triangle(g,portrait,[a,b,c],[u,v,s]);triangle(g,portrait,[b,d,c],[v,t,s]);
      }
      if(drop){// Dissolve the entire projected strip, including the portion outside the paper.
        g.save();g.globalCompositeOperation='destination-out';g.globalAlpha=drop;
        g.fillRect(W, -H*.12, W, H*1.4);g.restore();
        g.globalAlpha=drop;g.drawImage(open,0,0);g.globalAlpha=1;}
    }
    g.restore();
  }
  // Extend only the studio backdrop into the margins of a wide viewport.
  // The subject is always drawn at its original aspect ratio.
  const panels = [0,427,854].map((left,i)=>{
    const image=canvas(426,426);
    image.getContext('2d').drawImage(sequence,left+1,0,i===2?424:425,426,0,0,426,426);
    return image;
  });
  // Trace the free tail in each supplied still. Only the satin strip deforms;
  // the printed lettering, handles, seams and ground shadow stay registered.
  const strips=[
    [[[214,158],[235,158]],[[238,197],[263,184]],[[267,235],[291,222]],[[285,272],[315,254]],[[302,318],[342,302]],[[325,365],[346,321]]],
    [[[211,160],[237,153]],[[244,179],[259,160]],[[282,196],[295,170]],[[332,215],[345,187]],[[382,231],[391,204]],[[425,246],[425,213]]],
    [[[251,146],[277,148]],[[267,181],[292,178]],[[279,221],[305,214]],[[289,267],[318,255]],[[295,325],[330,310]],[[317,398],[339,361]]]
  ];
  function traceStrip(g,strip){
    const points=strip.map(p=>p[0]).concat(strip.map(p=>p[1]).reverse());
    g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();
  }
  const paper=panels.map((panel,k)=>{
    const clean=canvas(426,426),g=clean.getContext('2d');
    g.drawImage(panel,0,0);
    const mask=canvas(426,426),m=mask.getContext('2d');
    traceStrip(m,strips[k]);m.lineJoin='round';m.lineWidth=10;m.stroke();m.fill();
    m.globalCompositeOperation='source-in';
    m.drawImage(panels[k===1?0:1],0,0);
    g.drawImage(mask,0,0);
    return clean;
  });
  function interpolatePhoto(from,to,t){
    const result=canvas(426,426),g=result.getContext('2d');
    // Hold a single sharp knot silhouette while the tail travels.
    g.drawImage(t < .55 ? paper[from] : paper[to],0,0);
    const dst=strips[from].map((pair,i)=>pair.map((a,j)=>a.map((x,k)=>x+(strips[to][i][j][k]-x)*t)));
    for(let i=0;i<dst.length-1;i++){
      const [a,b]=strips[from][i],[c,d]=strips[from][i+1];
      const [u,v]=dst[i],[w,z]=dst[i+1];
      triangle(g,panels[from],[a,b,c],[u,v,w]);triangle(g,panels[from],[b,d,c],[v,z,w]);
    }
    return result;
  }
  // Cache a bounded number of in-between poses; only the ribbon gesture updates them.
  const frames=new Map();
  let lastKey;
  function studio(canvas,pose){
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width || !height)return;
    const scale=Math.min(2,devicePixelRatio || 1);
    const step=Math.round(Math.min(1,pose.drop || pose.pull)*16);
    const from=pose.drop>0?1:0;
    const key=from*17+step;
    const signature=width+'/'+height+'/'+key;
    if(signature===lastKey)return;
    lastKey=signature;
    const w=Math.round(width*scale),h=Math.round(height*scale);
    if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h;}
    const g=canvas.getContext('2d');
    const side=Math.min(w,h),x=(w-side)/2,y=(h-side)/2;
    let image=portrait;
    if(key){
      if(!frames.has(key)){
        const img=step===16?panels[from+1]:step===0?panels[from]:interpolatePhoto(from,from+1,step/16);
        frames.set(key,img);
      }
      image=frames.get(key);
    }
    g.fillStyle='#bcb7b7';g.fillRect(0,0,w,h);
    if(x>0){
      g.drawImage(image,2,0,1,image.height,0,y,x+1,side);
      g.save();g.translate(w,0);g.scale(-1,1);g.drawImage(image,2,0,1,image.height,0,y,x+1,side);g.restore();
    }
    g.drawImage(image,x,y,side,side);
  }
  return {paint,handle,rearHandle,studio};
};
