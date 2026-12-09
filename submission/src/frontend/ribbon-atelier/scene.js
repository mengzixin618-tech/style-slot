/* A time-addressable paper theatre. The same drawing serves playback, scrubbing and replay. */
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = v => Math.max(0, Math.min(1, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, t) => { const f = clamp((t-a)/(b-a)); return f*f*(3-2*f); };
  const point = (a,b,t) => [mix(a[0],b[0],t),mix(a[1],b[1],t)];

  // Sampling in material distance keeps the weave and the ends moving along the bends.
  function spline(knots, count=84) {
    const raw = [knots[0]], distance = [0];
    for (let i=0;i<knots.length-1;i++) {
      const a=knots[Math.max(0,i-1)], b=knots[i], c=knots[i+1], d=knots[Math.min(i+2,knots.length-1)];
      for (let j=1;j<=10;j++) {
        const t=j/10, k=t*t, l=k*t;
        const p=b.map((v,n)=>.5*((2*v)+(-a[n]+c[n])*t+(2*a[n]-5*v+4*c[n]-d[n])*k+(-a[n]+3*v-3*c[n]+d[n])*l));
        const last=raw[raw.length-1];
        distance.push(distance[distance.length-1]+Math.hypot(p[0]-last[0],p[1]-last[1]));
        raw.push(p);
      }
    }
    const out=[], total=distance[distance.length-1];
    let index=1;
    for(let i=0;i<=count;i++) {
      const s=total*i/count;
      while(index<distance.length-1 && distance[index]<s) index++;
      out.push(point(raw[index-1],raw[index],(s-distance[index-1])/(distance[index]-distance[index-1] || 1)));
    }
    return out;
  }
  const freeKeys = [
    [2.73, [[494,249],[499,248],[516,252],[546,265],[594,275],[649,259],[704,241],[735,225]]],
    [3.02, [[496,249],[505,244],[520,239],[547,249],[577,255],[621,244],[674,221],[728,216],[745,221]]],
    [3.38, [[507,239],[519,211],[540,197],[551,204],[579,211],[631,206],[680,211],[727,220],[742,217]]],
    [3.89, [[486,212],[466,192],[477,171],[513,161],[555,171],[600,189],[646,196],[704,201],[739,212]]],
    [4.38, [[430,210],[413,193],[426,164],[465,141],[501,138],[541,157],[585,178],[647,180],[709,195]]],
    [5.02, [[351,239],[330,214],[341,173],[382,143],[436,130],[480,127],[531,140],[579,159],[634,165],[680,191],[698,218]]],
    [5.68, [[284,269],[265,235],[278,184],[321,143],[381,111],[441,95],[502,96],[565,117],[614,140],[667,160],[700,198],[706,241]]],
    [6.30, [[232,280],[224,231],[255,183],[312,139],[371,101],[432,77],[493,70],[545,78],[598,102],[652,142],[695,192],[709,238],[700,274]]],
    [7.36, [[230,287],[225,233],[258,185],[312,140],[373,104],[431,82],[491,75],[546,82],[602,108],[654,144],[690,186],[710,234],[700,281]]]
  ].map(([time,knots])=>[time,spline(knots)]);
  const starts=[3.35,4.38,5.02,5.62], slots=[.145,.365,.595,.822];
  function freedCloth(t, follow) {
    let i=1;
    while(i<freeKeys.length-1 && t>freeKeys[i][0]) i++;
    const [ta,a]=freeKeys[i-1], [tb,b]=freeKeys[i];
    const p=clamp((t-ta)/(tb-ta)), blend=p*.72 + p*p*(3-2*p)*.28;
    return a.map((v,j)=>{
      const xy=point(v,b[j],blend), u=j/(a.length-1);
      xy[1]+=Math.sin(14*u-7*t)*3*follow*Math.sin(Math.PI*p)*smooth(0,.35,u);
      // Each next ticket sits on a fold still inside the bag. Its grommet and the
      // cloth sample below share one position all the way out, including on rewind.
      for(let k=0;k<slots.length;k++){
        const distance=(u-slots[k])/.135;
        if(Math.abs(distance)>1.75)continue;
        const gather=smooth(starts[k]-.43,starts[k]-.06,t)*(1-smooth(starts[k],starts[k]+.68,t));
        const influence=Math.exp(-2*distance*distance)*gather;
        xy[0]=mix(xy[0],476+k*6+(u-slots[k])*138,influence);
        xy[1]=mix(xy[1],249+(u-slots[k])*8,influence);
      }
      return xy;
    });
  }
  function grainTile() {
    const tile=document.createElement('canvas'); tile.width=tile.height=192;
    const c=tile.getContext('2d'), pixels=c.createImageData(192,192); let state=14251;
    for(let i=0;i<pixels.data.length;i+=4){
      state=(Math.imul(state,1664525)+1013904223)>>>0;
      pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=(state>>>30)===0?255:47;
      pixels.data[i+3]=(state>>>24)%27;
    }
    c.putImageData(pixels,0,0); return tile;
  }
  const paperGrain=grainTile();
  const art=[
    // Lapels, sleeves and the darted front of a jacket.
    ['VESTE','M-9 -22 L-19 -17 -26 10 -18 13 -13 -2 -14 20 -2 22 1 14 4 22 17 19 14 -3 20 11 27 8 18 -18 8 -22 0 -18 Z M-8 -21 L-10 -12 -5 -8 -8 -5 1 9 0 17 M8 -21 L11 -13 5 -9 8 -6 0 7 M-10 7 L-5 8 M8 7 L13 6 M-19 -15 L-16 -9 M17 -15 L14 -9'],
    ['JUPE','M-11 -15 Q0 -13 12 -16 L14 -12 Q16 3 25 17 Q18 22 13 19 Q7 23 2 20 Q-5 23 -9 20 Q-17 23 -24 18 Q-18 4 -13 -12 Z M-13 -12 Q0 -9 14 -12 M-9 -9 Q-11 7 -16 18 M-3 -9 L-6 19 M3 -9 L5 20 M9 -10 Q10 5 14 18'],
    ['SOULIERS','M-24 7 Q-22 4 -17 6 L-8 9 Q-2 10 4 -7 Q6 -14 12 -13 L17 -4 15 13 12 13 11 1 Q5 13 -1 16 Q-7 18 -22 14 Q-27 12 -24 7 Z M-24 12 Q-10 16 -3 14 Q4 11 9 -1 M-1 -3 Q4 -7 7 -16 Q10 -21 15 -19 L20 -11 18 3 16 3 M-10 3 Q-6 0 -1 -3'],
    ['SAC','M-19 -5 Q0 -9 20 -4 L24 18 Q4 24 -21 19 Z M-12 -6 Q-11 -22 -1 -22 Q10 -23 12 -6 M-9 -6 Q-8 -18 -1 -19 Q7 -19 9 -6 M-18 -3 Q-1 5 19 -2 M-18 1 L-16 16 Q0 20 20 16 M-3 0 L2 0 2 5 -3 5 Z']
  ].map(([name,line])=>({name,shape:new Path2D(line)}));

  window.createRibbonStage = function(canvas, tuning) {
    const c=canvas.getContext('2d',{alpha:false});
    const grain=c.createPattern(paperGrain,'repeat');
    const path=d=>new Path2D(d);
    function gradient(x,y,u,v,stops) {
      const g=c.createLinearGradient(x,y,u,v);
      stops.forEach(([n,color])=>g.addColorStop(n,color)); return g;
    }
    function fill(d,paint,edge,width=1) {
      const p=typeof d==='string'?path(d):d;
      c.fillStyle=paint;c.fill(p);
      if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke(p);}
    }
    function line(d,paint,w=1) {
      c.strokeStyle=paint;c.lineWidth=w;c.stroke(typeof d==='string'?path(d):d);
    }
    function glow(x,y,rx,ry,color,end='rgba(70,51,33,0)') {
      c.save();c.translate(x,y);c.scale(rx,ry);
      const g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,color);g.addColorStop(1,end);
      c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
    }
    function oval(x,y,rx,ry,color) {
      c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fillStyle=color;c.fill();
    }
    function type(text,x,y,font,ink,spacing=0) {
      c.save();c.font=font;c.fillStyle=ink;c.textBaseline='middle';
      if(spacing) {
        const widths=[...text].map(a=>c.measureText(a).width);
        let at=x-(widths.reduce((a,b)=>a+b,0)+spacing*(text.length-1))/2;
        for(let i=0;i<text.length;i++){c.fillText(text[i],at,y);at+=widths[i]+spacing;}
      }else{c.textAlign='center';c.fillText(text,x,y);}
      c.restore();
    }
    const backdrop=document.createElement('canvas'); backdrop.width=1536;backdrop.height=864;
    function buildBackdrop() {
      const b=backdrop.getContext('2d'); b.scale(1.6,1.6);
      let g=b.createLinearGradient(0,0,960,540);g.addColorStop(0,'#b4a691');g.addColorStop(.36,'#e1d9ca');g.addColorStop(.67,'#ddd4c5');g.addColorStop(1,'#a99b88');
      b.fillStyle=g;b.fillRect(0,0,960,540);
      b.save();b.translate(500,188);b.scale(1,.72);g=b.createRadialGradient(0,0,0,0,0,470);g.addColorStop(0,'rgba(255,251,238,.72)');g.addColorStop(1,'rgba(255,251,238,0)');b.fillStyle=g;b.fillRect(-600,-600,1200,1200);b.restore();
      // Broad, defocused window mullions frame a clear patch of light behind the bag.
      b.save();b.transform(1,0,-.48,1,0,0);
      for(const [x,wide,strength] of [[90,96,.16],[197,23,.067],[859,77,.11],[1010,140,.14]]){
        g=b.createLinearGradient(x-wide,0,x+wide,0);
        g.addColorStop(0,'rgba(76,59,43,0)');g.addColorStop(.5,'rgba(76,59,43,'+strength+')');g.addColorStop(1,'rgba(76,59,43,0)');
        b.fillStyle=g;b.fillRect(x-wide,-10,2*wide,590);
      }b.restore();
      g=b.createLinearGradient(0,355,0,540);g.addColorStop(0,'rgba(253,248,237,0)');g.addColorStop(.58,'rgba(255,252,240,.40)');g.addColorStop(1,'rgba(251,242,224,.10)');
      b.fillStyle=g;b.fillRect(0,355,960,185);
      b.globalAlpha=.52;b.fillStyle=b.createPattern(paperGrain,'repeat');b.fillRect(0,0,960,540);
    }
    buildBackdrop();
    function handle(open) {
      const d='M377 '+(234+open*9)+' C365 168 397 '+(95+open*13)+' 457 '+(97+open*13)+' C518 '+(96+open*13)+' 557 167 556 '+(241+open*16);
      c.save();c.lineCap='round';line(d,'#6a5d4d',6.1);line(d,'#2c2823',4.8);
      c.setLineDash([1.1,2.1]);line(d,'#897b65',2.8);c.setLineDash([]);c.restore();
    }
    function eye(x,y,working) {
      oval(x,y,working?6.3:4.1,working?8.2:4.5,'#a89b81');
      oval(x-.5,y-.65,working?5.5:3.3,working?7.4:3.6,'#504b42');
      oval(x+.45,y+.35,working?4.7:2.5,working?6.5:2.8,'#24221e');
    }
    function bagInterior(o) {
      const back=221-21*o, front=222+23*o;
      fill('M315 221 Q467 '+(back-8*o)+' 605 '+(back-2)+' L633 '+(back+6)+' 633 433 604 450 315 435 Z',
        gradient(350,170,568,307,[[0,'#f4edda'],[.55,'#d9c9aa'],[1,'#bda985']]));
      fill('M315 221 Q452 '+(back-10)+' 605 '+(back-2)+' L633 '+(back+6)+' 607 '+(front+1)+' Q461 '+(front+12)+' 315 221Z',
        gradient(0,back,0,front+10,[[0,'#a99576'],[.28,'#b9a68a'],[1,'#f1dcc1']]),'#bfb097',.7);
      line('M316 220 Q465 '+(back-10)+' 605 '+(back-2)+' L633 '+(back+6),'#fff6e1',2.1);
      fill('M605 '+back+' L633 '+(back+6)+' 643 432 603 454 606 '+front+' 618 '+(back+11)+' Z',
        gradient(603,0,647,4,[[0,'#9a896b'],[.43,'#e1d1b2'],[.48,'#cbbb9f'],[1,'#a89579']]),'#baac93',.8);
      line('M619 '+(back+12)+' L625 428 604 452','#9b8a70',.75);
    }
    function frontPanel(o) {
      const front=222+23*o, d='M315 221 Q454 '+(front+8*o)+' 606 '+front+' L604 453 Q458 450 302 438 Z';
      fill(d,gradient(307,265,632,401,[[0,'#fffaf0'],[.15,'#f4eddd'],[.5,'#f8f2e5'],[.86,'#eee4d2'],[.98,'#d7c8af'],[1,'#eee4cd']]),'#c8bba3',.8);
      c.save();c.clip(path(d));
      const crease=gradient(0,404,0,448,[[0,'rgba(176,151,113,0)'],[.84,'rgba(170,151,123,.06)'],[1,'rgba(151,131,105,.18)']]);c.fillStyle=crease;c.fillRect(300,402,312,51);
      c.globalAlpha=.78;c.fillStyle=grain;c.fillRect(295,210,340,260);c.restore();
      line('M315 221 Q454 '+(front+8*o)+' 606 '+front,'#fffaf0',2.1);
      line('M304 436 Q458 447 603 451','rgba(255,251,234,.9)',1.2);
      c.save();c.transform(1,.033,0,1,0,-15);
      type('SHEIN STYLE',456,387,'bold 23px Arial','#211f1c',2.5);c.restore();
      eye(377,234+o*9,false);eye(556,241+o*16,false);
      eye(441,242+o*15,true);eye(494,249+o*15,true);
    }
    function cloth(points,opts={}) {
      const {width=16,phase=0,root=false,tip=false,print=false,tilt=1,shade=false}=opts, a=[], b=[];
      let s=0;const travel=[0];
      for(let i=0;i<points.length;i++){
        const p=points[i], prev=points[Math.max(0,i-1)], next=points[Math.min(points.length-1,i+1)];
        const u=i/(points.length-1), dx=next[0]-prev[0],dy=next[1]-prev[1],len=Math.hypot(dx,dy)||1;
        const roll=phase+u*Math.PI*2.7, turn=(.49+.51*Math.abs(Math.cos(roll)));
        let w=width*turn*(root?mix(.36,1,smooth(0,.12,u)):1);
        if(tip)w*=mix(1,.8,smooth(.95,1,u));
        const nx=-dy/len*w*.5,ny=dx/len*w*.5, cut=(tip?smooth(.965,1,u)*w*.42:0);
        a.push([p[0]+nx+cut*dx/len,p[1]+ny+cut*dy/len]);
        b.push([p[0]-nx-cut*dx/len,p[1]-ny-cut*dy/len]);
        if(i){s+=Math.hypot(p[0]-points[i-1][0],p[1]-points[i-1][1]);travel.push(s);}
      }
      function silhouette(){
        c.beginPath(); c.moveTo(...a[0]);for(const p of a)c.lineTo(...p);for(let i=b.length-1;i>=0;i--)c.lineTo(...b[i]);c.closePath();
      }
      c.save();
      if(shade){c.save();c.translate(2.8,4.5);silhouette();c.fillStyle='rgba(73,54,34,.15)';c.fill();c.restore();}
      silhouette();c.fillStyle='#24211f';c.fill();c.clip();
      for(let i=1;i<a.length;i++){
        const u=(i-.5)/(a.length-1),roll=phase+u*8.48;
        const shine=(.07+.93*Math.pow(.5+.5*Math.cos(roll),3))*tuning['cloth.sheen'];
        const h=Math.round(32+46*shine*tilt);
        const g=gradient(...a[i],...b[i],[[0,'#756b5c'],[.08,'rgb('+h+','+(h-3)+','+(h-5)+')'],[.52,'rgb('+(h-8)+','+(h-10)+','+(h-12)+')'],[.88,'#252321'],[1,'#938570']]);
        c.fillStyle=g;c.beginPath();c.moveTo(...a[i-1]);c.lineTo(...a[i]);c.lineTo(...b[i]);c.lineTo(...b[i-1]);c.closePath();c.fill();c.strokeStyle=g;c.lineWidth=.8;c.stroke();
      }
      for(let i=1;i<a.length;i++){
        if(Math.floor(travel[i]/2)===Math.floor(travel[i-1]/2))continue;
        c.beginPath();c.moveTo(...a[i]);c.lineTo(...b[i]);c.strokeStyle='rgba(239,225,204,.12)';c.lineWidth=.45;c.stroke();
      }
      if(print && s>57){
        for(let d=33;d<s-16;d+=64){
          const i=travel.findIndex(v=>v>=d), p=points[i], q=points[i-1];
          const angle=Math.atan2(p[1]-q[1],p[0]-q[0]);c.save();c.translate(...p);c.rotate(angle>1.58||angle< -1.58?angle+Math.PI:angle);
          type('SHEIN',0,0,'bold 6px Arial','#e9e2d4',.85);c.restore();
        }
      }
      c.restore();
    }
    function bow(t,o) {
      const pull=smooth(.84,2.73,t), loop=smooth(.86,2.10,t), swallow=smooth(2.15,2.70,t);
      const lh=[441,242+o*15],rh=[494,249+o*15];
      const leftKnot=point([468+pull*6,241],lh,smooth(1.67,2.30,t));
      const rightKnot=point([468+pull*9,241],rh,smooth(1.86,2.37,t));
      if(swallow<.999){
        const base=[[-57,92],[-45,82],[-32,52],[-19,26],[-4,12]];
        const tail=base.map(([x,y],i)=>[leftKnot[0]+x*(1-swallow)+Math.sin(4*t+i)*.75*pull,leftKnot[1]+y*(1-swallow)]);
        tail.push(leftKnot);cloth(spline(tail,40),{width:17*(1-swallow*.7),phase:.32,root:false,print:true,shade:true});
        const lobe=[[0,1],[-24,-14],[-54,-23],[-64,-12],[-52,2],[-25,4],[0,0]];
        const wrap=lobe.map(([x,y])=>[leftKnot[0]+x*(1-loop*.96),leftKnot[1]+y*(1-loop*.94)]);
        cloth(spline([lh,...wrap],52),{width:18*(1-swallow),root:true,phase:-1.25,shade:true,print:true});
      }
      const rw=[[0,0],[21,-15],[52,-27],[64,-21],[62,-10],[37,0],[11,1],[0,0]];
      const r1=smooth(1.2,2.40,t);
      if(r1<.999)cloth(spline([rh,...rw.map(([x,y])=>[rightKnot[0]+x*(1-r1),rightKnot[1]+y*(1-r1)])],52),{width:18*(1-r1*.7),phase:-.9,root:true,shade:true,print:true});
      const end=spline([[468,243],[483,260],[497,293],[520,325],[539,349],[552,359],[560,371],[560,380]]);
      const mid=spline([[475,244],[497,253],[521,270],[553,290],[582,305],[611,316],[638,319],[660,322]]);
      const full=freeKeys[0][1], first=smooth(.86,1.92,t), last=smooth(1.78,2.73,t);
      const right=end.map((v,i)=>point(point(v,mid[i],first),full[i],last));
      right[0]=rightKnot;
      cloth(right,{width:17,phase:mix(.5,-.45,pull),root:true,tip:true,print:true,shade:t<2.15});
      const tighten=1-smooth(1.94,2.40,t);
      if(tighten>.004){
        const seat=point(leftKnot,rightKnot,.55),x=seat[0],y=seat[1];c.save();c.translate(x,y);c.rotate(.28+.25*pull);c.scale(tighten,tighten);
        fill('M-9 -8 Q-1 -11 8 -7 Q10 2 6 8 Q-2 11 -9 5 Z',gradient(-10,-4,10,5,[[0,'#151412'],[.36,'#6c6252'],[.53,'#413c34'],[1,'#201d19']]),'#36312c',.8);
        for(let j=-5;j<6;j+=2)line('M'+j+' -6 q2 5 -1 12','rgba(234,222,203,.17)',.5);c.restore();
      }
      return right[right.length-1];
    }
    function tag(p,index) {
      const {x,y,angle,scale,lift,cord}=p, dark=index===3;
      c.save();c.translate(x,y);c.scale(scale,scale);c.rotate(angle);c.translate(0,cord);
      const d='M-33 1 L-25 -7 26 -7 34 1 34 81 Q34 84 31 84 L-31 84 Q-34 84 -34 81 Z';
      c.save();c.translate(2.2,2.4);fill(d,dark?'#796c50':'#b9a88b');c.restore();
      const face=dark?gradient(-34,0,35,80,[[0,'#4c4840'],[.5,'#33312e'],[1,'#26241f']]):gradient(-28,-6,34,81,[[0,'#fff9e9'],[.52,'#eee2c9'],[1,'#e2d2b4']]);
      fill(d,face,dark?'#978055':'#ab9776',.85);
      c.save();c.clip(path(d));c.globalAlpha=.83;c.fillStyle=grain;c.fillRect(-35,-8,72,96);c.restore();
      const edge=dark?'#bca680':'#ae9772', ink=dark?'#e6ce9d':'#594a36';
      line('M-28 5 L-22 -1 22 -1 28 5 28 76 -28 76 Z',edge,.65);
      c.save();c.translate(.3,35);c.scale(.86,.86);c.lineJoin='round';c.lineCap='round';
      c.fillStyle=dark?'rgba(227,203,157,.11)':'rgba(176,152,113,.20)';c.fill(art[index].shape);line(art[index].shape,ink,1.05);c.restore();
      type(art[index].name,0,63,'8px Georgia',ink,1.23);
      oval(0,3,3.7,4,'#c8b184');oval(0,3,2.45,2.9,'#40382b');
      c.translate(0,-cord); const bend=5*Math.sin(angle)*lift;
      line('M0 '+(cord+3)+' C'+(-6+bend)+' '+(cord-6)+' -6 -4 -1 -5 Q5 -6 4 0 Q3 7 0 '+(cord+3),'#3d372d',1.45);
      c.restore();
    }
    function cardPoses(t,strip) {
      const angles=[-.49,-.22,.12,.43];
      return starts.map((start,i)=>{
        const phase=t-start, q=smooth(0,.66,phase);
        const attachment=strip[Math.round(slots[i]*(strip.length-1))];
        const wave=phase>0?Math.sin(phase*8.6)*Math.exp(-phase*2.3):0;
        return {x:attachment[0],y:attachment[1],
          angle:mix(-.32+i*.1,angles[i],q)+wave*.29*tuning['tag.swing'],scale:mix(.48,1,q),
          cord:mix(6,11,q),lift:q,visible:phase>=0};
      });
    }
    function draw(t) {
      const w=canvas.width,h=canvas.height; c.setTransform(1,0,0,1,0,0);c.drawImage(backdrop,0,0,w,h);
      const unit=Math.min(w/820,h/520), split=Math.min(1,(w/h)/1.65);
      const zoom=1+.093*tuning['camera.push']*smooth(1.8,3.16,t)*(1-smooth(4.1,6.44,t));
      c.translate(w*.5,h*.5);c.scale(unit*zoom,unit*zoom);c.translate(-478,-265+8*(1-split));
      glow(485,455,204,17,'rgba(74,53,33,.32)');
      glow(495,451,153,6,'rgba(76,53,26,.41)');
      const o=smooth(2.82,3.52,t), strip=t>=2.73?freedCloth(t,tuning['cloth.follow']):null;
      const cards=strip?cardPoses(t,strip):[];
      bagInterior(o);
      const flare=Math.sin(Math.PI*smooth(2.83,5.1,t))*.58*tuning['light.seam'];
      if(flare>0)glow(481,221,147,51,'rgba(255,244,205,'+Math.min(.84,flare)+')','rgba(255,236,194,0)');
      const freeOptions={width:17,root:t<3.15,phase:-.45+smooth(2.73,4.1,t)*1.4 + smooth(4.1,6.5,t)*1.15,print:true,tip:true};
      if(t>=3.25){
        handle(o);
        cloth(strip,freeOptions);
        cards.forEach((p,i)=>{if(p.visible)tag(p,i);});
        frontPanel(o);
        // Only the handle feet are on the front paper; the arch stays behind the cards.
        c.save();c.clip(path('M315 221 Q454 '+(222+31*o)+' 606 '+(222+23*o)+' L604 453 302 438 Z'));handle(o);c.restore();
      }else{
        frontPanel(o);handle(o);
        if(strip)cloth(strip,freeOptions);else bow(t,o);
      }
    }
    return draw;
  };
})();
