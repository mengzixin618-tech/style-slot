import * as THREE from 'three';
import { EffectComposer } from './assets/pack-vendor/postprocessing/EffectComposer.js';
import { RenderPass } from './assets/pack-vendor/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './assets/pack-vendor/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './assets/pack-vendor/postprocessing/OutputPass.js';
import { createPackEffects, stageSpotlight, studioEnvironment } from './pack-effects.js?v=pack-recovery';
import { createPackDisplay, tabletopY } from './pack-display.js';

function texture(width, height, color = false) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return map;
}

function paperGrain() {
  const map = texture(192, 192);
  const context = map.image.getContext('2d');
  const pixels = context.createImageData(192, 192);
  let seed = 2026;
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const grain = (seed >>> 24) * .24;
    pixels.data.set([116 + grain, 200 + grain * .8, 116 + grain, 255], i);
  }
  context.putImageData(pixels, 0, 0);
  return map;
}

function makeSurface(material, capacity) {
  const geometry = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
    geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(capacity * size), size)
      .setUsage(THREE.DynamicDrawUsage));
  }
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return { geometry, mesh, count: 0 };
}

function printedPaper(material,ink) {
  material.onBeforeCompile = shader => {
    shader.uniforms.packInk=ink;
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform float packInk;
    `).replace('#include <map_fragment>',`
      float printCoverage=clamp((1.-texture2D(map,vMapUv).r)/(1.-.00560539),0.,1.);
    `).replace('#include <colorspace_fragment>',`#include <colorspace_fragment>
      gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(packInk),printCoverage);
    `);
  };
  return material;
}

export function createPackRenderer(canvas, invalidate, model) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  const backdrop=texture(512,384,true);
  const backdropCtx=backdrop.image.getContext('2d');
  const backdropWash=backdropCtx.createRadialGradient(254,42,6,254,124,336);
  backdropWash.addColorStop(0,'#302f30');backdropWash.addColorStop(.48,'#1c1b1d');backdropWash.addColorStop(1,'#08080a');
  backdropCtx.fillStyle=backdropWash;backdropCtx.fillRect(0,0,512,384);
  backdropCtx.save();backdropCtx.translate(256,326);backdropCtx.scale(196,36);
  const floorWash=backdropCtx.createRadialGradient(0,0,0,0,0,1);
  floorWash.addColorStop(0,'#8e898047');floorWash.addColorStop(1,'#8e898000');
  backdropCtx.fillStyle=floorWash;backdropCtx.fillRect(-1,-1,2,2);backdropCtx.restore();
  backdrop.needsUpdate=true;
  scene.background=backdrop;
  const camera = new THREE.PerspectiveCamera(34, 1, .1, 15);
  camera.position.z = 3.4;
  camera.updateMatrixWorld();
  function createBloomPipeline(){
    const composer=new EffectComposer(renderer);
    const bloom=new UnrealBloomPass(new THREE.Vector2(1,1),.17,.23,2.55);
    const output=new OutputPass();
    composer.addPass(new RenderPass(scene,camera));
    composer.addPass(bloom);
    composer.addPass(output);
    return {composer,bloom,output};
  }
  let {composer,bloom,output}=createBloomPipeline();

  const bag = new THREE.Group();
  scene.add(bag);
  const display = createPackDisplay(scene);
  const stage = canvas.closest('#pack-view');

  let environment = studioEnvironment(renderer);
  scene.environment = environment.texture;
  scene.environmentIntensity = .58;
  const key = new THREE.DirectionalLight(0xfffaf2, 2.85);
  key.position.set(-2.4, 3.6, 4.8);
  const fill = new THREE.HemisphereLight(0xfffbf5,0xd4ccbf,.86);
  const rim = new THREE.DirectionalLight(0xf7f5f0, .85);
  const mouthLight = new THREE.PointLight(0xffd395,0,.94,2);
  const spotlight=stageSpotlight(scene);
  bag.add(mouthLight);
  scene.add(key, fill, rim);

  const prints = [texture(1024, 1024, true), texture(1024, 1024, true), texture(512, 128, true)];
  prints[2].wrapS = THREE.RepeatWrapping;
  for (const map of prints) map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const grain = paperGrain();
  const paper = { side: THREE.DoubleSide, metalness: 0, roughness: .96, roughnessMap: grain,
    bumpMap: grain, bumpScale: .00065 };
  const cloth = { side: THREE.DoubleSide, metalness: 0, roughness: .68,
    sheen: .45, sheenColor: 0x6a6a72, sheenRoughness: .55, clearcoat: 0,
    specularIntensity: .24, envMapIntensity: .32 };
  const ink={value:.06666667};
  const materials = [
    printedPaper(new THREE.MeshStandardMaterial({ ...paper, map: prints[0], color: 0xfffcf7 }),ink),
    printedPaper(new THREE.MeshStandardMaterial({ ...paper, map: prints[1], color: 0xfffcf7 }),ink),
    new THREE.MeshStandardMaterial({ ...paper, color: 0xe8e4dc }),
    new THREE.MeshStandardMaterial({ ...paper, color: 0x7d756b, emissive:0xffdfb5, emissiveIntensity:0 }),
    new THREE.MeshPhysicalMaterial({ ...cloth, map: prints[2], bumpMap: prints[2], bumpScale: .00016 }),
    new THREE.MeshPhysicalMaterial({ ...cloth, color: 0x151518 }),
    new THREE.MeshStandardMaterial({ color: 0x262327, roughness: .82, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x443e43, metalness: .55, roughness: .42, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ ...paper, color: 0xffedcf }),
    new THREE.MeshStandardMaterial({ ...paper, color: 0xa29177 }),
    new THREE.MeshStandardMaterial({color:0x84786a,roughness:.39,metalness:.69,side:THREE.DoubleSide}),
  ];
  // The opaque tape is printed on both faces. Mirror across its width on the
  // reverse face so the letterforms survive a turnover without reversing travel.
  materials[4].onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 printUv=vMapUv, dx=dFdx(vMapUv), dy=dFdy(vMapUv);
      if(dx.x*dy.y-dx.y*dy.x<0.)printUv.y=1.-printUv.y;
      diffuseColor*=texture2D(map,printUv);
    `);
  };
  // Each surface stays allocated as the knot shrinks or the inner wall becomes visible.
  const parts=model.parts;
  const capacities=[parts.PaperFront.indices.length,parts.PaperBack.indices.length,parts.SidePleats.indices.length+12,144,
    124*6*6+parts.RibbonLoopL.indices.length+parts.RibbonLoopR.indices.length,2280,3360,2880,648,384,
    parts.EyeletsFront.indices.length+parts.EyeletsBack.indices.length];
  const surfaces=materials.map((material,index)=>makeSurface(material,capacities[index]));
  for (const {mesh} of surfaces) {
    bag.add(mesh);
  }

  const mouthGlow=texture(256,64,true);
  const mouthCtx=mouthGlow.image.getContext('2d');
  mouthCtx.translate(128,32);mouthCtx.scale(128,32);
  const pool=mouthCtx.createRadialGradient(0,0,0,0,0,1);
  pool.addColorStop(0,'#fffaf0');pool.addColorStop(.36,'#fff3dfbb');pool.addColorStop(.72,'#fff0cd35');pool.addColorStop(1,'#fff0cd00');
  mouthCtx.fillStyle=pool;mouthCtx.fillRect(-1,-1,2,2);mouthGlow.needsUpdate=true;
  const seamMaterial = new THREE.MeshBasicMaterial({ map:mouthGlow, transparent: true, opacity: 0,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const seam = new THREE.Mesh(new THREE.PlaneGeometry(.77, .11), seamMaterial);
  seam.rotation.x = -Math.PI / 2;
  bag.add(seam);

  const effects=createPackEffects(scene);
  const point=new THREE.Vector3(), mouth=new THREE.Vector3(), corner=new THREE.Vector3();
  const pointer=new THREE.Vector2(), follow=new THREE.Vector2();
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const lowConcurrency=(navigator.hardwareConcurrency||8)<=4;
  let width=0,height=0,pixelRatio=0,bloomRatio=0,baseFov=34,idle=false,onScreen=true,frozen,keepDrawing=false;
  let contextLost=false;
  let floatAmount=0,lastFrame=0,postprocess=false;
  let warmed=false,warmHandle=0;
  const idleTask=window.requestIdleCallback?.bind(window)||window.setTimeout.bind(window);
  const cancelIdleTask=window.cancelIdleCallback?.bind(window)||window.clearTimeout.bind(window);
  const visibility = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) invalidate();
  });
  visibility.observe(canvas);
  function resumeVisible(){
    if(onScreen&&!document.hidden)invalidate();
  }
  function disposeBloomPipeline(){
    bloom.dispose();composer.dispose();output.dispose();
  }
  function loseContext(event){
    event.preventDefault();
    if(contextLost)return;
    contextLost=true;
    canvas.dataset.context='lost';
    if(warmHandle)cancelIdleTask(warmHandle);
    warmHandle=0;
    // Remove the GPU disposal listeners while the context is still lost. The scene
    // keeps its CPU geometry, textures and particle state for the next context.
    const resources=new Set([...prints,grain,backdrop]);
    scene.traverse(object=>{
      if(object.isInstancedMesh)object.dispose();
      if(object.geometry)resources.add(object.geometry);
      for(const material of [].concat(object.material||[])){
        resources.add(material);
        if(material.map)resources.add(material.map);
      }
    });
    for(const resource of resources)resource.dispose();
    environment.dispose();
    disposeBloomPipeline();
  }
  function restoreContext(){
    environment=studioEnvironment(renderer);
    scene.environment=environment.texture;
    ({composer,bloom,output}=createBloomPipeline());
    width=0;
    for(const map of [...prints,grain,backdrop])map.needsUpdate=true;
    updateGeometry();
    warmed=false;
    delete canvas.dataset.warmed;
    contextLost=false;
    canvas.dataset.context='restored';
    resumeVisible();
  }
  canvas.addEventListener('webglcontextlost',loseContext);
  canvas.addEventListener('webglcontextrestored',restoreContext);
  document.addEventListener('visibilitychange',resumeVisible);
  reducedMotion.addEventListener('change',resumeVisible);

  function queueWarmup(){
    if(warmHandle||warmed||contextLost||reducedMotion.matches||!onScreen||stage.dataset.state&&stage.dataset.state!=='idle')return;
    warmHandle=idleTask(()=>{
      warmHandle=0;
      if(contextLost||!onScreen||document.hidden||stage.dataset.state&&stage.dataset.state!=='idle')return;
      composer.renderToScreen=false;
      try{effects.prewarm(()=>composer.render());}
      finally{composer.renderToScreen=true;}
      warmed=true;
      canvas.dataset.warmed='true';
    });
  }

  function print(atlas) {
    const face = atlas.width / 2;
    prints.forEach((map, index) => {
      const { width, height } = map.image;
      map.image.getContext('2d').drawImage(atlas, index === 1 ? face : 0, index === 2 ? face : 0,
        face, index === 2 ? face / 4 : face, 0, 0, width, height);
      map.needsUpdate = true;
    });
  }

  function triangle(a, b, c) {
    const surface = surfaces[a.k];
    const { position, normal, uv } = surface.geometry.attributes;
    for (const vertex of [a, b, c]) {
      const i = surface.count++;
      position.setXYZ(i, vertex.world[0], -vertex.world[1], vertex.world[2]);
      normal.setXYZ(i, vertex.normal[0], -vertex.normal[1], vertex.normal[2]);
      uv.setXY(i, vertex.u, 1 - vertex.v);
    }
  }

  function updateGeometry() {
    for (const { geometry, count } of surfaces) {
      geometry.setDrawRange(0, count);
      for (const attribute of Object.values(geometry.attributes)) {
        attribute.clearUpdateRanges();
        if (count) attribute.addUpdateRange(0, count * attribute.itemSize);
        attribute.needsUpdate = true;
      }
    }
  }

  function frame({ w, h, pixelsPerUnit, bagScale, angle, tilt, pose, time, top, lip }) {
    const reduced=reducedMotion.matches;
    const lite=w<480||lowConcurrency||reduced;
    const ratio=Math.min(lite?1:1.6,devicePixelRatio||1);
    const targetBloomRatio=Math.min(ratio,lite?.75:1);
    if (width !== w || height !== h || pixelRatio !== ratio || bloomRatio !== targetBloomRatio) {
      width = w;
      height = h;
      pixelRatio = ratio;
      bloomRatio = targetBloomRatio;
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      if(!contextLost){
        composer.setPixelRatio(bloomRatio);
        composer.setSize(w,h);
      }
      baseFov = THREE.MathUtils.radToDeg(2 * Math.atan(h / (2 * 3.4 * pixelsPerUnit)));
      camera.setViewOffset(w, h, 0, h * .018, w, h);
    }
    const charge=pose.charge||0, focus=pose.focus||0;
    const ambientDim=.65*Math.max(focus,THREE.MathUtils.smoothstep(charge,.10,.95));
    scene.environmentIntensity=.58*(1-ambientDim);
    fill.intensity=.86*(1-ambientDim);
    const age=pose.effectAge??Infinity;
    const flash = age < 1.2 ? 1 - THREE.MathUtils.smoothstep(age, .35, 1.2) : 0;
    // Reserve the HDR bloom for the opening light, so pulling stays readable.
    postprocess = !reduced && flash > 0 && (pose.opening > .55 || pose.light > .25);
    bloom.strength = flash * (lite?.095:.17);
    effects.setDensity(reduced?.3:lite?.55:1);
    if(canvas.dataset.bloom!==(postprocess?'active':'idle'))canvas.dataset.bloom=postprocess?'active':'idle';
    if(pose.freeze)frozen??=time;
    else frozen=undefined;
    const clock=frozen??time;
    if(camera.fov!==baseFov){camera.fov=baseFov;camera.updateProjectionMatrix();}
    const framing=pose.framing||0;
    const dolly=.30*focus+.51*framing;
    // Dolly toward the mouth while keeping the contact point at the same screen height.
    const cameraZ=3.4-dolly;
    camera.position.set(0,tabletopY+(.12-tabletopY)*cameraZ/3.4,cameraZ);
    camera.updateMatrixWorld();
    if(idle)follow.lerp(pointer,.15);
    else follow.set(0,0);
    const dt=Math.min(50,Math.max(0,clock-lastFrame));
    lastFrame=clock;
    floatAmount+=(Number(idle)-floatAmount)*(1-Math.exp(-dt/86));
    const wave=(.5+.5*Math.sin(clock*2*Math.PI/3000))*floatAmount;
    const floatPixels=Math.max(0,wave)*Math.min(2.0,h*.007);
    canvas.parentElement.style.setProperty('--float-rise',floatPixels.toFixed(2));
    bag.rotation.set(-tilt+follow.y*.052,angle+follow.x*.065,-charge*.025);
    bag.scale.set(bagScale*(1+charge*.028),bagScale*(1-charge*.026),bagScale);
    let lowest=Infinity;
    for(const x of [-.5,.5])for(const z of [-.165,.165]){
      corner.set(x,-top-.78,z).multiply(bag.scale).applyQuaternion(bag.quaternion);
      lowest=Math.min(lowest,corner.y);
    }
    bag.position.set(0,tabletopY-lowest+floatPixels/pixelsPerUnit,0);
    bag.visible=(pose.bagFade||0)<1;
    bag.updateMatrixWorld();
    // Follow the physical mouth with the camera. Leave headroom for the top two tags.
    if(framing){
      mouth.set(0,-top-.019,0).applyMatrix4(bag.matrixWorld);
      const distance=cameraZ-mouth.z;
      const screenY=(1-point.copy(mouth).project(camera).y)/2;
      camera.position.y+=(.665-screenY)*2*distance*Math.tan(camera.fov*Math.PI/360)*framing;
      camera.updateMatrixWorld();
    }
    display.shade(pose.bagFade||0,wave);

    scene.environmentRotation.y=-.26+charge*.39+follow.x*.16;
    rim.position.set(2.75-charge*5,1.5+charge*.88,-.5+charge*1.16);
    rim.intensity=.85+charge*.29;
    spotlight.illuminate(charge,focus);
    const leak=pose.light||0;
    seam.position.set(0,-top-.01,0);
    seam.scale.y=Math.max(.043,(lip*2-.009)/.11);
    const cavity=flash*THREE.MathUtils.smoothstep(pose.opening||0,.3,.9);
    materials[3].emissiveIntensity=cavity*.93;
    seamMaterial.color.setRGB(1+1.6*cavity,1+1.35*cavity,1+1.1*cavity);
    seamMaterial.opacity=Math.max(leak*.79,cavity*.95);
    seam.visible=seamMaterial.opacity>0;
    mouthLight.position.set(0,-top+.10,.054);
    mouthLight.intensity=leak*2.1+cavity*1.1;
    mouth.set(0,-top-.019,0).applyMatrix4(bag.matrixWorld);
    effects.draw(mouth,camera,clock,leak,pose.effectAge,charge);
    keepDrawing=onScreen&&!pose.freeze&&(idle||floatAmount>.012||charge>.56&&leak>.006);
  }

  return {
    print, triangle, updateGeometry, frame,
    draw(){
      if(contextLost||!onScreen||document.hidden)return;
      // Bloom is already composited into the HDR scene. The output quad maps it to the display.
      if(postprocess)composer.render();
      else renderer.render(scene,camera);
      if(keepDrawing)invalidate();
      queueWarmup();
    },
    beginGeometry() { for (const surface of surfaces) surface.count = 0; },
    project([x, y, z]) {
      point.set(x, -y, z).applyMatrix4(bag.matrixWorld).project(camera);
      return [(point.x + 1) * width / 2, (1 - point.y) * height / 2];
    },
    setIdle(value) { idle = value; invalidate(); },
    hover(x,y){pointer.set(x,y);invalidate();},
    burst(){effects.launch(mouth);invalidate();},
    clearBurst(){effects.reset();invalidate();},
    dispose() {
      visibility.disconnect();
      canvas.removeEventListener('webglcontextlost',loseContext);
      canvas.removeEventListener('webglcontextrestored',restoreContext);
      document.removeEventListener('visibilitychange',resumeVisible);
      reducedMotion.removeEventListener('change',resumeVisible);
      if(warmHandle)cancelIdleTask(warmHandle);
      for (const { geometry, mesh } of surfaces) { geometry.dispose(); mesh.material.dispose(); }
      for (const map of [...prints, grain]) map.dispose();
      seam.geometry.dispose(); seamMaterial.dispose();mouthGlow.dispose();
      effects.dispose();spotlight.dispose();display.dispose();
      disposeBloomPipeline();
      environment.dispose(); backdrop.dispose();renderer.dispose();
    },
  };
}
