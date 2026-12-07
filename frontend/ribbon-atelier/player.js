(() => {
  'use strict';
  const duration=7.36, canvas=document.querySelector('canvas');
  const play=document.querySelector('#play'),seek=document.querySelector('#seek'),time=document.querySelector('#time');
  const speed=document.querySelector('#speed'),sound=document.querySelector('#sound');
  const tuning={'cloth.sheen':1,'cloth.follow':1,'tag.swing':1,'light.seam':1,'camera.push':1};
  const limits={'cloth.sheen':[.4,1.6],'cloth.follow':[.25,1.4],'tag.swing':[.25,1.4],'light.seam':[.2,1.5],'camera.push':[0,1.3]};
  const draw=window.createRibbonStage(canvas,tuning);
  let current=0, rate=1, running=false, frameId=0, previous=0, audio, track, bus, quiet=false;
  const bundle=new URLSearchParams(location.search);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function show() {
    draw(current);
    seek.value=Math.round(current*1000);time.value=current.toFixed(2)+' / 7.36';
    play.textContent=running?'暂停':current>=duration?'重新播放':current>0?'继续播放':'播放开包';
  }
  function setSize() {
    const b=canvas.getBoundingClientRect(), d=Math.min(2,devicePixelRatio||1);
    canvas.width=Math.max(1,Math.round(b.width*d));canvas.height=Math.max(1,Math.round(b.height*d));show();
  }
  new ResizeObserver(setSize).observe(canvas);
  setSize();
  window.__OHMYGAME_TUNING__={set(id,v){
    if(!Object.hasOwn(limits,id)||!Number.isFinite(v))return;
    tuning[id]=Math.min(limits[id][1],Math.max(limits[id][0],v));if(!running)show();
  }};
  if(location.protocol!=='file:')fetch('./tuning.json').then(r=>r.ok?r.json():null).then(file=>{
    for(const item of file?.values??[])window.__OHMYGAME_TUNING__.set(item.id,item.value);
  }).catch(()=>{});

  // Pre-mix the little material sounds. Seeking and half speed use the same sample clock.
  function makeTrack(ctx) {
    const hz=32000, buffer=ctx.createBuffer(2,Math.ceil(duration*hz),hz);
    const L=buffer.getChannelData(0),R=buffer.getChannelData(1);let state=24491;
    function place(start,len,pan,voice){
      const at=Math.round(start*hz),count=Math.min(L.length-at,Math.ceil(len*hz));
      for(let i=0;i<count;i++){
        const f=i/hz, v=voice(f,i/count);
        L[at+i]+=v*Math.sqrt((1-pan)*.5);R[at+i]+=v*Math.sqrt((1+pan)*.5);
      }
    }
    function fabric(at,len,gain,pan,flutter){
      let low=0;
      place(at,len,pan,(t,u)=>{
        state=(Math.imul(state,1664525)+1013904223)>>>0;
        const white=state/2147483648-1, prev=low;
        low+=(white-low)*.18;
        return (low+1.4*(low-prev))*gain*Math.pow(Math.sin(Math.PI*u),1.5)*(.55+.45*Math.sin(t*flutter)**2);
      });
    }
    fabric(.84,1.58,.27,-.03,87);fabric(2.42,.43,.34,.38,115);fabric(2.85,.92,.27,.58,32);fabric(4.32,1.07,.10,-.27,33);
    for(const [i,at] of [3.53,4.56,5.20,5.80].entries()){
      fabric(at-.04,.14,.26,i*.27-.4,115);
      const k=[523.25,659.25,783.99,1046.5][i];
      place(at,.75,i*.24-.36,(t)=>.108*(1-Math.exp(-120*t))*Math.exp(-9*t)*(Math.sin(k*t*2*Math.PI)+.32*Math.sin(k*t*4.04*Math.PI)));
    }
    return buffer;
  }
  function enableAudio(){
    if(!window.AudioContext && !window.webkitAudioContext)return;
    if(!audio){audio=new (window.AudioContext||window.webkitAudioContext)();bus=audio.createGain();bus.connect(audio.destination);track=makeTrack(audio);}
    bus.gain.value=quiet?0:.84;
    audio.resume().catch(()=>{});
  }
  let source=null;
  function stopAudio(){if(source){source.stop();source.disconnect();source=null;}}
  function syncAudio(){
    stopAudio();if(!audio||!running||current>=duration)return;
    source=audio.createBufferSource();source.buffer=track;source.playbackRate.value=rate;source.connect(bus);source.start(0,current);
  }
  function tick(now){
    current=Math.min(duration,current+(now-previous)/1000*rate);previous=now;
    if(current>=duration){running=false;stopAudio();}
    show();if(running)frameId=requestAnimationFrame(tick);
  }
  function pause(){if(!running)return;running=false;cancelAnimationFrame(frameId);stopAudio();show();}
  function start(){if(running)return;if(current>=duration)current=0;running=true;previous=performance.now();syncAudio();show();frameId=requestAnimationFrame(tick);}
  play.addEventListener('click',()=>{enableAudio();if(running)pause();else start();});
  speed.addEventListener('click',()=>{
    rate=rate===1?.5:1;speed.textContent=rate+'×';previous=performance.now();syncAudio();
  });
  sound.addEventListener('click',()=>{
    quiet=!quiet;enableAudio();sound.textContent=quiet?'开启声音':'静音';sound.setAttribute('aria-label',sound.textContent);sound.setAttribute('aria-pressed',String(quiet));
    if(running)syncAudio();
  });
  seek.addEventListener('input',()=>{pause();current=Number(seek.value)/1000;show();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  // A manual pull starts at the long tail. Releasing early unwinds from the held pose.
  let drag=null,rewind=0;
  function clearRewind(){if(rewind){cancelAnimationFrame(rewind);rewind=0;}}
  for(const el of [play,seek,speed])el.addEventListener('pointerdown',clearRewind);
  canvas.addEventListener('pointerdown',e=>{
    if(current>.87||running||drag||!e.isPrimary||e.button!==0)return;
    const b=canvas.getBoundingClientRect(), unit=Math.min(b.width/820,b.height/520);
    const tx=b.left+b.width*.5+(557-478)*unit,ty=b.top+b.height*.5+(372-265+8*(1-Math.min(1,(b.width/b.height)/1.65)))*unit;
    if(Math.hypot(e.clientX-tx,e.clientY-ty)>Math.max(27,43*unit))return;
    clearRewind();drag={id:e.pointerId,x:e.clientX,w:b.width};canvas.setPointerCapture(e.pointerId);enableAudio();
  });
  canvas.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    const distance=Math.max(0,e.clientX-drag.x),progress=Math.min(1,distance/(drag.w*.21));
    current=.84+progress*1.89;show();
  });
  function endDrag(e){
    if(drag?.id!==e.pointerId)return;drag=null;
    if(e.type!=='pointercancel'&&current>=2.48){start();return;}
    const from=current,at=performance.now();
    const unwind=now=>{const f=Math.min(1,(now-at)/370);current=from*(1-f*f*(3-2*f));show();rewind=f<1?requestAnimationFrame(unwind):0;};
    rewind=requestAnimationFrame(unwind);
  }
  canvas.addEventListener('pointerup',endDrag);canvas.addEventListener('pointercancel',endDrag);
  if(bundle.has('autoplay')&&!reduced)start();
})();
