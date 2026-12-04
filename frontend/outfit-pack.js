window.createOutfitPack = function createOutfitPack({untie, free, campaign, createRenderer}) {
  const view = document.getElementById('pack-view');
  const scene = view.querySelector('.pack-scene');
  const glow = view.querySelector('.pack-glow');
  const bag = createShoppingBag(document.getElementById('pack-rotation'), createRenderer);
  const rotation = bag.canvas;
  const grip = document.getElementById('ribbon-grip');
  const tags = document.getElementById('pack-tags');
  const skip = document.getElementById('skip-pack');
  const left = document.getElementById('pack-left');
  const right = document.getElementById('pack-right');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const sound = createPackAudio(document.getElementById('pack-mute'));
  const gsap = window.gsap;
  if (gsap && window.CustomEase) {
    gsap.registerPlugin(window.CustomEase);
    window.CustomEase.create('pack-release', 'M0,0 C0.16,0.02 0.28,0.92 1,1');
  }
  const activeAnimations = new Set();
  const ease = window.CustomEase ? 'pack-release' : 'power3.out';
  const animated = () => gsap && !motion.matches;
  view.dataset.motionEngine = gsap ? 'gsap' : 'basic';
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const signedAngle = angle => ((angle % 360 + 540) % 360) - 180;
  let yaw = -14;
  let pitch = -8;
  let frame = 0;
  let drag;
  let locked = true;
  let advanceOpening;
  const revealButton=document.getElementById('reveal-tags');
  let ribbonFrame = 0;
  let pose = bag.rest;
  const pullPitch=1.5;
  const mix = (a,b,value)=>a+(b-a)*value;

  function syncIdle() {
    const idle = !locked && !drag && !motion.matches && pose.pull === 0;
    view.classList.toggle('pack-idle', idle);
    bag.setIdle(idle);
  }

  function play(track) {
    let resolve;
    const done = new Promise(finish => { resolve = finish; });
    function stop() {
      track.kill();
      activeAnimations.delete(stop);
      resolve();
    }
    activeAnimations.add(stop);
    track.eventCallback('onComplete', () => { activeAnimations.delete(stop); resolve(); }).play();
    return { done, stop };
  }

  motion.addEventListener('change', () => {
    syncIdle();
    if (motion.matches) advanceOpening?.();
  });
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    for (const stop of activeAnimations) stop();
    stopTurn();
    cancelAnimationFrame(ribbonFrame);
    sound.release();
  });

  function paintRibbon(next) {
    pose=next;
    bag.paint(next);
    view.dataset.ribbon=next.pull.toFixed(3);
    view.dataset.opening=next.opening.toFixed(3);
    const leak = clamp((next.pull - .65) / .35, 0, 1);
    view.style.setProperty('--seam-light', String(Math.max(leak * .72, next.opening * .4)));
    view.style.setProperty('--tension', Math.min(1, Math.max(0, next.pull - .25) / .75) + 'px');
  }

  function moveRibbon(duration,draw) {
    cancelAnimationFrame(ribbonFrame);
    if(motion.matches||!duration){
      draw(1);
      return;
    }
    const start=performance.now();
    function step(now){
      const progress=Math.min(1,(now-start)/duration);
      draw(progress);
      ribbonFrame=progress<1?requestAnimationFrame(step):0;
    }
    ribbonFrame=requestAnimationFrame(step);
  }

  function paint() {
    const angle = signedAngle(yaw);
    bag.shade(angle*Math.PI/180,pitch);
    view.dataset.yaw = String(Math.round(yaw));
    view.dataset.face = Math.abs(angle) < 50 ? 'front' : Math.abs(angle) > 130 ? 'back' : 'edge';
  }

  function stopTurn() {
    cancelAnimationFrame(frame);
    frame = 0;
  }

  function turn(targetYaw, targetPitch, duration, done) {
    stopTurn();
    const initialYaw = yaw;
    const initialPitch = pitch;
    const start = performance.now();
    if (motion.matches || duration === 0) {
      yaw = targetYaw;
      pitch = targetPitch;
      paint();
      done?.();
      return;
    }
    function step(now) {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - progress) ** 3;
      yaw = initialYaw + (targetYaw - initialYaw) * eased;
      pitch = initialPitch + (targetPitch - initialPitch) * eased;
      paint();
      if (progress < 1) frame = requestAnimationFrame(step);
      else {
        frame = 0;
        done?.();
      }
    }
    frame = requestAnimationFrame(step);
  }

  function face(direction, duration=220) {
    if (locked) return;
    view.dataset.interacted = 'true';
    const target = direction ? (Math.round(yaw / 90) + direction) * 90 : yaw - signedAngle(yaw);
    turn(target, 0, duration);
  }

  function resetRibbon(returning=false, targetPitch=pitch) {
    const initial=pose, startPitch=pitch;
    view.dataset.ribbonMode=returning?'returning':'tied';
    moveRibbon(returning?320:0,progress=>{
      const left=Math.max(0, (1-progress)**2 * Math.cos(progress * 2.05));
      paintRibbon({
        pull:initial.pull*left,x:initial.x*left,y:initial.y*left,
        drop:initial.drop*left,opening:initial.opening*left,
      });
      pitch=mix(targetPitch,startPitch,left);
      paint();
      if(progress===1){view.dataset.ribbonMode='tied';syncIdle();}
    });
  }

  function pullRibbon(event,gesture) {
    const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
    const raw=clamp(gesture.raw+dx/gesture.threshold,0,1.2);
    const pull=raw<1 ? raw + .32 * raw * (1 - raw) : raw;
    const distance=pull-gesture.pose.pull;
    paintRibbon({
      pull,
      x:clamp(gesture.pose.x+distance*gesture.threshold/bag.size.width,0,.58),
      y:clamp(gesture.pose.y+dy/bag.size.height,-.46,.26),
      drop:0,opening:.036*clamp((pull-.65)/.35,0,1),
    });
    if(pull>.025)sound.pull(pull);
    else sound.release();
    pitch=gesture.pitch-pull*pullPitch;
    paint();
  }

  view.addEventListener('pointerdown', event => {
    if (locked || !event.isPrimary || event.button !== 0) return;
    const pulling=event.target===grip&&Math.abs(signedAngle(yaw))<50;
    if (!pulling && event.target !== rotation) return;
    sound.unlock();
    view.dataset.interacted = 'true';
    stopTurn();
    drag = {
      id: event.pointerId, pulling, x: event.clientX, y: event.clientY,
      yaw, pitch, lastX: event.clientX, lastTime: performance.now(), speed: 0,
    };
    if(pulling){
      cancelAnimationFrame(ribbonFrame);
      const right=view.getBoundingClientRect().right;
      drag.pose=pose;
      drag.raw=pose.pull<1?(1.32-Math.sqrt(1.32**2-1.28*pose.pull))/.64:pose.pull;
      drag.pitch=pitch+pose.pull*pullPitch;
      drag.threshold=Math.max(23,Math.min(bag.size.width*.32,right-event.clientX-7));
      view.dataset.ribbonThreshold=drag.threshold.toFixed(1);
      view.dataset.ribbonMode='pulling';
    }
    syncIdle();
    view.setPointerCapture(event.pointerId);
  });

  view.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    const now = performance.now();
    if (drag.pulling) {
      pullRibbon(event,drag);
    } else {
      yaw = drag.yaw + dx * 1.35;
      pitch = clamp(drag.pitch - dy * .26, -26, 26);
      drag.speed = (event.clientX - drag.lastX) / Math.max(1, now - drag.lastTime) * 1.35;
      paint();
    }
    drag.lastX = event.clientX;
    drag.lastTime = now;
  });

  function release(event, cancelled) {
    if (drag?.id !== event.pointerId) return;
    const gesture = drag;
    drag = null;
    if (gesture.pulling) {
      if(!cancelled)pullRibbon(event,gesture);
      sound.release();
      if(!cancelled&&pose.pull>=1){
        view.dataset.ribbonMode='released';
        untie();
      }else resetRibbon(true,gesture.pitch);
    } else if (cancelled) {
      yaw = gesture.yaw;
      pitch = gesture.pitch;
      paint();
    } else if (!motion.matches && performance.now() - gesture.lastTime < 80) {
      const drift = clamp(gesture.speed * 58, -44, 44);
      if (Math.abs(drift) > 2) turn(yaw + drift, pitch, 260);
    }
    syncIdle();
  }

  view.addEventListener('pointerup', event => release(event, false));
  view.addEventListener('pointercancel', event => release(event, true));
  view.addEventListener('lostpointercapture', event => release(event, true));
  view.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home'].includes(event.key)) return;
    event.preventDefault();
    face(event.key === 'Home' ? 0 : event.key === 'ArrowLeft' ? -1 : 1, 0);
  });
  function bindButton(button, activate) {
    let touch;
    let lastTouch = -Infinity;
    button.addEventListener('pointerdown', event => {
      if (event.pointerType === 'touch' && event.isPrimary && !button.disabled) {
        touch = {id: event.pointerId, x: event.clientX, y: event.clientY};
      }
    });
    button.addEventListener('pointercancel', () => { touch = null; });
    button.addEventListener('pointerup', event => {
      if (touch?.id !== event.pointerId) return;
      const moved = Math.hypot(event.clientX - touch.x, event.clientY - touch.y);
      touch = null;
      if (moved > 9 || button.disabled) return;
      lastTouch = performance.now();
      sound.unlock();
      activate();
    });
    button.addEventListener('click', event => {
      // A completed tap can arrive as pointerup alone after a horizontal gesture.
      if (event.pointerType === 'touch' || (event.detail && performance.now() - lastTouch < 450)) return;
      sound.unlock();
      activate();
    });
  }
  bindButton(left, () => face(-1));
  bindButton(right, () => face(1));
  bindButton(skip, () => advanceOpening?.());
  bindButton(document.getElementById('shuffle'), () => {sound.unlock();free();});
  bindButton(document.getElementById('draw'), () => {sound.unlock();campaign();});

  function tag({label, products}, index, labels) {
    const card = document.createElement('button');
    card.type='button';card.disabled=true;
    card.setAttribute('aria-label',labels.one+' · '+label);
    card.dataset.description=products.map(item=>item.name).join(' · ');
    const cover = document.createElement('div');
    const content = document.createElement('div');
    card.className = 'pack-tag';
    card.style.setProperty('--tag-index', index);
    card.dataset.hasProduct = String(products.some(item => Boolean(item.photo)));
    cover.className = 'tag-cover';
    const brand = document.createElement('span');
    brand.className = 'tag-brand';
    brand.textContent = 'SHEIN';
    cover.append(brand);
    cover.setAttribute('aria-hidden','true');
    content.setAttribute('aria-hidden','true');
    content.className = 'tag-content';
    content.classList.toggle('tag-pair', products.length > 1);
    for (const {name, description, photo, stamp} of products) {
      const row = document.createElement('div');
      const title = document.createElement('strong');
      row.className = 'tag-product';
      title.textContent = name;
      if (photo) {
        const image = new Image();
        image.src = photo;
        image.alt = '';
        row.append(image);
      }
      row.append(title);
      if(description){
        const caption=document.createElement('small');caption.className='tag-description';caption.textContent=description;
        row.append(caption);
      }
      if (stamp) {
        const label = document.createElement('small');
        label.className = 'tag-stamp';
        label.textContent = stamp;
        row.append(label);
      }
      content.append(row);
    }
    const hang = document.createElement('div');
    const turntable = document.createElement('div');
    hang.className = 'tag-hang';
    turntable.className = 'tag-turn';
    turntable.append(cover, content);
    hang.append(turntable);
    const sparks = document.createElement('span');
    sparks.className = 'tag-sparks';
    sparks.setAttribute('aria-hidden','true');
    card.append(hang, sparks);
    return card;
  }

  async function animate(tiles, labels) {
    view.dataset.interacted='true';
    const released=pose;
    view.dataset.state='turning';
    const cards=tiles.map((tile,i)=>tag(tile,i,labels));
    tags.replaceChildren(...cards);
    let skipOpening=false, presentation, flash;
    advanceOpening=()=>{
      skipOpening=true;presentation?.stop();flash?.stop();
      gsap?.set([scene,glow],{clearProps:'transform,opacity'});
    };
    skip.textContent=labels.skip;skip.hidden=false;
    const fullyOpen={pull:1.14,x:.31,y:-.17,drop:1,opening:1};
    if(animated()){
      const camera={yaw,pitch}, progress={value:0};
      const opening=gsap.timeline({paused:true});
      opening.to(camera,{yaw:yaw-signedAngle(yaw),pitch:-14,duration:.16,ease:'power2.out',onUpdate(){
        yaw=camera.yaw;pitch=camera.pitch;paint();
      }});
      opening.call(()=>{view.dataset.phase='hit-stop';view.dataset.ribbonMode='untying';});
      opening.addLabel('release','+=0.065');
      opening.to(progress,{value:1,duration:.49,ease,onUpdate(){
        const t=progress.value;
        const slip=clamp(t/.46,0,1),fall=clamp((t-.12)/.88,0,1);
        paintRibbon({pull:mix(released.pull,fullyOpen.pull,slip),x:mix(released.x,Math.max(fullyOpen.x,released.x),slip),
          y:mix(released.y,fullyOpen.y,slip),drop:fall,opening:mix(released.opening,1,clamp((t-.14)/.86,0,1))});
      }},'release');
      opening.call(()=>{
        view.dataset.phase='burst';
        const [x,y]=bag.mouth();
        view.style.setProperty('--mouth-x',x+'px');
        view.style.setProperty('--mouth-y',y+'px');
        bag.burst();sound.pop();
        flash=openingFlash();
      },[],'release+=0.105');
      presentation=play(opening);
      await presentation.done;
    }
    yaw-=signedAngle(yaw);pitch=-14;paintRibbon(fullyOpen);paint();
    await new Promise(resolve=>requestAnimationFrame(resolve));
    view.dataset.state='emerging';
    if(animated()&&!skipOpening){
      const [mouthX,mouthY]=bag.mouth();
      const bounds=tags.getBoundingClientRect();
      const flights=gsap.timeline({paused:true});
      cards.forEach((card,i)=>{
        const rect=card.getBoundingClientRect();
        const dx=mouthX-rect.left+bounds.left-rect.width/2+(i-1.5)*bag.size.width*.095;
        const centerY=rect.top-bounds.top+rect.height/2;
        const dy=mouthY-centerY;
        const scale=Math.min(.53,bag.size.width*.14/rect.width);
        const half=rect.height*scale/2;
        const peakScale=scale+.13;
        const peakY=Math.max(dy-half-27,12+(rect.height*.76+rect.width*.2)*peakScale-centerY);
        const start=i*.081, fan=(i-1.5)*15;
        gsap.set(card,{x:dx,y:dy+half,scale,opacity:0,clipPath:'inset(0 0 100% 0)'});
        flights.to(card,{opacity:1,x:dx*.65,y:peakY,rotation:fan,scale:peakScale,
          clipPath:'inset(-35% -8% -8% -8%)',ease:'power2.out',duration:.22},start);
        flights.to(card,{x:0,y:4,rotation:-fan*.18,scale:1,duration:.28,ease:'power2.in'},start+.22);
        flights.to(card,{y:0,rotation:0,duration:.26,ease:'back.out(2.4)'},start+.50);
      });
      presentation=play(flights);
      await presentation.done;
      gsap.set(cards,{clearProps:'transform,opacity,clipPath'});
    }
    advanceOpening=null;skip.hidden=true;
    delete view.dataset.phase;
    view.dataset.state='inspect';
    const visibleTags=tags.getBoundingClientRect();
    if(visibleTags.top<0||visibleTags.bottom>window.innerHeight){
      view.scrollIntoView({block:'center',behavior:'instant'});
    }
    cards.forEach(card=>card.disabled=false);
    revealButton.textContent=labels.all;revealButton.hidden=false;revealButton.disabled=false;
    const hint=document.getElementById('sweep-hint');
    hint.hidden=false;
    let count=0, pending=0;
    const filled=cards.filter(card=>card.dataset.hasProduct==='true');
    function updateReveal(){
      if(count===cards.length){
        revealButton.textContent=labels.result;
        hint.hidden=true;
      }
      revealButton.disabled=pending>0&&count===cards.length;
    }
    function flip(card,direction=-1,delay=0){
      if(card.dataset.flipped)return;
      const hero=filled.includes(card)&&filled.every(tile=>tile===card||tile.dataset.flipped);
      card.dataset.flipped='true';
      if(hero)card.dataset.hero='true';
      const showFace=()=>{
        card.setAttribute('aria-label',card.dataset.description);
        card.querySelector('.tag-content').removeAttribute('aria-hidden');
        card.dataset.faceUp='true';
        if(card.dataset.hasProduct==='true')sound.flick(hero);
      };
      ++count;
      if(animated()){
        const turntable=card.querySelector('.tag-turn');
        const sparks=card.querySelector('.tag-sparks');
        const flipTrack=gsap.timeline({paused:true,delay});
        if(hero){
          flipTrack.to(turntable,{rotationY:-direction*13,duration:.115,ease:'power2.out'});
          flipTrack.fromTo(sparks,{scale:.56,opacity:0},{scale:1,opacity:.95,duration:.16},.13);
          flipTrack.to(sparks,{scale:1.33,opacity:0,duration:.26},.29);
        }
        flipTrack.to(turntable,{rotationY:direction*180,duration:hero ? .27 : .22,ease},hero ? .115 : 0);
        flipTrack.call(showFace,[],hero ? .23 : .11);
        ++pending;
        play(flipTrack).done.then(()=>{ --pending;updateReveal(); });
      }else showFace();
      updateReveal();
    }

    function pointFoil(card,event,rect){
      const x=clamp((event.clientX-rect.left)/rect.width,0,1);
      const y=clamp((event.clientY-rect.top)/rect.height,0,1);
      card.style.setProperty('--mx',Math.round(x*100)+'%');
      card.style.setProperty('--my',Math.round(y*100)+'%');
      card.style.setProperty('--angle',Math.round(118+x*62)+'deg');
    }

    function swing(card,speed){
      if(!animated())return;
      gsap.fromTo(card.querySelector('.tag-hang'),{rotation:clamp(speed*12,-18,18)},
        {rotation:0,duration:.86,ease:'elastic.out(1,.41)',overwrite:true});
    }

    const handlers=new AbortController();
    const options={signal:handlers.signal};
    let gesture=null, suppressClick=false;
    tags.addEventListener('pointerdown',event=>{
      if(!event.isPrimary || event.button!==0)return;
      suppressClick=false;
      gesture={id:event.pointerId,x:event.clientX,y:event.clientY,high:event.clientX,
        lastX:event.clientX,lastTime:performance.now(),rects:cards.map(card=>card.getBoundingClientRect())};
      // Capture on the original target so an ordinary tap still activates its button.
      event.target.setPointerCapture(event.pointerId);
    },options);
    function sweep(event){
      if(gesture?.id!==event.pointerId){
        const hovered=event.target.closest('.pack-tag');
        if(hovered)pointFoil(hovered,event,hovered.getBoundingClientRect());
        return;
      }
      const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
      const now=performance.now(),speed=(event.clientX-gesture.lastX)/Math.max(8,now-gesture.lastTime);
      gesture.lastX=event.clientX;gesture.lastTime=now;
      if(Math.max(Math.abs(dx),Math.abs(dy))>=8)suppressClick=true;
      if(dx<8 || event.clientX<=gesture.high || Math.abs(dy)>dx)return;
      for(const [i,card] of cards.entries()){
        const rect=gesture.rects[i];
        if(rect.right>=gesture.high && rect.left<=event.clientX){
          pointFoil(card,event,rect);
          if(!card.dataset.flipped){swing(card,speed);flip(card,1);}
        }
      }
      gesture.high=event.clientX;
    }
    tags.addEventListener('pointermove',sweep,options);
    tags.addEventListener('pointerup',event=>{
      if(gesture?.id!==event.pointerId)return;
      sweep(event);
      gesture=null;
    },options);
    tags.addEventListener('pointercancel',()=>{gesture=null;suppressClick=true;},options);
    tags.addEventListener('lostpointercapture',()=>{gesture=null;},options);
    tags.addEventListener('click',event=>{
      const card=event.target.closest('.pack-tag');
      if(card && (event.detail===0 || !suppressClick)){
        sound.unlock();
        if(!card.dataset.flipped)swing(card,-.6);
        flip(card);
      }
    },options);
    await new Promise(resolve=>{
      revealButton.onclick=()=>{
        sound.unlock();
        if(count===cards.length){if(!pending)resolve();return;}
        const remaining=cards.filter(card=>!card.dataset.flipped);
        remaining.forEach((card,i)=>flip(card,-1,i*.08));
      };
    });
    handlers.abort();hint.hidden=true;
    revealButton.onclick=null;revealButton.disabled=true;
    if(animated()){
      const finale=gsap.timeline({paused:true});
      const x=tags.getBoundingClientRect().left+tags.offsetWidth/2;
      cards.forEach(card=>{
        const rect=card.getBoundingClientRect();
        finale.to(card,{x:(x-rect.left-rect.width/2)*.63,y:-8,scale:.78,opacity:0,duration:.25,ease:'power2.in'},0);
      });
      await play(finale).done;
    }
    revealButton.hidden=true;revealButton.disabled=false;
    if(gsap)gsap.killTweensOf(cards.map(card=>card.querySelector('.tag-hang')));
    tags.replaceChildren();view.dataset.state='idle';
    resetRibbon();
  }

  function openingFlash(){
    const track=gsap.timeline({paused:true});
    track.fromTo(glow,{opacity:.96,scale:.72},{opacity:0,scale:1.36,duration:.48,ease:'power2.out',clearProps:'opacity,transform'},0);
    track.to(scene,{keyframes:[{x:5,y:-3,duration:.038},{x:-4,y:2,duration:.045},
      {x:2,y:-1,duration:.065},{x:0,y:0,duration:.10}],clearProps:'transform'},0);
    return play(track);
  }

  function presentCard(dialog){
    if(!animated())return;
    dialog.dataset.premiere='true';
    const copy=dialog.querySelectorAll('.roast-copy > :not(ul), #roast-items');
    const gloss=dialog.querySelector('.roast-sheen');
    const track=gsap.timeline({paused:true});
    track.fromTo(dialog,{opacity:.35,y:28,scale:.91,rotationX:9},
      {opacity:1,y:0,scale:1,rotationX:0,transformPerspective:950,duration:.55,ease:'back.out(1.8)'},0);
    track.fromTo(copy,{opacity:0,y:8},{opacity:1,y:0,duration:.31,stagger:.063,ease:'power2.out'},.18);
    track.fromTo(gloss,{xPercent:-135,opacity:.66},{xPercent:140,opacity:.32,duration:.54,ease:'power2.inOut'},.30);
    track.call(()=>sound.impact(),[],.23);
    const animation=play(track);
    dialog.addEventListener('close',()=>{
      animation.stop();
      delete dialog.dataset.premiere;
      gsap.set([dialog,gloss,...copy],{clearProps:'transform,opacity'});
    },{once:true});
  }

  function setLocked(value) {
    const unlock=locked&&!value;
    locked = value;
    left.disabled = right.disabled = value;
    if (value) {
      stopTurn();
      if (drag) {
        const pointerId = drag.id;
        drag = null;
        if (view.hasPointerCapture(pointerId)) view.releasePointerCapture(pointerId);
      }
    }
    else if (unlock&&!advanceOpening&&pose.pull)resetRibbon(true);
    syncIdle();
  }
  paint();
  paintRibbon(bag.rest);
  return {animate, setLocked, resetRibbon, presentCard};
};
