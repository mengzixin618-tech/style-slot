import * as THREE from './assets/vendor/build/three.module.js';
import {RoomEnvironment} from './assets/vendor/examples/jsm/environments/RoomEnvironment.js';
import {GLTFLoader} from './assets/vendor/examples/jsm/loaders/GLTFLoader.js';
import {finishTextile} from './textile-finish.js';

const loader = new GLTFLoader();
const archive = new Map();
const modelIds = new Set(['mei', 'aisha', 'kenji']);
const slots = ['top', 'bottom', 'shoes'];
let framing;

function loadFraming() {
  if (!framing) {
    framing = fetch(new URL('./assets/atelier/framing.json', import.meta.url)).then(response => {
      if (!response.ok) throw new Error('Missing camera measurements');
      return response.json();
    }).catch(error => { framing = null; throw error; });
  }
  return framing;
}

function makeStudio(canvas){
  const renderer=new THREE.WebGLRenderer({canvas,alpha:false,antialias:true,preserveDrawingBuffer:true});
  renderer.setClearColor('#eeece7');renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;
  const scene=new THREE.Scene(),pmrem=new THREE.PMREMGenerator(renderer),room=new RoomEnvironment();
  const probe=pmrem.fromScene(room,.035);
  scene.environment=probe.texture;scene.environmentIntensity=.52;
  room.dispose();pmrem.dispose();
  for(const [color,power,x,y,z] of [[0xffeddf,1.62,-3,4,5],[0xe6efff,.52,4,1,2],[0xffeee1,1.05,2,5,-3]]){
    const light=new THREE.DirectionalLight(color,power);
    light.position.set(x,y,z);scene.add(light);
  }
  const size=64,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const n=(y*size+x)*4,r=Math.hypot(x-size/2,y-size/2)/(size/2);
    data[n]=data[n+1]=data[n+2]=53;data[n+3]=Math.round(73*Math.max(0,1-r)**1.8);
  }
  const texture=new THREE.DataTexture(data,size,size);texture.magFilter=THREE.LinearFilter;texture.needsUpdate=true;
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(1.18,.66),new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=-.008;
  scene.add(shadow);
  const camera=new THREE.PerspectiveCamera(32,1,.01,25);
  return {renderer,scene,camera,shadow};
}

function disposeGroup(group){
  group.removeFromParent();
  group.traverse(mesh=>{
    if(mesh.isMesh){mesh.geometry.dispose();mesh.material.dispose();}
  });
}

// The Blender exports are posed in metres. Keep the full-precision UVs and
// material maps on every draw, including the shop thumbnails and look cards.
function loadWardrobe(id) {
  if (!archive.has(id)) {
    const url = new URL('./assets/atelier/' + id + '.glb', import.meta.url);
    const pending = loader.loadAsync(url.href).then(({scene}) => {
      scene.updateMatrixWorld(true);
      const groups = new Map();
      scene.traverse(mesh => {
        if (!mesh.isMesh) return;
        let node = mesh;
        while (node && !node.userData.slot) node = node.parent;
        if (!node) return;
        for (const material of [].concat(mesh.material)) finishTextile(material);
        const {slot, item, skin} = node.userData;
        const key = slot + '/' + item;
        if (!groups.has(key)) {
          const group = new THREE.Group();
          group.userData = {slot, item, skin};
          groups.set(key, group);
        }
        const part = mesh.clone(false);
        part.matrix.copy(mesh.matrixWorld);
        part.matrixAutoUpdate = false;
        groups.get(key).add(part);
      });
      if (!groups.has('top/C004') || !groups.has('shoes/C028')) {
        throw new Error('Incomplete Blender wardrobe: ' + id);
      }
      // Buttons, seams and garment surfaces can share a depth value. Keep their
      // draw order independent of the order in which image decoders finish.
      let order = 0;
      for (const group of groups.values()) for (const part of group.children) part.renderOrder = ++order;
      return groups;
    }).catch(error => { archive.delete(id); throw error; });
    archive.set(id, pending);
  }
  return archive.get(id);
}

function makeInstance(source, anisotropy) {
  const root = new THREE.Group(), groups = new Map(), hair = new Map();
  const hosiery = {value:0}, calfLimit = {value:.17}, footMaterials = new Map(), pockets = [], nails = [];
  for (const [key, prototype] of source) {
    const group = prototype.clone();
    const isHair = key === 'base/hair' || key === 'hair/wave';
    group.traverse(mesh => {
      if (!mesh.isMesh) return;
      if (mesh.material.name === 'Hosiery toe pocket') pockets.push(mesh);
      if (mesh.material.name.startsWith('Dermis nail ')) nails.push(mesh);
      function prepare(material) {
        for (const map of [material.map, material.normalMap, material.roughnessMap]) {
          if (map && map.anisotropy !== anisotropy) {
            map.anisotropy = anisotropy;
            map.needsUpdate = true;
          }
        }
        if (/^(Dermis (?!nail)|Hosiery toe pocket)/.test(material.name)) {
          if (!footMaterials.has(material)) {
            const copy = material.clone();
            copy.customProgramCacheKey = () => 'woven-socks-1';
            copy.onBeforeCompile = shader => {
              shader.uniforms.sockStyle = hosiery;
              shader.uniforms.calfLimit = calfLimit;
              shader.vertexShader = 'varying vec3 anklePosition;\n' + shader.vertexShader.replace(
                '#include <worldpos_vertex>', '#include <worldpos_vertex>\n anklePosition=(modelMatrix*vec4(transformed,1.)).xyz;');
              shader.fragmentShader = 'varying vec3 anklePosition;\nuniform float sockStyle, calfLimit;\n' + shader.fragmentShader.replace(
                '#include <color_fragment>', `#include <color_fragment>
                  if(anklePosition.y>calfLimit) discard;
                  float cuff = sockStyle < 1.5 ? .182 : .255;
                  float hem = cuff - anklePosition.y;
                  float knitMask = step(.5,sockStyle)*smoothstep(-.0007,.0007,hem);
                  float ribUV = (anklePosition.x+.47*anklePosition.z)*330.;
                  float rib = cos(6.28318*ribUV)*(1.-smoothstep(.18,.49,fwidth(ribUV)));
                  vec3 yarn = vec3(.88,.82,.68);
                  if(sockStyle>1.5){
                    yarn=vec3(.040,.105,.072);
                    float bar = max(1.-smoothstep(.0028,.004,abs(hem-.013)),1.-smoothstep(.0028,.004,abs(hem-.026)));
                    yarn=mix(yarn,vec3(.88,.83,.69),bar);
                  }
                  yarn *= 1.+.055*rib-.16*exp(-abs(hem-.002)*650.);
                  diffuseColor.rgb=mix(diffuseColor.rgb,yarn,knitMask);
                `).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,.94,knitMask);');
            };
            footMaterials.set(material,copy);
          }
          return footMaterials.get(material);
        }
        if (!isHair) return material;
        const copy = material.clone();
        copy.side = THREE.DoubleSide;
        copy.alphaTest = Math.max(.12, copy.alphaTest);
        copy.transparent = true;
        copy.depthWrite = false;
        copy.roughness = .94;
        copy.envMapIntensity = .18;
        hair.set(copy, copy.color.clone());
        return copy;
      }
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(prepare) : prepare(mesh.material);
      if (isHair) mesh.renderOrder = 2;
    });
    group.visible = false;
    root.add(group);
    groups.set(key, group);
  }
  const chestnut = new THREE.Color('#d8a68b');
  return {
    root, groups,
    setSelection(selection, tint) {
      hosiery.value = ({crew:1,varsity:2})[selection.socks] || 0;
      calfLimit.value = selection.bottom==='C006' ? .36 : selection.bottom==='skirt' ? .71 : .165;
      for (const mesh of pockets) mesh.visible = hosiery.value > 0;
      for (const mesh of nails) mesh.visible = !hosiery.value;
      for (const group of groups.values()) {
        const {slot, item} = group.userData;
        if (slot === 'base' && item === 'hair') {
          group.visible = tint !== 'wave' || !groups.has('hair/wave');
        } else {
          group.visible = slot === 'base' || selection[slot] === item;
        }
      }
      for (const [material, color] of hair) {
        material.color.copy(color);
        if (tint === 'wave') material.color.multiply(chestnut);
      }
    }
  };
}

function sceneBox(groups) {
  const bounds = new THREE.Box3();
  for (const group of groups) bounds.expandByObject(group, true);
  return bounds;
}

function aim(camera, target, distance, theta, pitch) {
  camera.position.set(target.x + Math.sin(theta) * distance, target.y + pitch * distance,
    target.z + Math.cos(theta) * distance);
  camera.lookAt(target);
  camera.updateProjectionMatrix();
}

function cameraViews(points) {
  const at = key => new THREE.Vector3().fromArray(points[key]);
  const portrait = at('eye');
  portrait.y -= .031;
  return {
    full: [at('full'), points.height * 1.12, .76],
    face: [portrait, .385, .27], ear: [at('ear'), .24, .18], fabric: [at('fabric'), .64, .48],
    neck: [at('neck'), .43, .32], bottom: [at('bottom'), .96, .50],
    feet: [at('feet'), .38, .46], hand: [at('hand'), .33, .24]
  };
}

export function createFashionStudio(canvas) {
  const {renderer, scene, camera, shadow} = makeStudio(canvas);
  const figures = new Map(), anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  let active, views, revision = 0, width = 0, height = 0, lastKey;
  async function setLook(items, look, requested) {
    const id = modelIds.has(requested) ? requested : 'mei';
    const key = JSON.stringify([id, items.map(p => p.id), look]);
    const thisRevision = ++revision;
    if (key === lastKey) return false;
    const [source, measurements] = await Promise.all([loadWardrobe(id), loadFraming()]);
    if (thisRevision !== revision) return false;
    if (!figures.has(id)) figures.set(id, makeInstance(source, anisotropy));
    const next = figures.get(id);
    const selection = {...look};
    for (const [i, slot] of slots.entries()) {
      const item = items[i];
      const garment = next.groups.get(slot + '/' + item.id) || next.groups.get(slot + '/' + item.cut);
      if (!garment) throw new Error('Missing Blender garment: ' + slot + '/' + item.id);
      selection[slot] = garment.userData.item;
      if (slot === 'top') selection.skin = garment.userData.skin;
    }
    if (!next.groups.has('skin/' + selection.skin)) {
      throw new Error('Missing matching neck and arms for ' + selection.top);
    }
    if (next !== active) {
      active?.root.removeFromParent();
      scene.add(next.root);
      active = next;
    }
    active.setSelection(selection, look.hair);
    views = cameraViews(measurements[id]);
    shadow.position.x = views.full[0].x;
    shadow.position.z = views.feet[0].z;
    lastKey = key;
    return true;
  }
  function render(w, h, view, angle, zoom = 1, interactive = true) {
    if (!views) return canvas;
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    if (w !== width || h !== height) { width = w; height = h; renderer.setSize(w, h, false); }
    camera.aspect = w / h;
    const [target, span, minWidth] = views[view] || views.full;
    const distance = Math.max(span, minWidth / camera.aspect) /
      (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * zoom);
    const orbit = view === 'ear' && target.x < views.face[0].x ? angle - 90 : angle;
    aim(camera, target, distance, (orbit % 360) * Math.PI / 180, view === 'feet' ? .14 : .022);
    renderer.render(scene, camera);
    if (interactive) canvas.dataset.rendered = 'true';
    return canvas;
  }
  return {setLook, render};
}

export function createProductStudio(canvas) {
  const {renderer, scene, shadow} = makeStudio(canvas);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 25);
  shadow.visible = false;
  renderer.setClearColor('#f0eeea');
  let current, privateGeometry = [];
  async function draw(items, index, look, w = 360, h = 425, angle = .24, accessory) {
    const source = await loadWardrobe('mei');
    const key = index < slots.length ? slots[index] + '/' + items[index].id :
      accessory ? accessory.join('/') : look.neck && look.neck !== 'none' ? 'neck/' + look.neck : 'ear/' + look.ear;
    const model = source.get(key);
    if (!model) throw new Error('Missing Blender product: ' + key);
    current?.removeFromParent();
    for (const geometry of privateGeometry) geometry.dispose();
    privateGeometry = [];
    current = model.clone();
    // The fitted shoe and skirt groups can contain the wearer through their openings.
    // Remove those meshes for isolated product photographs.
    const removable = [];
    current.traverse(part => {
      if (part.isMesh && [].concat(part.material).every(m => /^(Dermis |Skin_|Hosiery )/i.test(m.name))) removable.push(part);
      else if (part.isMesh) for (const mat of [].concat(part.material)) {
        for (const tex of [mat.map,mat.normalMap]) if (tex) tex.anisotropy = Math.min(8,renderer.capabilities.getMaxAnisotropy());
      }
    });
    for (const part of removable) part.removeFromParent();
    scene.add(current);
    if (key === 'ear/pearl') {
      // Photograph a pair laid side by side, preserving each earring at actual size.
      const center = sceneBox([current]).getCenter(new THREE.Vector3());
      const halfDistance = sceneBox([current]).getSize(new THREE.Vector3()).x * .5;
      const point = new THREE.Vector3();
      current.traverse(part => {
        if (!part.isMesh) return;
        const geometry = part.geometry.clone();
        geometry.applyMatrix4(part.matrixWorld);
        const position = geometry.getAttribute('position');
        for (let i = 0; i < position.count; i++) {
          point.fromBufferAttribute(position, i);
          point.x -= Math.sign(point.x - center.x) * (halfDistance - .014);
          position.setXYZ(i, point.x, point.y, point.z);
        }
        geometry.computeBoundingBox(); geometry.computeBoundingSphere();
        part.matrix.identity(); part.matrixWorldNeedsUpdate = true;
        part.geometry = geometry; privateGeometry.push(geometry);
      });
    }
    const box = sceneBox([current]), target = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    shadow.visible = index === 2;
    if (shadow.visible) {
      shadow.position.set(target.x, box.min.y - .0007, target.z);
      shadow.scale.set(size.x * 1.55, size.z * 2.0, 1);
    }
    const pitch = index === 2 ? .36 : .075;
    aim(camera, target, 3, angle, pitch); camera.updateMatrixWorld();
    const projection = new THREE.Box2(), point = new THREE.Vector3();
    const projected = new THREE.Vector2(), localToCamera = new THREE.Matrix4();
    current.traverse(mesh => {
      if (!mesh.isMesh) return;
      localToCamera.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld);
      const vertices = mesh.geometry.attributes.position;
      for (let i = 0; i < vertices.count; i++) {
        point.fromBufferAttribute(vertices, i).applyMatrix4(localToCamera);
        projection.expandByPoint(projected.set(point.x, point.y));
      }
    });
    const extent = projection.getSize(new THREE.Vector2()), center = projection.getCenter(new THREE.Vector2());
    const halfHeight = Math.max(extent.y, extent.x * h / w) * .57;
    const halfWidth = halfHeight * w / h;
    camera.left = center.x - halfWidth; camera.right = center.x + halfWidth;
    camera.top = center.y + halfHeight; camera.bottom = center.y - halfHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false); renderer.render(scene, camera);
    return canvas.toDataURL('image/webp', .92);
  }
  return {draw};
}

export function createDraftViewer(canvas){
  const {renderer,scene,camera,shadow}=makeStudio(canvas);
  shadow.visible=false;
  let product,scale=new THREE.Vector3();
  const center=new THREE.Vector3();
  async function load(url){
    const {scene:model}=await loader.loadAsync(url);
    if(product)disposeGroup(product);
    product=model;scene.add(product);
    const box=new THREE.Box3().setFromObject(model,true);
    box.getCenter(center);box.getSize(scale);
  }
  function draw(angle){
    if(!product)return;
    const {clientWidth:w,clientHeight:h}=canvas;
    renderer.setSize(Math.round(w*Math.min(devicePixelRatio,2)),Math.round(h*Math.min(devicePixelRatio,2)),false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    const distance=Math.max(...scale.toArray())*2.6;
    camera.position.set(center.x+Math.sin(angle)*distance,center.y+.27*distance,center.z+Math.cos(angle)*distance);
    camera.lookAt(center);renderer.render(scene,camera);
  }
  return {load,draw};
}
