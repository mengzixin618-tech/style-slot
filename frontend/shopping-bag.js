/* One depth-tested scene for paper, cord and cloth. Dimensions are in bag widths. */
window.createShoppingBag = function createShoppingBag(canvas, createRenderer, model) {
  const grip=document.getElementById('ribbon-grip');
  const stage=canvas.closest('#pack-view');
  const size={width:0,height:0};
  const rest={pull:0,x:0,y:0,drop:0,opening:0};
  const eyeletExit=.40;
  const pi=Math.PI, sin=Math.sin, cos=Math.cos;
  const clamp=x=>Math.max(0,Math.min(1,x));
  const mix=(a,b,t)=>a+(b-a)*t;
  const blend=(a,b,t)=>a.map((x,i)=>mix(x,b[i],t));
  const sub=(a,b)=>a.map((x,i)=>x-b[i]);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=v=>v.map(x=>x/(Math.hypot(...v)||1));
  const smooth=t=>clamp(t)**2*(3-2*clamp(t));
  let three;
  if(createRenderer){
    try { three=createRenderer(canvas, repaint, model); }
    catch(error){
      console.warn('Three.js bag renderer unavailable',error);
      const fallback=canvas.cloneNode();
      canvas.replaceWith(fallback);
      canvas=fallback;
    }
  }
  const gl=three?null:canvas.getContext('webgl',{antialias:true,alpha:true,premultipliedAlpha:false});
  const flat=gl||three?null:canvas.getContext('2d');
  const portableBurst=three?null:makePortableBurst();
  canvas.dataset.renderer=three?'three':gl?'webgl':'canvas';
  stage.dataset.stageRenderer=canvas.dataset.renderer;
  stage.dataset.bagModel='atelier-bag';
  let angle=-.24,tilt=-.14,pose=rest,pending=0;
  let pixelsPerUnit=1,bagScale=1,cx=0,cy=0,rows=[],triangles=[],vertices=[];
  let program,buffer,texture,shadowTexture;
  const shadow=document.createElement('canvas');
  shadow.width=shadow.height=384;
  const shadeMask=shadow.getContext('2d');
  let shadowPose='', builtPose, tailAnchor;
  const atlas=document.createElement('canvas');
  atlas.width=atlas.height=2048;
  function ink(){
    const g=atlas.getContext('2d');
    g.setTransform(2,0,0,2,0,0);
    g.fillStyle='#fffaf2';g.fillRect(0,0,1024,512);
    g.textAlign='center';g.textBaseline='middle';g.fillStyle='#111111';
    g.font='700 34px Arial, sans-serif';g.letterSpacing='3px';
    g.fillText('SHEIN STYLE',256,438);
    g.font='700 17px Arial, sans-serif';g.letterSpacing='2.1px';
    g.fillText('SHEIN STYLE',768,337);
    g.font='700 25px Arial, sans-serif';g.letterSpacing='4px';
    g.fillText(document.getElementById('bag-contents').textContent.trim(),768,255);

    // Each narrow rib runs across the width of the ribbon, perpendicular to its length.
    g.fillStyle='#151518';g.fillRect(0,512,1024,512);
    for(let x=0;x<512;x+=8){
      g.fillStyle='#1d1d21';g.fillRect(x,512,2,128);
      g.fillStyle='#19191d';g.fillRect(x+2,512,2,128);
      g.fillStyle='#121215';g.fillRect(x+7,512,1,128);
    }
    g.fillStyle='#e9e6df';
    g.font='700 52px Arial, sans-serif';g.letterSpacing='10px';
    g.fillText('SHEIN',256,576);
    if(three)three.print(atlas);
    if(gl){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);gl.generateMipmap(gl.TEXTURE_2D);}
  }
  function initGPU(){
    const vertex='attribute vec4 p;attribute vec3 n;attribute vec3 uvk;varying vec3 normal;varying vec3 surface;void main(){gl_Position=p;normal=n;surface=uvk;}';
    const derivatives=gl.getExtension('OES_standard_derivatives');
    const fragment=(derivatives?'#extension GL_OES_standard_derivatives : enable\n':'')+`precision mediump float;
      varying vec3 normal;varying vec3 surface;uniform sampler2D print;uniform sampler2D silhouette;
      void main(){
        vec3 n=normalize(normal); if(n.z<0.)n=-n;
        vec3 light=normalize(vec3(-.5,-.65,.85));float d=dot(n,light);
        vec3 h=normalize(light+vec3(0.,0.,1.));
        float k=surface.z;vec2 uv=surface.xy;vec3 col;
        if(k<1.5){
          vec2 st=vec2((clamp(uv.x,.001,.999)+k)*.5,clamp(uv.y,.001,.999)*.5);
          float ink=(1.-texture2D(print,st).r)/(1.-.06666667);
          col=vec3(1.,.981,.954)*(.935+.065*d);
          float grain=fract(sin(dot(floor(uv*350.),vec2(15.13,4.79)))*43.47);
          col+=.012*(grain-.5);
          if(k<.5)col*=1.-.18*texture2D(silhouette,uv).a;
          col=mix(col,vec3(.06666667),clamp(ink,0.,1.));
        }else if(k<2.5){col=vec3(.85,.83,.82)*(.76+.23*d);}
        else if(k<3.5){col=vec3(.33,.31,.31)*(.76+.24*d);}
        else if(k<5.5){
          ${derivatives?'vec2 dx=dFdx(uv),dy=dFdy(uv); if(dx.x*dy.y-dx.y*dy.x>0.)uv.y=1.-uv.y;':''}
          vec3 dye=k<4.5?texture2D(print,vec2(fract(uv.x)*.498+.001,.502+uv.y*.121)).rgb:vec3(.082,.082,.094);
          col=dye*(.83+.29*d)+vec3(.048)*pow(max(dot(n,h),0.),3.);
        }else if(k<6.5){
          float braid=sin(uv.x*210.+uv.y*32.)*sin(uv.x*210.-uv.y*32.);
          col=vec3(.09,.085,.09)*(.95+.38*d+.17*braid)+.14*pow(max(dot(n,h),0.),18.);
        }else if(k>9.5){col=vec3(.34,.31,.27)*(.69+.31*d)+.28*pow(max(dot(n,h),0.),9.);}
        else {col=vec3(.12,.11,.12)+.24*pow(max(dot(n,h),0.),12.);}
        gl_FragColor=vec4(col,1.);
      }`;
    program=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(program,sh);
    }
    gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    for(const [name,count,offset] of [['p',4,0],['n',3,16],['uvk',3,28]]){
      const loc=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,count,gl.FLOAT,false,40,offset);
    }
    texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    shadowTexture=gl.createTexture();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,shadowTexture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(program,'silhouette'),1);gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
  }
  if(gl)initGPU();
  ink();
  function rotate([x,y,z]){
    const d=z*cos(angle)-x*sin(angle);
    return [x*cos(angle)+z*sin(angle),y*cos(tilt)-d*sin(tilt),y*sin(tilt)+d*cos(tilt)];
  }
  function project(p){
    const [x,y,z]=rotate(p),w=(3.4-.45*(pose.focus||0)-.48*(pose.framing||0)-bagScale*z)/3.4;
    return [cx+pixelsPerUnit*bagScale*x/w,cy+pixelsPerUnit*bagScale*y/w,z,w];
  }
  function vertex(p,n,u,v,k){
    if(three)return {world:p,normal:n,u,v,k};
    const [x,y,z,w]=project(p),normal=rotate(n);
    return {x,y,z,u,v,k,world:p,normal,packed:[(2*x/canvas.clientWidth-1)*w,(1-2*y/canvas.clientHeight)*w,-z,w,...normal,u,v,k]};
  }
  function tri(a,b,c,cloth=false){
    if(three)three.triangle(a,cloth?c:b,cloth?b:c);
    else if(gl)vertices.push(...a.packed,...b.packed,...c.packed);
    else triangles.push([a,b,c]);
  }
  // Parametric patches share vertices and normals, so specular light follows folds continuously.
  function patch(nx,ny,kind,point,repeat=1){
    rows=[];
    for(let j=0;j<=ny;j++){
      const v=j/ny,row=[];
      for(let i=0;i<=nx;i++){
        const u=i/nx,p=point(u,v);
        const tangent=sub(point(clamp(u+.001),v),point(clamp(u-.001),v));
        const bitangent=sub(point(u,clamp(v+.001)),point(u,clamp(v-.001)));
        row.push(vertex(p,unit(cross(tangent,bitangent)),u*repeat,v,kind));
      }
      if(j)for(let i=0;i<nx;i++){
        tri(rows[i],row[i],rows[i+1]);tri(row[i],row[i+1],rows[i+1]);
      }
      rows=row;
    }
  }
  const top=-.23,height=.78;
  const slotY=model.right[1];
  const slotCenters=[model.left[0],model.right[0]];
  const aperture=()=>Math.max(pose.opening,pose.gap||0);
  function depth(v,opening=aperture()){return mix(.008+.159*opening,.165,v);}
  function skin(u,v,side,opening=aperture()){
    const bulge=.014*sin(pi*u)*sin(pi*v);
    return [(u-.5)*mix(.94,1,v),top+height*v,side*(depth(v,opening)+bulge)];
  }
  function surfaceDepth(x,y,opening){
    const v=clamp((y-top)/height);
    return skin(clamp(.5+x/mix(.94,1,v)),v,1,opening)[2];
  }
  const origin=[0,0,0];
  function sculpt(part,kind,weightA,weightB=0,offset=origin){
    const first=part.targets.MouthOpen||part.targets.HalfDrawn,second=part.targets.Fed;
    const points=part.vertices;
    for(let i=0;i<points.length;i++){
      let v=points[i];
      if(!v)v={world:[0,0,0],normal:[0,0,0],u:part.uv[2*i],v:part.uv[2*i+1],k:kind};
      for(let axis=0;axis<3;axis++){
        const j=i*3+axis,sign=axis===1?-1:1;
        v.world[axis]=offset[axis]+sign*(part.position[j]+first.position[j]*weightA+(second?second.position[j]*weightB:0));
        v.normal[axis]=sign*(part.normal[j]+first.normal[j]*weightA+(second?second.normal[j]*weightB:0));
      }
      points[i]=three?v:vertex(v.world,v.normal,v.u,v.v,kind);
    }
    const indices=part.indices;
    for(let i=0;i<indices.length;i+=3)tri(points[indices[i]],points[indices[i+1]],points[indices[i+2]]);
  }
  function body(){
    const open=aperture(),parts=model.parts;
    sculpt(parts.PaperFront,0,open);
    sculpt(parts.PaperBack,1,open);
    sculpt(parts.SidePleats,2,open);
    sculpt(parts.EyeletsFront,10,open);
    sculpt(parts.EyeletsBack,10,open);
    for(const s of [-1,1]){
      if(three){
        const hem=.006+.011*pose.opening;
        patch(18,3,8,(u,v)=>[(u-.5)*.941,top+v*.012,s*(depth(0)-v*hem)]);
        patch(16,2,9,(u,v)=>[(u-.5)*.938,top+.011+v*.018,s*(depth(0)-hem+v*.009)]);
      }
    }
    patch(1,1,2,(u,v)=>[(u-.5),top+height,(v-.5)*.33]);
    if(!open)patch(1,1,2,(u,v)=>[(u-.5)*.94,top+.002,(v*2-1)*depth(0)]);
    if(open>0)patch(6,4,3,(u,v)=>[(u-.5)*(.94-.16*(1-Math.abs(2*v-1))*(1-open)),top+.002+(.009+.071*open)*sin(pi*v), (v*2-1)*depth(0)]);
  }
  function cord(){
    const z=depth(.075)+.004;
    // A single braided loop, anchored through two eyelets on the front lip.
    const opening=clamp(pose.opening);
    const swing=mix(-.2085,Math.PI-.14,opening*opening*(3-2*opening));
    function curve(t){
      const bow=mix(.4395,.302,smooth(opening))*sin(pi*t);
      return [-.265*cos(pi*t),top+.058-bow*cos(swing),z+bow*sin(swing)];
    }
    patch(56,10,6,(t,v)=>{
      const a=curve(t),b=curve(clamp(t+.001)),c=curve(clamp(t-.001));
      const tang=unit(sub(b,c)),side=unit(cross(tang,[0,0,1])),up=cross(side,tang);
      return a.map((p,i)=>p+.010*(side[i]*cos(2*pi*v)+up[i]*sin(2*pi*v)));
    });
    for(const sign of [-1,1])patch(16,6,7,(u,v)=>{
      const radius=.0135+.003*cos(2*pi*v);
      return [sign*.265+radius*cos(2*pi*u),top+.058+radius*sin(2*pi*u),z+.001+.002*sin(2*pi*v)];
    });
  }
  // A thin woven strip with a narrow turned edge, a flat face and a bias-cut end.
  function ribbonStrip(curve,width,twist,kind,uv,segments,biasCut,rootCut,frontClearance){
    const edgeA=[],edgeB=[];
    function cast(vertex){
      let [x,y,z]=vertex.world;
      const delta=z-depth(clamp((y-top)/height));
      x+=delta*.34;y+=delta*.48;
      const v=(y-top)/height;
      return [384*(.5+x/mix(.94,1,clamp(v))),384*v];
    }
    function castShadow(){
      if(edgeA.length>=2){
        shadeMask.beginPath();
        [...edgeA,...edgeB.reverse()].forEach(([x,y],i)=>i?shadeMask.lineTo(x,y):shadeMask.moveTo(x,y));
        shadeMask.closePath();shadeMask.fill();
      }
      edgeA.length=edgeB.length=0;
    }
    const sections=[];
    let lastSide;
    for(let i=0;i<=segments;i++){
      const t=i/segments,p=curve(t),tangent=unit(sub(curve(clamp(t+.001)),curve(clamp(t-.001))));
      // Keep the weave upright through the metal slot and face out along the paper.
      const exterior=frontClearance(t);
      const throatSide=unit([-tangent[0]*tangent[1],1-tangent[1]**2,-tangent[2]*tangent[1]]);
      let faceSide=unit(cross([0,0,1],tangent));
      if(faceSide[1]<0)faceSide=faceSide.map(v=>-v);
      let side=unit(blend(throatSide,faceSide,exterior));
      if(Math.hypot(...side)<.5)side=lastSide||[0,1,0];
      if(lastSide&&side.reduce((sum,v,k)=>sum+v*lastSide[k],0)<0)side=side.map(v=>-v);
      lastSide=side;
      const normal=unit(cross(tangent,side));
      const theta=twist(t),widthAxis=side.map((x,k)=>x*cos(theta)+normal[k]*sin(theta));
      const face=unit(cross(tangent,widthAxis));
      const row=[];
      const across=6,w=width(t);
      for(let j=0;j<=across;j++){
        const v=j/across,s=2*v-1;
        const cut=s*(biasCut*smooth((t-.88)/.12)+rootCut*(1-smooth(t/.08)));
        const height=-.013*s**6;
        const slope=-.156*s**5;
        const n=unit(face.map((x,k)=>x-widthAxis[k]*slope));
        const corner=p.map((x,k)=>x+tangent[k]*cut+widthAxis[k]*s*w*.5+face[k]*height*w);
        if(exterior>0 && corner[1]>=top && corner[1]<=top+height && Math.abs(corner[0])<.5){
          const front=surfaceDepth(corner[0],corner[1],aperture())+.010;
          corner[2]+=exterior*Math.max(0,front-corner[2]);
        }
        row.push(vertex(corner,n,uv(t),v,kind));
      }
      if(gl&&shadowPose===''){
        if(p[2]>surfaceDepth(p[0],p[1],pose.opening)+.007){edgeA.push(cast(row[0]));edgeB.push(cast(row[across]));}
        else castShadow();
      }
      if(i)for(let j=0;j<across;j++){tri(sections[j],row[j],sections[j+1],true);tri(row[j],row[j+1],sections[j+1],true);}
      sections.splice(0,sections.length,...row);
    }
    if(gl&&shadowPose==='')castShadow();
  }
  function ribbon(){
    const p=clamp(pose.pull),travel=pose.drop;
    if(travel>.99)return;
    const lip=surfaceDepth(slotCenters[1],slotY,aperture());
    const loosen=smooth((p-.17)/.65);
    const slip=smooth((p-.21)/.64);
    const offset=[.040*loosen,-.012*loosen,lip-model.right[2]+.010*loosen];
    const knot=model.knot.map((v,i)=>v+offset[i]);
    drawThread(knot,lip,p,slip,travel);
    if(p<.84)drawLoop(model.parts.RibbonLoopL,smooth((p-.10)/.44),smooth((p-.52)/.32),offset);
    if(p<.845)drawLoop(model.parts.RibbonLoopR,smooth((p-.42)/.26),smooth((p-.64)/.205),offset);

    const wrap=(1-.62*loosen)*(1-smooth((p-.79)/.065));
    if(wrap>.003)patch(18,6,5,(t,v)=>{
      const radius=.029*Math.sqrt(wrap)*(.84+.16*Math.abs(v*2-1));
      return [knot[0]+(v-.5)*(.041+.016*wrap),knot[1]+radius*cos(2*pi*t)+(v-.5)*.013,knot[2]+radius*sin(2*pi*t)+.008];
    });
  }
  function drawLoop(part,half,fed,offset){
    sculpt(part,4,half*(1-fed),fed,offset);
  }
  function cubic(a,b,c,d,t){
    const s=1-t;
    return a.map((x,i)=>s**3*x+3*s*s*t*b[i]+3*s*t*t*c[i]+t**3*d[i]);
  }

  function rightTail(knot,p){
    const x=.287+pose.x,y=top+.598+pose.y-.082*p;
    const tip=[x,y,surfaceDepth(x,y,0)+.048+.064*p];
    const first=[knot[0]+.060+.042*p,knot[1]+.106+.117*p,knot[2]+.039+.029*p];
    const second=[mix(knot[0],x,.69),y+.049-.074*p,tip[2]+.025];
    if(pose.aimX!==undefined){
      const projectPoint=three?.project||project,at=.92;
      const [gx,gy,gz]=cubic(knot,first,second,tip,at);
      const [px,py]=projectPoint([gx,gy,gz]);
      const [dx,dy]=projectPoint([gx+.055,gy,gz]),[lx,ly]=projectPoint([gx,gy+.055,gz]);
      const ax=dx-px,ay=dy-py,bx=lx-px,by=ly-py,area=ax*by-ay*bx;
      if(Math.abs(area)>1){
        const u=pose.aimX-px,v=pose.aimY-py;
        const scale=.055/(area*at*at*(3-2*at));
        const follow=pose.gripFollow??1;
        const shiftX=Math.max(-.26,Math.min(.26,(u*by-v*bx)*scale))*follow;
        const shiftY=Math.max(-.24,Math.min(.24,(v*ax-u*ay)*scale))*follow;
        for(const point of [second,tip]){point[0]+=shiftX;point[1]+=shiftY;}
      }
    }
    tailAnchor=cubic(knot,first,second,tip,.92);
    return [first,second,tip];
  }

  function drawThread(knot,lip,p,slip,release){
    const [left,right]=slotCenters;
    const front=lip+.031,back=-lip-.031;
    const x=-.267+.004*sin(pi*p),y=top+.462-.003*slip;
    const start=[x,y,surfaceDepth(x,y,0)+.044+.020*slip];
    // The last wrap peels back to the left eyelet before the short tail feeds in.
    const unwrapped=smooth((p-.77)/.12);
    const leftKnot=blend([knot[0]-.014,knot[1]+.010,knot[2]+.007],
      [left-.019,slotY+.071,front+.044],unwrapped);
    const slack=1-smooth(p*.98);
    const fold=[0,slotY+.012+.054*slack,back-.015-.066*slack];
    const points=[start],lengths=[0];
    let total=0;
    function append(first,second,end,sections=16){
      const start=points.at(-1);
      for(let i=1;i<=sections;i++){
        const point=cubic(start,first,second,end,i/sections);
        total+=Math.hypot(...sub(point,points.at(-1)));
        points.push(point);lengths.push(total);
      }
    }
    append([x+.044,y-.142,start[2]+.003],[leftKnot[0]-.093,leftKnot[1]+.065,leftKnot[2]+.036],leftKnot);
    append([leftKnot[0]+mix(.020,.008,unwrapped),leftKnot[1]-.031,leftKnot[2]+.002],
      [left,slotY,front+.017],[left,slotY,front]);
    const leftFront=total;
    append([left,slotY,lip],[left,slotY,-lip],[left,slotY,back],8);
    const leftBack=total;
    append([left,slotY,back-.019],[fold[0]-.045,fold[1],fold[2]],fold);
    append([fold[0]+.045,fold[1],fold[2]],[right,slotY,back-.019],[right,slotY,back]);
    const rightBack=total;
    append([right,slotY,-lip],[right,slotY,0],[right,slotY,lip],8);
    const rightMouth=total;
    append([right,slotY,lip+.010],[right,slotY,front-.010],[right,slotY,front],4);
    const rightFront=total;
    // While the knot still exists both halves meet it. As it slips, leave a
    // soft U of cloth on the face, which the long tail takes up at the right slot.
    const takeUp=smooth((p-.855)/.145);
    const bight=blend(knot,[left+.044,slotY+.082,lip+.100],smooth((p-.785)/.078));
    const exit=blend(bight,[right+.078,slotY+.068,lip+.102],takeUp);
    exit[1]+=.042*sin(pi*takeUp);
    const tail=rightTail(exit,p);
    const approach=blend(exit,tail[0],-.32);
    append([right,slotY,front+.048],approach,exit);
    append(...tail,24);

    // The held tail stays inside the right eyelet. On release its end clears the
    // rim along the same spline before the whole ribbon is free to fly.
    const held=p<.94 ? leftFront*smooth((p-.85)/.09)
      : mix(leftFront,mix(rightBack,rightMouth,.25),smooth((p-.94)/.06));
    const cut=mix(held,rightFront+.050,smooth(release/eyeletExit));
    const travel=clamp((release-eyeletExit)/(1-eyeletExit));
    function distance(t){return mix(cut,total,t);}
    function sample(t){
      const at=distance(t);
      let lo=0,hi=lengths.length-1;
      while(hi-lo>1){
        const mid=(hi+lo)>>1;
        if(lengths[mid]<at)lo=mid;else hi=mid;
      }
      return blend(points[lo],points[hi],(at-lengths[lo])/(lengths[hi]-lengths[lo]));
    }
    function clearance(t){
      const at=distance(t);
      const away=Math.min(Math.max(leftFront-at,at-leftBack,0),Math.max(rightBack-at,at-rightFront,0));
      return smooth(away/.077);
    }
    const root=sample(0);
    const unfurl=smooth(travel/.22);
    const descent=smooth((travel-.19)/.61);
    const foldCenter=.04+1.19*smooth((travel-.05)/.65);
    const foldStrength=smooth(travel/.13)*(1-smooth((travel-.71)/.26));
    function foldAt(t){
      const distance=t-foldCenter;
      return Math.exp(-18*distance**2)*foldStrength;
    }
    function curve(t){
      const [x,y,z]=sample(t);
      const fold=foldAt(t),phase=(t-foldCenter)*3.5*pi;
      const span=root[1]-.20*t+.085*sin(pi*t);
      const curl=descent*t**3;
      return [x+(x-root[0])*.10*unfurl+.24*t*unfurl+.35*travel+1.26*travel**2-.18*curl+.039*cos(phase)*fold,
        mix(y,span,unfurl)-.34*sin(pi*travel)+.19*descent+.35*curl+.12*sin(phase)*fold,
        z+.49*travel+.14*cos(phase)*fold];
    }
    ribbonStrip(curve,t=>.056+.030*clearance(t),
      t=>(.13*sin(3*pi*t)+foldAt(t)*1.14*sin((t-foldCenter)*3.5*pi)+descent*.63*t**3)*clearance(t),
      4,t=>4.76+(distance(t)-total)*3.92,124,.022,.012*smooth(release/eyeletExit),
      t=>smooth(Math.max(leftFront-distance(t),distance(t)-rightFront)/.046));
  }
  function software(){
    const g=flat,scale=canvas.width/canvas.clientWidth;
    g.setTransform(scale,0,0,scale,0,0);g.clearRect(0,0,canvas.clientWidth,canvas.clientHeight);
    triangles.sort((a,b)=>a.reduce((s,p)=>s+p.z,0)-b.reduce((s,p)=>s+p.z,0));
    for(const [a,b,c] of triangles){
      const k=a.k, paper=k<2, satin=k===4;
      const light=Math.abs(a.normal[2]*.6-a.normal[1]*.5-a.normal[0]*.35);
      const val=paper?247+6*light:k===2?193+41*light:k===3?65:k===10?87+75*light:20+13*light;
      g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.lineTo(c.x,c.y);g.closePath();
      g.fillStyle='rgb('+[val,val*.988,val*.99].map(Math.round).join(',')+')';g.fill();g.strokeStyle=g.fillStyle;g.lineWidth=.64;g.stroke();
      if(paper||satin){
        const screenArea=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
        const weaveArea=(b.u-a.u)*(c.v-a.v)-(b.v-a.v)*(c.u-a.u);
        const reverse=satin&&screenArea*weaveArea<0;
        const uv=p=>paper?[(k+p.u)*512,p.v*512]:[p.u*512,512+(reverse?1-p.v:p.v)*128];
        const [u,v]=uv(a),[u1,v1]=uv(b),[u2,v2]=uv(c);
        const i=u1-u,j=v1-v,m=u2-u,n=v2-v,det=i*n-j*m;
        if(!det)continue;
        const xx=((b.x-a.x)*n-(c.x-a.x)*j)/det,xy=((b.y-a.y)*n-(c.y-a.y)*j)/det;
        const yx=(i*(c.x-a.x)-m*(b.x-a.x))/det,yy=(i*(c.y-a.y)-m*(b.y-a.y))/det;
        g.save();g.clip();g.transform(xx,xy,yx,yy,a.x-xx*u-yx*v,a.y-xy*u-yy*v);
        g.globalAlpha=1;
        if(paper)g.drawImage(atlas,0,0,1024,1024);else for(let rep=Math.floor(Math.min(u,u1,u2)/512);rep<=Math.floor(Math.max(u,u1,u2)/512);rep++)g.drawImage(atlas,0,1024,1024,256,rep*512,512,512,128);
        g.restore();
      }
    }
  }
  function render(time){
    pending=0;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const ratio=Math.min(2,devicePixelRatio||1);
    if(!three&&(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio))){
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    }
    pixelsPerUnit=Math.min(w*.58,h*.49);
    bagScale=mix(1.10,1.16,clamp((w-240)/230));
    size.width=pixelsPerUnit*bagScale;size.height=size.width*height;
    cx=w*.50;
    if(three){
      three.frame({w,h,pixelsPerUnit,bagScale,angle,tilt,pose,time,top,lip:depth(0)});
      const geometryKey=[pose.pull,pose.x,pose.y,pose.drop,pose.opening,pose.gap,
        ...(pose.aimX===undefined?[]:[pose.aimX,pose.aimY,pose.gripFollow,pose.focus,pose.charge,angle,tilt,w,h])].join('/');
      if(builtPose!==geometryKey){
        three.beginGeometry();
        body();cord();ribbon();
        three.updateGeometry();
        builtPose=geometryKey;
      }
      three.draw();
      placeGrip(three.project(tailAnchor));
      if(aperture()>0)positionMouth();
      if(pose.opening>0&&pose.drop>=.99)grip.style.visibility='hidden';
      else grip.style.visibility='';
      return;
    }
    // Fit the opening around the base even on the offline WebGL/Canvas renderer.
    cy=0;
    let bottom=0;
    for(const x of [-.5,.5])for(const z of [-.165,.165])
      bottom=Math.max(bottom,project([x,top+height,z])[1]);
    cy=h*.82-bottom;
    if(pose.framing)cy+=(h*.665-mouth()[1])*pose.framing;
    portableBurst.draw(w,h,pose.effectAge,mouth());
    vertices=[];triangles=[];
    const shadowKey=[pose.pull,pose.x,pose.y,pose.opening,pose.gap,pose.drop,pose.aimX,pose.aimY,pose.gripFollow].join('/');
    if(gl && shadowPose!==shadowKey){
      shadowPose='';shadeMask.clearRect(0,0,384,384);
      shadeMask.filter='blur(5px)';shadeMask.fillStyle='#000';
    }
    body();cord();ribbon();
    placeGrip(project(tailAnchor));
    if(gl && !shadowPose){
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,shadowTexture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,shadow);
      gl.activeTexture(gl.TEXTURE0);shadowPose=shadowKey;
    }
    if(gl){
      gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES,0,vertices.length/10);
    }else software();
    if(aperture()>0)positionMouth();
  }
  function mouth(){return (three?.project||project)([0,top+.019,0]);}
  function makePortableBurst(){
    const layer=document.createElement('canvas');
    layer.className='pack-portable-burst';
    layer.setAttribute('aria-hidden','true');layer.hidden=true;canvas.before(layer);
    const ctx=layer.getContext('2d'),plume=document.createElement('canvas');
    plume.width=320;plume.height=200;
    const ink=plume.getContext('2d'),pixels=ink.createImageData(plume.width,plume.height);
    for(let y=0;y<plume.height;y++)for(let x=0;x<plume.width;x++){
      const v=1-y/plume.height,u=(x/plume.width-.5)/(.064+.55*v);
      const silver=Math.exp(-9*(u+.32)**2),gold=Math.exp(-15*(u-.52)**2);
      const core=1.3*Math.exp(-3.4*u*u-6*v),sum=silver+gold+core;
      const band=.71+.29*(.5+.5*Math.cos(u*22))**3;
      const alpha=clamp(sum*band*(1-smooth((v-.37)/.63)));
      if(alpha<.002)continue;
      const i=4*(y*plume.width+x);
      pixels.data[i]=255*(.82*silver+gold+core)/sum;
      pixels.data[i+1]=255*(.90*silver+.83*gold+.98*core)/sum;
      pixels.data[i+2]=255*(silver+.60*gold+.90*core)/sum;
      pixels.data[i+3]=245*alpha;
    }
    ink.putImageData(pixels,0,0);
    return {draw(w,h,age,[mx,my]){
      layer.hidden=age===undefined||age>=1.5;
      if(layer.hidden)return;
      if(layer.width!==w||layer.height!==h){layer.width=w;layer.height=h;}
      ctx.clearRect(0,0,w,h);
      ctx.globalAlpha=1-smooth((age-.78)/.72);
      const rise=my*(1.24+.10*smooth(age/.20));
      ctx.drawImage(plume,mx-w*.57,my-rise,w*1.14,rise);
      const drift=(1-Math.exp(-1.6*age))/1.6;
      for(let i=0;i<54;i++){
        const a=i*2.39996,spin=a+age*(3+i%9),gleam=.5+.5*Math.cos(spin);
        const x=mx+Math.cos(a)*w*(.49+(i*.415%1)*.93)*drift;
        const y=my-h*((.69+(i*.337%1)*1.02)*drift-.51*age*age);
        const size=w*(.006+(i*.754%1)*.010);
        ctx.save();ctx.translate(x,y);ctx.rotate(a+age*(i%6-2));ctx.scale(.18+.82*Math.abs(Math.sin(spin)),1);
        const value=Math.round(85+168*gleam);
        ctx.fillStyle=i%2?'rgb('+value+' '+Math.round(value*.86)+' '+Math.round(value*.64)+')':'rgb('+value+' '+value+' '+value+')';
        ctx.beginPath();ctx.moveTo(-size,-size*.5);ctx.lineTo(size*.87,-size*.35);
        ctx.lineTo(size*.6,size*.6);ctx.lineTo(-size*.92,size*.37);ctx.fill();ctx.restore();
      }
      ctx.globalAlpha=1;
    }};
  }
  function positionMouth(){
    const [x,y]=mouth(), projectPoint=three?.project||project;
    const [ax,ay]=projectPoint([-.468,top,depth(0)]),[bx,by]=projectPoint([.468,top,depth(0)]);
    stage.style.setProperty('--mouth-x',x.toFixed(1)+'px');
    stage.style.setProperty('--mouth-y',y.toFixed(1)+'px');
    stage.style.setProperty('--lip-min-x',Math.min(ax,bx).toFixed(1)+'px');
    stage.style.setProperty('--lip-max-x',Math.max(ax,bx).toFixed(1)+'px');
    stage.style.setProperty('--lip-left',(ax<bx?ay:by).toFixed(1)+'px');
    stage.style.setProperty('--lip-right',(ax<bx?by:ay).toFixed(1)+'px');
  }
  let gripX,gripY;
  function placeGrip([x,y]){
    if(gripX!==undefined&&Math.hypot(x-gripX,y-gripY)<=.5)return;
    gripX=x;gripY=y;
    grip.style.setProperty('--grip-x',x.toFixed(2)+'px');
    grip.style.setProperty('--grip-y',y.toFixed(2)+'px');
  }
  function repaint(){if(!pending)pending=requestAnimationFrame(render);}
  const resize=new ResizeObserver(repaint);
  resize.observe(canvas);
  window.addEventListener('pagehide',event=>{
    if(event.persisted)return;
    resize.disconnect();cancelAnimationFrame(pending);three?.dispose();
  });
  return {canvas,rest,size,eyeletExit,
    mouth,
    flush(){cancelAnimationFrame(pending);render(performance.now());},
    paint(next){pose=next;repaint();},
    shade(yaw,pitch){angle=yaw;tilt=pitch*pi/180;repaint();},
    burst(){three?.burst();},
    clearBurst(){three?.clearBurst();},
    hover(x,y){three?.hover(x,y);},
    setIdle(value){three?.setIdle(value);},
  };
};
