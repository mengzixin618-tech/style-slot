window.createOutfitPack = function createOutfitPack({untie, free, campaign, createRenderer, bagModel}) {
  const view = document.getElementById('pack-view');
  const scene = view.querySelector('.pack-scene');
  const glow = view.querySelector('.pack-glow');
  const flashLayer = view.querySelector('.pack-flash');
  const bag = createShoppingBag(document.getElementById('pack-rotation'), createRenderer, bagModel);
  const rotation = bag.canvas;
  const grip = document.getElementById('ribbon-grip');
  const tags = document.getElementById('pack-tags');
  const floor = view.querySelector('.pack-floor');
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
  let yaw = -28;
  let pitch = -5;
  let frame = 0;
  let drag;
  let locked = true;
  let advanceOpening;
  const revealButton=document.getElementById('reveal-tags');
  let ribbonFrame = 0;
  let pose = bag.rest;
  const pullPitch=9;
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
    scene.style.opacity=String(1-(next.bagFade||0));
    view.dataset.ribbon=next.pull.toFixed(3);
    view.dataset.opening=next.opening.toFixed(3);
    view.style.setProperty('--seam-light',String((next.light||0)*.68));
  }

  function chargeLighting(pull){
    if(motion.matches)return {charge:0,gap:0,light:0};
    const charge=clamp(pull,0,1), reveal=clamp((charge-.55)/.42,0,1);
    const glow=reveal*reveal*(3-2*reveal);
    return {charge,gap:.035*glow,light:.47*glow,focus:.52*glow};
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
        drop:initial.drop*left,opening:initial.opening*left,charge:(initial.charge||0)*left,
        gap:(initial.gap||0)*left,light:(initial.light||0)*left,focus:(initial.focus||0)*left,
        aimX:initial.aimX,aimY:initial.aimY,gripFollow:left,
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
      drop:0,opening:0,
      ...chargeLighting(pull),
      aimX:gesture.stageX+dx,
      aimY:gesture.stageY+dy,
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
      const stageBounds=view.getBoundingClientRect();
      drag.stageX=event.clientX-stageBounds.left;
      drag.stageY=event.clientY-stageBounds.top;
      drag.pose=pose;
      drag.raw=pose.pull<1?(1.32-Math.sqrt(1.32**2-1.28*pose.pull))/.64:pose.pull;
      drag.pitch=pitch+pose.pull*pullPitch;
      drag.threshold=Math.max(23,Math.min(bag.size.width*.32,stageBounds.right-event.clientX-7));
      view.dataset.ribbonThreshold=drag.threshold.toFixed(1);
      view.dataset.ribbonMode='pulling';
    }
    syncIdle();
    view.setPointerCapture(event.pointerId);
  });

  view.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) {
      if(!locked&&!motion.matches&&event.pointerType==='mouse'){
        const rect=view.getBoundingClientRect();
        bag.hover(2*(event.clientX-rect.left)/rect.width-1,2*(event.clientY-rect.top)/rect.height-1);
      }
      return;
    }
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
  view.addEventListener('pointerleave',()=>bag.hover(0,0));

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

  function prepareStageSurfaces(){
    const canvas=Object.assign(document.createElement('canvas'),{width:96,height:96});
    const ctx=canvas.getContext('2d');
    const grain=ctx.createImageData(canvas.width,canvas.height);
    let seed=7807;
    for(let i=0;i<grain.data.length;i+=4){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const fiber=seed>>>24;
      grain.data.set([fiber,fiber,fiber,13],i);
    }
    ctx.putImageData(grain,0,0);
    tags.style.setProperty('--card-grain',`url(${canvas.toDataURL()})`);
    const scraps=document.createDocumentFragment();
    for(let i=0;i<23;i++){
      const piece=document.createElement('i');
      piece.className='pack-floor-foil';
      const depth=(i*.6180339)%1;
      piece.style.setProperty('--foil-x',(10+(i*37)%80)+'%');
      piece.style.setProperty('--foil-y',(26+depth*62)+'%');
      piece.style.setProperty('--foil-size',(2.0+depth*5+(i%3)*.8)+'px');
      piece.style.setProperty('--foil-turn',((-69+i*79)%180)+'deg');
      piece.style.setProperty('--foil-light',String(.24+(i%6)*.106));
      piece.dataset.metal=i%4?'gold':'silver';
      scraps.append(piece);
    }
    floor.append(scraps);
  }

  function tag({label, products}, index, labels) {
    const card = document.createElement('button');
    card.type='button';card.disabled=true;
    card.setAttribute('aria-label',labels.one+' · '+label);
    card.dataset.description=products.map(item=>item.name).join(' · ');
    const cover = document.createElement('div');
    const content = document.createElement('div');
    card.className = 'pack-tag';
    card.dataset.stock=index===3?'charcoal':'ivory';
    card.style.setProperty('--tag-index', index);
    card.dataset.hasProduct = String(products.some(item => Boolean(item.photo)));
    cover.className = 'tag-face tag-cover';
    const brand = document.createElement('span');
    brand.className = 'tag-brand';
    brand.textContent = 'SHEIN';
    cover.append(brand);
    cover.setAttribute('aria-hidden','true');
    content.setAttribute('aria-hidden','true');
    content.className = 'tag-face tag-content';
    content.classList.toggle('tag-pair', products.length > 1);
    for (const {key, name, description, photo, stamp} of products) {
      const row = document.createElement('div');
      const title = document.createElement('strong');
      row.className = 'tag-product';
      if(key)row.dataset.productKey=key;
      title.textContent = name;
      if (photo) {
        const image = new Image();
        image.decoding = 'async';
        image.src = photo;
        image.alt = '';
        row.append(image);
      }
      if(photo&&products.length===1){
        const imprint=document.createElement('small');
        imprint.className='tag-editorial-mark';imprint.textContent='SHEIN STYLE';
        imprint.setAttribute('aria-hidden','true');row.append(imprint);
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
    for(const face of [cover,content]){
      const eyelet=document.createElement('span');
      eyelet.className='tag-eyelet';eyelet.setAttribute('aria-hidden','true');
      const foil=document.createElement('span');
      foil.className='tag-foil';foil.setAttribute('aria-hidden','true');
      face.append(eyelet,foil);
    }
    const hang = document.createElement('div');
    const turntable = document.createElement('div');
    hang.className = 'tag-hang';
    const cord = document.createElement('span');
    cord.className = 'tag-cord';cord.setAttribute('aria-hidden','true');
    cord.append(document.createElement('i'),document.createElement('i'));
    turntable.className = 'tag-turn';
    const leaf=document.createElement('div');
    leaf.className='tag-rear-leaf';leaf.setAttribute('aria-hidden','true');
    hang.append(leaf);
    turntable.append(cover, content);
    hang.append(cord,turntable);
    card.append(hang);
    return card;
  }

  async function animate(tiles, labels, onRevealed, directResult=false, onWinningTurn) {
    view.dataset.interacted='true';
    const released=pose;
    view.dataset.state='turning';
    const cards=tiles.map((tile,i)=>tag(tile,i,labels));
    tags.replaceChildren(...cards);
    let presentation, flash;
    advanceOpening=()=>{
      presentation?.stop();flash?.stop();bag.clearBurst();sound.stopOpening?.();
      delete view.dataset.occlusion;
      gsap?.set([glow,flashLayer],{clearProps:'transform,opacity'});
    };
    skip.textContent=labels.skip;skip.hidden=false;
    if(document.activeElement===view)skip.focus({preventScroll:true});
    const hand={aimX:released.aimX,aimY:released.aimY};
    const heldPull=Math.max(1,released.pull);
    const endX=released.pull>=1 ? released.x : Math.max(.30,released.x);
    const peak=chargeLighting(1);
    const fullPose={...hand,pull:heldPull,x:endX,y:released.y,drop:1,opening:1,focus:1,gap:peak.gap};
    if(animated()){
      const facing=yaw-signedAngle(yaw)-7;
      const aim={yaw,pitch,pull:released.pull,x:released.x,focus:released.focus||0};
      const drawAim=()=>{
        yaw=aim.yaw;pitch=aim.pitch;paint();
        paintRibbon({...hand,pull:aim.pull,x:aim.x,y:released.y,
          opening:0,drop:0,...chargeLighting(aim.pull),focus:aim.focus});
      };
      const opening=gsap.timeline({paused:true});
      if(released.pull<1)opening.call(()=>sound.autoPull?.(.54),[],0);
      opening.to(aim,{yaw:facing,pitch:-22,pull:heldPull,x:endX,focus:1,duration:released.pull>=1 ? .15 : .54,ease:'sine.inOut',onUpdate:drawAim});
      const release=opening.duration()+.065;
      const clearEyelet=release+.24;
      const launch=clearEyelet+.16;
      const opened={drop:0,opening:0,light:peak.light,charge:1,bagFade:0,framing:0};
      const updateOpening=()=>paintRibbon({...fullPose,...opened,
        effectAge:opening.time()<launch?undefined:opening.time()-launch});
      opening.call(()=>{view.dataset.phase='release';view.dataset.ribbonMode='untying';sound.untie?.();},[],release);
      opening.to(opened,{drop:bag.eyeletExit,duration:clearEyelet-release,ease:'sine.inOut'},release);
      opening.to(opened,{drop:1,duration:1.21,ease:'power1.in'},clearEyelet);
      opening.to(opened,{framing:1,duration:launch-release,ease:'sine.inOut'},release);
      opening.to(opened,{opening:1,charge:0,light:.86,duration:.32,ease:'power2.out'},clearEyelet);
      opening.call(()=>{
        // Project the lip in the actual release pose before laying out the four cards.
        updateOpening();bag.flush();
        view.dataset.state='emerging';view.dataset.occlusion='lip';view.dataset.phase='burst';
        const flights=stageFlights(cards);
        opening.add(flights.paused(false),launch);
        bag.burst();sound.pop();flash=openingFlash();
      },[],launch);
      opening.to(opened,{light:0,duration:.76,ease:'sine.inOut'},launch+.58);
      opening.call(()=>{delete view.dataset.occlusion;},[],launch+.79);
      opening.call(()=>{view.dataset.floor='lit';},[],launch+1.15);
      // All four cards clear the lip and approach their rail before the grounded bag dissolves.
      opening.to(opened,{bagFade:1,duration:.58,ease:'sine.inOut'},launch+1.14);
      opening.to(opened,{framing:0,duration:.64,ease:'sine.inOut'},launch+1.56);
      opening.eventCallback('onUpdate',()=>{if(opening.time()>=release)updateOpening();});
      presentation=play(opening);
      await presentation.done;
      for(const card of cards){
        delete card.dataset.airborne;
        card.querySelector('.tag-flight-reverse')?.remove();
      }
      gsap.set(cards,{clearProps:'transform,opacity,transformPerspective'});
      gsap.set(cards.flatMap(card=>[card.querySelector('.tag-hang'),card.querySelector('.tag-cord')]),{clearProps:'transform'});
    }else{
      // Reduced motion: keep both subjects in the same shot during the handoff.
      paintRibbon({...fullPose,focus:0,light:0});bag.flush();
      view.dataset.state='emerging';
      const animations=[];
      if(tags.animate && scene.animate){
        animations.push(tags.animate([{opacity:0},{opacity:1}],{duration:220,fill:'both'}));
        animations.push(scene.animate([{opacity:1},{opacity:1,offset:.45},{opacity:0}],{duration:310,fill:'both'}));
        presentation={stop:()=>animations.forEach(a=>a.finish())};
        await Promise.all(animations.map(a=>a.finished.catch(()=>{})));
        paintRibbon({...fullPose,bagFade:1});bag.flush();
        animations.forEach(a=>a.cancel());
      }
    }
    paintRibbon({...fullPose,bagFade:1});
    const handoff=[document.body,view,skip].includes(document.activeElement);
    advanceOpening=null;skip.hidden=true;
    delete view.dataset.phase;
    view.dataset.floor='lit';
    view.dataset.state='inspect';
    cards.forEach(card=>card.disabled=false);
    revealButton.textContent=labels.all;revealButton.hidden=false;revealButton.disabled=false;
    const hint=document.getElementById('sweep-hint');
    hint.hidden=false;
    labels.ready?.();
    const headerBottom=Math.max(0,document.querySelector('header').getBoundingClientRect().bottom);
    const modeBounds=document.querySelector('.mode-bar').getBoundingClientRect();
    // If the tab strip has yet to reach its sticky position, account for its height after scrolling.
    const stickyBottom=Math.max(headerBottom,modeBounds.top<=headerBottom+1?modeBounds.bottom:headerBottom+modeBounds.height);
    const viewport=window.visualViewport;
    const safeBottom=parseFloat(getComputedStyle(view).getPropertyValue('--safe-area-bottom'))||0;
    const viewportBottom=(viewport?viewport.offsetTop+viewport.height:window.innerHeight)-safeBottom;
    const tagBounds=tags.getBoundingClientRect(), buttonBounds=revealButton.getBoundingClientRect();
    if(tagBounds.top<stickyBottom+8||tagBounds.bottom>viewportBottom||buttonBounds.bottom>viewportBottom){
      window.scrollBy({top:view.getBoundingClientRect().top-stickyBottom-8,behavior:'instant'});
    }
    if(handoff)(cards[0]||revealButton).focus({preventScroll:true});
    let count=0, pending=0, lastWatch=null;
    let complete;
    const winningPrizeId=onWinningTurn?.prizeId;
    const winProfile=winningPrizeId && window.PackWinEffects?.profileFor(winningPrizeId);
    function armLastWinningCard(){
      if(!onWinningTurn||count!==cards.length-1||lastWatch||!animated())return;
      const remaining=cards.find(item=>!item.dataset.flipped);
      if(remaining){
        lastWatch=window.PackWinEffects?.watchLastCard(view,remaining,winningPrizeId)||null;
        if(winProfile)sound.preparePrize?.(winningPrizeId,winProfile.depart);
      }
    }
    function updateReveal(){
      if(count===cards.length){
        hint.hidden=true;
        revealButton.disabled=true;
        if(!pending)complete();
      }
    }
    function flip(card,direction=-1,delay=0){
      if(card.dataset.flipped)return;
      const winningTurn=Boolean(onWinningTurn)&&count===cards.length-1;
      const hero=card===cards.at(-1)||winningTurn;
      card.dataset.flipped='true';
      if(hero)card.dataset.hero='true';
      const showFace=()=>{
        if(winningTurn){lastWatch?.stop();lastWatch=null;}
        card.setAttribute('aria-label',card.dataset.description);
        card.querySelector('.tag-content').removeAttribute('aria-hidden');
        card.dataset.faceUp='true';
        if(card.dataset.hasProduct==='true')sound.flick(hero);
        if(winningTurn&&!motion.matches){
          onWinningTurn(card);
          sound.flare(winningPrizeId,winProfile?.depart);
        }
      };
      ++count;
      if(!winningTurn)armLastWinningCard();
      if(animated()){
        const turntable=card.querySelector('.tag-turn');
        const foils=card.querySelectorAll('.tag-foil');
        const flipTrack=gsap.timeline({paused:true,delay});
        if(winningTurn){
          const windup=window.PackWinEffects?.windupSeconds?.(winningPrizeId)??.26;
          const hitstop=window.PackWinEffects?.hitstopSeconds(winningPrizeId)??.044;
          const splitAt=windup+hitstop;
          flipTrack.call(()=>{
            if(!lastWatch)lastWatch=window.PackWinEffects?.watchLastCard(view,card,winningPrizeId)||null;
            card.dataset.winningCharge='true';
            card.dataset.winningWindup=String(splitAt);
            for(const other of cards)if(other!==card)other.dataset.winDim='true';
            sound.charge?.(winningPrizeId,splitAt);
          },[],0);
          flipTrack.set(card,{zIndex:4},0);
          flipTrack.to(card,{'--hero-rim':1,z:36,y:-6,rotation:winProfile?.prismatic?11.5:8,transformPerspective:690,
            duration:Math.max(.22,windup*.78),ease:'power2.out'},0);
          flipTrack.call(()=>{card.dataset.winningEdge='true';},[],Math.max(.14,windup*.55));
          // Slow-motion flip deceleration into edge-on, then breathless apex crawl during hitstop
          flipTrack.to(turntable,{rotationY:direction*85,duration:Math.max(.18,windup-.04),ease:'power2.out'},.04);
          if(hitstop>.005){
            flipTrack.to(turntable,{rotationY:direction*90,duration:hitstop,ease:'none'},windup);
          }
          // Escalating anticipation micro-tremor on inner .tag-hang right before eruption (T1/T2)
          if(winProfile?.prismatic||winningPrizeId==='T2_GOLD'){
            const hang=card.querySelector('.tag-hang');
            const tremStart=windup*.58, tremDur=Math.max(.08,splitAt-tremStart);
            const maxDeg=winProfile?.prismatic?1.55:.65, maxPy=winProfile?.prismatic?1.35:.55;
            const tremProxy={t:0};
            flipTrack.to(tremProxy,{
              t:tremDur,duration:tremDur,ease:'none',
              onUpdate(){
                const u=tremProxy.t/tremDur;
                const env=u*u;
                gsap.set(hang,{
                  rotation:Math.sin(tremProxy.t*125)*maxDeg*env,
                  y:Math.cos(tremProxy.t*98)*maxPy*env,
                });
              },
              onComplete(){gsap.set(hang,{rotation:0,y:0,clearProps:'transform'});},
            },tremStart);
          }
          // Explosive eruption + phase-locked camera impact shake & micro zoom-punch right at splitAt!
          flipTrack.call(()=>{
            showFace();
            const shakeDur=winProfile?.prismatic?.34:.22;
            const shakeProxy={t:0};
            gsap.to(shakeProxy,{
              t:shakeDur,duration:shakeDur,ease:'none',
              onUpdate(){
                const sh=window.PackWinEffects?.shakeOffset?.(shakeProxy.t,winningPrizeId);
                if(sh)gsap.set(tags,{x:sh.x,y:sh.y,scale:sh.zoom});
              },
              onComplete(){gsap.set(tags,{clearProps:'transform'});},
            });
            // Subtle landing thud when horizontal seal locks into center stage (T1/T2)
            if(winProfile?.prismatic||winningPrizeId==='T2_GOLD'){
              const thudDelay=(winProfile.hold||0)+.84*winProfile.duration;
              const thudProxy={t:0};
              const thudAmp=winProfile.prismatic?1.85:.95;
              gsap.to(thudProxy,{
                t:.22,delay:thudDelay,duration:.22,ease:'none',
                onUpdate(){
                  const y=Math.sin(thudProxy.t*46)*Math.exp(-thudProxy.t*18)*thudAmp;
                  gsap.set(tags,{y});
                },
                onComplete(){gsap.set(tags,{clearProps:'transform'});},
              });
            }
          },[],splitAt);
          flipTrack.to(turntable,{rotationY:direction*180,duration:winProfile?.prismatic?.24:.26,ease:'power4.out'},splitAt);
          flipTrack.fromTo(foils,{xPercent:-59,opacity:.52},{xPercent:59,opacity:.68,duration:.48,
            ease:'power1.inOut',clearProps:'transform,opacity'},splitAt);
          flipTrack.to(card,{'--hero-rim':.22,z:0,y:0,rotation:0,duration:.34,ease:'power2.out',clearProps:'transform,zIndex'},splitAt+.36+(winProfile?.hold||0));
        }else{
          if(hero){
            flipTrack.set(card,{zIndex:3},0);
            flipTrack.to(card,{'--hero-rim':.67,z:28,rotation:-5,transformPerspective:690,duration:.17,ease:'power2.out'},0);
            flipTrack.to(turntable,{rotationY:direction*180,duration:.52,ease:'power2.inOut'},.12);
            flipTrack.to(card,{'--hero-rim':0,z:0,rotation:0,duration:.30,ease:'power2.out',clearProps:'transform,zIndex'},.58);
          }else flipTrack.to(turntable,{rotationY:direction*180,duration:.28,ease},0);
          flipTrack.fromTo(foils,{xPercent:-59,opacity:.46},{xPercent:59,opacity:.58,duration:hero ? .47 : .29,
            ease:'power1.inOut',clearProps:'transform,opacity'},hero ? .30 : .099);
          flipTrack.call(showFace,[],hero ? .39 : .145);
        }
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
      complete=resolve;
      revealButton.onclick=()=>{
        sound.unlock();
        const remaining=cards.filter(card=>!card.dataset.flipped);
        remaining.forEach((card,i)=>flip(card,-1,i*.075+(onWinningTurn&&remaining.length>1&&i===remaining.length-1?.14:0)));
      };
    });
    handlers.abort();hint.hidden=true;
    revealButton.onclick=null;revealButton.disabled=true;
    function clearTable(){
      lastWatch?.stop();lastWatch=null;
      revealButton.hidden=true;revealButton.disabled=false;
      if(gsap)gsap.killTweensOf(cards.map(card=>card.querySelector('.tag-hang')));
      tags.replaceChildren();view.dataset.state='idle';delete view.dataset.floor;
      bag.clearBurst();gsap?.set(scene,{clearProps:'transform,opacity'});
      resetRibbon();
    }
    try{await onRevealed();}catch(error){clearTable();throw error;}
    if(directResult)return {clearTable};
    if(animated()){
      const finale=gsap.timeline({paused:true});
      const x=tags.getBoundingClientRect().left+tags.offsetWidth/2;
      cards.forEach(card=>{
        const rect=card.getBoundingClientRect();
        finale.to(card,{x:(x-rect.left-rect.width/2)*.63,y:-8,scale:.78,opacity:0,duration:.25,ease:'power2.in'},0);
      });
      await play(finale).done;
    }
    clearTable();
    return {};
  }

  function stageFlights(cards){
    const [mouthX,mouthY]=bag.mouth();
    const bounds=tags.getBoundingClientRect();
    const track=gsap.timeline({paused:true});
    cards.forEach((card,i)=>{
      const rect=card.getBoundingClientRect();
      const centerX=rect.left-bounds.left+rect.width/2, centerY=rect.top-bounds.top+rect.height/2;
      const dx=mouthX-centerX, dy=mouthY-centerY;
      const side=i<2?-1:1, outer=i===0||i===3;
      const fan=side*(outer?34:15);
      const scale=Math.min(bounds.height*(outer ? .335 : .36)/rect.height,bounds.width*.129/rect.width);
      const rig=card.querySelector('.tag-hang'), cord=card.querySelector('.tag-cord');
      const time=[.07,0,.035,.10][i], pocket=(i-1.5)*bag.size.width*.038;
      const crestX=bounds.width*[.205,.398,.60,.796][i]-centerX;
      const crestY=mouthY-bounds.height*(outer ? .27 : .40)-centerY;
      const back=i===1?180:0;
      card.dataset.airborne='true';
      if(back){
        const reverse=card.querySelector('.tag-cover').cloneNode(true);
        reverse.classList.add('tag-flight-reverse');
        card.querySelector('.tag-turn').append(reverse);
      }
      const seed=scale*.36;
      gsap.set(card,{x:dx+pocket,y:dy+rect.height*seed*.64,z:0,scale:seed,opacity:0,transformPerspective:760});
      gsap.set(rig,{rotationX:-17,rotationY:back+side*25});
      gsap.set(cord,{scaleY:.21,rotation:-fan*.55,'--cord-loop':1});
      track.to(card,{opacity:1,duration:.085},time);
      track.to(card,{y:crestY,duration:.64,ease:'power2.out'},time);
      track.to(card,{x:crestX,rotation:fan,duration:.57,ease:'sine.inOut'},time+.065);
      track.to(card,{z:12,scale,duration:.44,ease:'sine.out'},time);
      track.to(rig,{rotationX:3,rotationY:back-side*9,duration:.49,ease:'sine.out'},time);
      track.to(cord,{scaleY:.70,rotation:fan*.19,duration:.51,ease:'power2.out'},time+.105);
      // Let the outer pair drift at the apex while the inner pair hangs higher in the light.
      track.to(card,{x:crestX+side*bounds.width*.012,y:crestY+3,rotation:fan+side*2,duration:.27,ease:'sine.inOut'},time+.64);
      track.to(card,{x:0,y:5,z:0,scale:1,rotation:-fan*.09,duration:.54,ease:'sine.inOut'},time+.91);
      track.to(rig,{rotationX:0,rotationY:0,rotation:side*4,duration:.50,ease:'sine.inOut'},time+.91);
      track.to(cord,{scaleY:1,rotation:0,'--cord-loop':0,duration:.46,ease:'sine.inOut'},time+1.02);
      track.to(card,{y:0,rotation:0,duration:.27,ease:'sine.out'},time+1.45);
      track.to(rig,{rotation:0,duration:.37,ease:'elastic.out(1,.57)'},time+1.45);
    });
    // Single unified velvet fan swoosh as cards emerge + single unified ready settle when all 4 land together
    track.call(()=>sound.cardLaunch?.(),[],.05);
    track.call(()=>sound.cardSettle?.(),[],1.48);
    return track;
  }

  function openingFlash(){
    const track=gsap.timeline({paused:true});
    track.fromTo(glow,{opacity:.88,scale:.93},{opacity:0,scale:1.20,duration:.81,ease:'power2.out',clearProps:'opacity,transform'},0);
    track.fromTo(flashLayer,{opacity:.075},{opacity:0,duration:.34,ease:'power3.out',clearProps:'opacity'},0);
    return play(track);
  }

  function presentCard(dialog){
    if(!animated())return;
    dialog.dataset.premiere='true';
    const surface=dialog.querySelector('.roast-surface');
    const copy=dialog.querySelectorAll('.roast-copy > :not(ul), #roast-items');
    const gloss=dialog.querySelector('.roast-sheen');
    const track=gsap.timeline({paused:true});
    track.fromTo(surface,{opacity:.4,y:14},
      {opacity:1,y:0,duration:.36,ease:'power2.out',clearProps:'transform,opacity'},0);
    track.fromTo(copy,{opacity:0,y:8},{opacity:1,y:0,duration:.31,stagger:.063,ease:'power2.out'},.18);
    track.fromTo(gloss,{xPercent:-135,opacity:.66},{xPercent:140,opacity:.32,duration:.54,ease:'power2.inOut'},.30);
    track.call(()=>sound.impact(),[],.23);
    const animation=play(track);
    dialog.addEventListener('close',()=>{
      animation.stop();
      delete dialog.dataset.premiere;
      gsap.set([surface,gloss,...copy],{clearProps:'transform,opacity'});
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
  prepareStageSurfaces();
  paint();
  paintRibbon(bag.rest);
  return {animate, setLocked, resetRibbon, presentCard, stamp:sound.stamp};
};
