/* One depth-tested scene for paper, cord and cloth. Dimensions are in bag widths. */
window.createShoppingBag = function createShoppingBag(canvas, createRenderer) {
  const grip=document.getElementById('ribbon-grip');
  const stage=canvas.closest('#pack-view');
  const size={width:0,height:0};
  const rest={pull:0,x:0,y:0,drop:0,opening:0};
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
    try { three=createRenderer(canvas, repaint); }
    catch(error){
      console.warn('Three.js bag renderer unavailable',error);
      const fallback=canvas.cloneNode();
      canvas.replaceWith(fallback);
      canvas=fallback;
    }
  }
  const gl=three?null:canvas.getContext('webgl',{antialias:true,alpha:true,premultipliedAlpha:false});
  const flat=gl||three?null:canvas.getContext('2d');
  canvas.dataset.renderer=three?'three':gl?'webgl':'canvas';
  let angle=-.24,tilt=-.14,pose=rest,pending=0;
  let pixelsPerUnit=1,cx=0,cy=0,rows=[],triangles=[],vertices=[];
  let program,buffer,texture,shadowTexture,language;
  const shadow=document.createElement('canvas');
  shadow.width=shadow.height=384;
  const shadeMask=shadow.getContext('2d');
  let shadowPose='', builtPose, tailAnchor;
  const atlas=document.createElement('canvas');
  atlas.width=atlas.height=1024;
  // Sample only blank stock and the printed wordmark from the reference. Handles,
  // ribbons, seams and their shadows are produced by the moving geometry.
  const reference=new Image();
  function ink(){
    language=document.documentElement.lang;
    const g=atlas.getContext('2d');
    // Two square paper prints and a repeat of the woven brand ribbon.
    g.fillStyle='#f7f4f1';g.fillRect(0,0,1024,512);
    g.textAlign='center';g.textBaseline='middle';g.fillStyle='#171719';
    g.font='bold 24px Arial';g.fillText('S H E I N',205,272);
    g.font='21px Arial';g.fillText('S T Y L E',315,272);
    if(reference.naturalWidth){
      g.drawImage(reference,170,628,155,172,0,0,512,512);
      const mark=document.createElement('canvas');mark.width=403;mark.height=67;
      const mg=mark.getContext('2d');mg.drawImage(reference,331,715,403,67,0,0,403,67);
      const pixels=mg.getImageData(0,0,403,67);
      for(let i=0;i<pixels.data.length;i+=4){
        const coverage=clamp((194-pixels.data[i])/106);
        pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=22;
        pixels.data[i+3]=Math.round(255*coverage);
      }
      mg.putImageData(pixels,0,0);g.drawImage(mark,138,239,236,40);
    }
    const labels=[...document.querySelectorAll('#bag-contents strong,#bag-contents li')].map(n=>n.textContent);
    labels.forEach((text,i)=>{g.font=(i?'18px':'bold 24px')+' Arial';g.fillText(text,768,155+i*44);});
    g.fillStyle='#242125';g.fillRect(0,512,1024,512);
    g.fillStyle='#e9e6df';g.font='600 52px Arial';g.fillText('S H E I N',256,576);
    if(three)three.print(atlas);
    if(gl){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);gl.generateMipmap(gl.TEXTURE_2D);}
  }
  function initGPU(){
    const vertex='attribute vec4 p;attribute vec3 n;attribute vec3 uvk;varying vec3 normal;varying vec3 surface;void main(){gl_Position=p;normal=n;surface=uvk;}';
    const fragment=`precision mediump float;
      varying vec3 normal;varying vec3 surface;uniform sampler2D print;uniform sampler2D silhouette;
      void main(){
        vec3 n=normalize(normal); if(n.z<0.)n=-n;
        vec3 light=normalize(vec3(-.5,-.65,.85));float d=dot(n,light);
        vec3 h=normalize(light+vec3(0.,0.,1.));
        float k=surface.z;vec2 uv=surface.xy;vec3 col;
        if(k<1.5){
          vec2 st=vec2((clamp(uv.x,.001,.999)+k)*.5,clamp(uv.y,.001,.999)*.5);
          col=texture2D(print,st).rgb*(.84+.18*d+.018*sin(uv.x*9.)-.03*uv.y);
          float grain=fract(sin(dot(floor(uv*350.),vec2(15.13,4.79)))*43.47);
          col+=.012*(grain-.5);
          if(k<.5)col*=1.-.25*texture2D(silhouette,uv).a;
        }else if(k<2.5){col=vec3(.85,.83,.82)*(.76+.23*d);}
        else if(k<3.5){col=vec3(.33,.31,.31)*(.76+.24*d);}
        else if(k<5.5){
          vec3 dye=k<4.5?texture2D(print,vec2(fract(uv.x)*.498+.001,.502+uv.y*.121)).rgb:vec3(.12,.11,.12);
          float gloss=pow(max(dot(n,h),0.),15.);
          col=dye*(.64+.35*d)+vec3(.21,.20,.20)*gloss;
          col+=.015*sin(uv.y*125.+uv.x*55.)+.035*pow(abs(2.*uv.y-1.),12.);
        }else if(k<6.5){
          float braid=sin(uv.x*210.+uv.y*32.)*sin(uv.x*210.-uv.y*32.);
          col=vec3(.09,.085,.09)*(.95+.38*d+.17*braid)+.14*pow(max(dot(n,h),0.),18.);
        }else {col=vec3(.12,.11,.12)+.24*pow(max(dot(n,h),0.),12.);}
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
  reference.onload=()=>{ink();repaint();};
  reference.src=window.photoPack?.paperReference || './assets/shopping-bag/bag-portrait.jpg';
  function rotate([x,y,z]){
    const d=z*cos(angle)-x*sin(angle);
    return [x*cos(angle)+z*sin(angle),y*cos(tilt)-d*sin(tilt),y*sin(tilt)+d*cos(tilt)];
  }
  function project(p){
    const [x,y,z]=rotate(p),w=1-z/3.4;
    return [cx+pixelsPerUnit*x/w,cy+pixelsPerUnit*y/w,z,w];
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
      if(j){for(let i=0;i<nx;i++){tri(rows[i],row[i],rows[i+1]);tri(row[i],row[i+1],rows[i+1]);}}
      rows=row;
    }
  }
  const top=-.23,height=.78;
  function depth(v){return mix(.001+.139*pose.opening,.165,v);}
  function skin(u,v,side){
    const bulge=.014*sin(pi*u)*sin(pi*v);
    return [(u-.5)*mix(.94,1,v),top+height*v,side*(depth(v)+bulge)];
  }
  function body(){
    for(const s of [-1,1]){
      patch(8,6,s===1?0:1,(u,v)=>skin(s===1?u:1-u,v,s));
      for(const half of [-1,1]){
        patch(2,5,2,(u,v)=>{
          const fold=(1-u)*mix(.032*pose.opening,.013,v);
          return [s*(mix(.47,.5,v)-fold),top+height*v,half*u*depth(v)];
        });
      }
    }
    patch(1,1,2,(u,v)=>[(u-.5),top+height,(v-.5)*.33]);
    if(pose.opening>.003)patch(6,4,3,(u,v)=>[(u-.5)*(.94-.16*(1-Math.abs(2*v-1))*(1-pose.opening)),top+.002+.08*pose.opening*sin(pi*v), (v*2-1)*depth(0)]);
  }
  function cord(){
    const z=depth(.075)+.004;
    // A single braided loop, anchored through two eyelets on the front lip.
    function curve(t){return [-.265*cos(pi*t),top+.058-.43*sin(pi*t),z-.091*sin(pi*t)];}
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
  // Each silk length is a two-sided curved strip with a shallow transverse crown.
  function silk(curve,width,twist,kind,repeat,segments=32,biasCut=false){
    const edgeA=[],edgeB=[];
    function cast(vertex){
      let [x,y,z]=vertex.world;
      const delta=z-depth(clamp((y-top)/height));
      x+=delta*.34;y+=delta*.48;
      const v=(y-top)/height;
      return [384*(.5+x/mix(.94,1,clamp(v))),384*v];
    }
    const sections=[];
    for(let i=0;i<=segments;i++){
      const t=i/segments,p=curve(t),tangent=unit(sub(curve(clamp(t+.001)),curve(clamp(t-.001))));
      const side=unit(cross([0,0,1],tangent)),normal=unit(cross(tangent,side));
      const theta=twist(t),widthAxis=side.map((x,k)=>x*cos(theta)+normal[k]*sin(theta));
      const face=unit(cross(tangent,widthAxis));
      const row=[];
      for(let j=0;j<=6;j++){
        const v=j/6,s=2*v-1;
        const cut=biasCut ? smooth((t-.90)/.10)*s*.019 : 0;
        const n=unit(face.map((x,k)=>x+widthAxis[k]*s*.31));
        row.push(vertex(p.map((x,k)=>x+tangent[k]*cut+widthAxis[k]*s*width(t)*.5+face[k]*(1-s*s)*width(t)*.087),n,t*repeat,v,kind));
      }
      if(gl){edgeA.push(cast(row[0]));edgeB.push(cast(row[6]));}
      if(i)for(let j=0;j<6;j++){tri(sections[j],row[j],sections[j+1],true);tri(row[j],row[j+1],sections[j+1],true);}
      sections.splice(0,sections.length,...row);
    }
    if(gl && shadowPose===''){
      shadeMask.beginPath();
      [...edgeA,...edgeB.reverse()].forEach(([x,y],i)=>i?shadeMask.lineTo(x,y):shadeMask.moveTo(x,y));
      shadeMask.closePath();shadeMask.fill();
    }
  }
  function ribbon(){
    const p=clamp(pose.pull),fall=smooth(pose.drop),lip=depth(0);
    const knot=[.008+.053*p,top+.073-.018*p,lip+.044+.026*p];
    // A laced ribbon passes through two narrow slots at the centre of each wall.
    // Its flat bridge on the back joins the two legs running through the bag.
    const rowY=top+.037, slotZ=depth(.037/height)+.001;
    const slotX=.058;
    patch(10,4,5,(u,v)=>[(2*u-1)*slotX,rowY+(v-.5)*.030,-slotZ-.004-.009*sin(pi*u)]);
    for(const sign of [-1,1]){
      for(const wall of [-1,1]){
        patch(14,3,7,(u,v)=>[sign*slotX+(.005+v*.003)*cos(2*pi*u),
          rowY+(.017+v*.003)*sin(2*pi*u),wall*(slotZ+.002)]);
      }
      patch(14,4,5,(u,v)=>[sign*(slotX-.004*sin(pi*u)),rowY+(v-.5)*.028+.025*fall*sin(pi*u),
        mix(-slotZ-.005,slotZ+.005,u)]);
      const anchor=[sign*slotX,rowY,slotZ+.004];
      const fastener=blend(knot,[sign*slotX,rowY+.011,slotZ+.012],fall);
      silk(t=>{const a=blend(anchor,fastener,t);a[2]+=.014*sin(t*pi);return a;},()=>.032,()=>.12,5,1,10);
      const slide=smooth(sign===1?p:clamp((p-.20)/.80));
      const remain=(1-slide)*(1-fall);
      if(remain>.008){
        silk(t=>{
          const arch=sin(pi*t);
          return [knot[0]+sign*(.012+.201*remain*arch),
            knot[1]-.053*arch*remain+.043*sin(2*pi*t)*remain,
            knot[2]+(.056*sin(2*pi*t)+.022*arch)*remain];
        },t=>(.058+.035*sin(pi*t))*Math.sqrt(remain),t=>sign*(.20+.88*cos(pi*t)),4,.97);
      }
      const endTied=sign===1?[.298,top+.60,depth(.78)+.029]:[-.247,top+.278,depth(.4)+.026];
      const endPulled=sign===1?[endTied[0]+pose.x,endTied[1]+pose.y-.08*p,endTied[2]+.075*p]:[-.254-.078*p,top+.28+.075*p,depth(.5)+.042];
      const end=blend(endPulled,[sign*(.30+.024*sin(fall*pi*2)),top+(sign===1?.74:.59),depth(.9)+.046],fall);
      const root=blend(knot,fastener,fall);
      function tail(t){
        const q=blend(root,end,t),curve=sin(pi*t);
        q[0]+=sign*(.052*(1-p)+.065*fall)*curve + .032*sin(3*pi*t)*sin(pi*fall);
        q[1]+=(.116*(1-fall)*p+.034*(1-p))*curve;
        q[2]+=(.062+.053*p+.037*fall)*curve;
        return q;
      }
      silk(tail,t=>(.031+.064*smooth(t/.20))*(1-.14*t),t=>sign*(.17+.65*sin(pi*t*1.35+.28)+.74*fall*t),4,sign===1?2.28:1.16,32,true);
      if(sign===1)tailAnchor=tail(.92);
    }
    const wrap=(1-smooth((p-.5)/.5))*(1-fall);
    if(wrap>.003)patch(18,6,5,(t,v)=>{
      const radius=(.030-.008*p)*Math.sqrt(wrap)*(.84+.16*Math.abs(v*2-1));
      return [knot[0]+(v-.5)*.057*wrap,knot[1]+radius*cos(2*pi*t)+(v-.5)*.013,knot[2]+radius*sin(2*pi*t)+.008];
    });
  }
  function software(){
    const g=flat,scale=canvas.width/canvas.clientWidth;
    g.setTransform(scale,0,0,scale,0,0);g.clearRect(0,0,canvas.clientWidth,canvas.clientHeight);
    triangles.sort((a,b)=>a.reduce((s,p)=>s+p.z,0)-b.reduce((s,p)=>s+p.z,0));
    for(const [a,b,c] of triangles){
      const k=a.k, paper=k<2, satin=k===4;
      const light=Math.abs(a.normal[2]*.6-a.normal[1]*.5-a.normal[0]*.35);
      const val=paper?222+20*light:k===2?180+42*light:k===3?65:24+31*light;
      g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.lineTo(c.x,c.y);g.closePath();
      g.fillStyle='rgb('+[val,val*.988,val*.99].map(Math.round).join(',')+')';g.fill();g.strokeStyle=g.fillStyle;g.lineWidth=.64;g.stroke();
      if(paper||satin){
        const uv=p=>paper?[(k+p.u)*512,p.v*512]:[p.u*512,512+p.v*128];
        const [u,v]=uv(a),[u1,v1]=uv(b),[u2,v2]=uv(c);
        const i=u1-u,j=v1-v,m=u2-u,n=v2-v,det=i*n-j*m;
        if(!det)continue;
        const xx=((b.x-a.x)*n-(c.x-a.x)*j)/det,xy=((b.y-a.y)*n-(c.y-a.y)*j)/det;
        const yx=(i*(c.x-a.x)-m*(b.x-a.x))/det,yy=(i*(c.y-a.y)-m*(b.y-a.y))/det;
        g.save();g.clip();g.transform(xx,xy,yx,yy,a.x-xx*u-yx*v,a.y-xy*u-yy*v);
        g.globalAlpha=paper?.88:.55;
        if(paper)g.drawImage(atlas,0,0);else for(let rep=Math.floor(Math.min(u,u1,u2)/512);rep<=Math.floor(Math.max(u,u1,u2)/512);rep++)g.drawImage(atlas,0,512,512,128,rep*512,512,512,128);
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
    if(language!==document.documentElement.lang)ink();
    pixelsPerUnit=Math.min(w*.77,h*.725);size.width=pixelsPerUnit;size.height=pixelsPerUnit*height;
    cx=w*.485;cy=h*.49;
    if(three){
      if(builtPose!==pose){
        three.beginGeometry();
        body();cord();ribbon();
        three.updateGeometry();
        builtPose=pose;
      }
      three.draw({w,h,pixelsPerUnit,angle,tilt,pose,time,top,lip:depth(0)});
      placeGrip(three.project(tailAnchor));
      if(pose.pull>.65&&pose.drop===0){
        const [x,y]=three.project([0,top,depth(0)]);
        stage.style.setProperty('--mouth-x',x.toFixed(1)+'px');
        stage.style.setProperty('--mouth-y',y.toFixed(1)+'px');
      }
      return;
    }
    vertices=[];triangles=[];
    const shadowKey=[pose.pull,pose.x,pose.y,pose.opening,pose.drop].join('/');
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
  }
  function placeGrip([x,y]){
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
  return {canvas,rest,size,
    mouth(){return (three?.project||project)([0,top,depth(0)]);},
    paint(next){pose=next;repaint();},
    shade(yaw,pitch){angle=yaw;tilt=pitch*pi/180;repaint();},
    burst(){three?.burst([0,top,depth(0)]);},
    setIdle(value){three?.setIdle(value);},
  };
};
