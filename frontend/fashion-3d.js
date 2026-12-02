import * as THREE from './assets/vendor/build/three.module.js';
import {RoomEnvironment} from './assets/vendor/examples/jsm/environments/RoomEnvironment.js';
import {GLTFLoader} from './assets/vendor/examples/jsm/loaders/GLTFLoader.js';
import {makeWardrobeGeometry} from './outfit-model.js';
import {tailor} from './fashion-details.js';

export const models={
  mei:{name:'Mei',skin:'#bd8967',width:1,depth:1,height:1},
  aisha:{name:'Aisha',skin:'#86583c',width:1.16,depth:1.13,height:.98},
  kenji:{name:'Kenji',skin:'#c69775',width:1.18,depth:1.12,height:1.05}
};
const texel=.0057,origin=97.5,floor=329.7;
const roomAsset=new URL('./assets/',import.meta.url);
const loader=new GLTFLoader();
const clothTextures=new Map();
const cuts={
  knit:['cardigan','sweater','polo'],denim:['denim','cargo','pants'],silk:['satin','shirt','scarf'],
  grain:['boots','loafers','jacket','flats','coat'],mesh:['runner','sneakers'],glitter:['sparkle']
};

function materialPattern(type){
  if(clothTextures.has(type))return clothTextures.get(type);
  const size=64,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const a=x*Math.PI*2/size,b=y*Math.PI*2/size;
    const ridge=type==='knit'?.53*Math.cos(a*4+.75*Math.sin(b*2))+.19*Math.cos(b*4):
      type==='denim'?.44*Math.cos(a*3+b*5)+.19*Math.sin(b*8):
        type==='mesh'?.6*Math.sin(a*4)*Math.sin(b*5):
          type==='glitter'?.43*Math.sin(a*7+b*3)+.4*Math.cos(a*6-b*7):
            .28*Math.cos(a*4+b*3)+.24*Math.sin(a*7-b*6);
    const i=(y*size+x)*4;
    data[i]=data[i+1]=data[i+2]=127+Math.round(ridge*117);
    data[i+3]=255;
  }
  const t=new THREE.DataTexture(data,size,size);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipMapLinearFilter;
  t.generateMipmaps=true;t.needsUpdate=true;clothTextures.set(type,t);return t;
}

function surfaceMaterial(spec){
  const cut=spec.id==='C004'?'satin':spec.cut;
  const rgb=spec.rgb, color=new THREE.Color().setRGB(...rgb.map(c=>c/255),THREE.SRGBColorSpace);
  const textile=Object.keys(cuts).find(type=>cuts[type].includes(cut));
  const metal=cut==='metal'||(!cut&&rgb[0]>180&&rgb[1]>130&&rgb[2]<140);
  const shine=cut==='satin',skin=cut==='skin';
  return new THREE.MeshPhysicalMaterial({
    color,side:THREE.DoubleSide,metalness:metal?.73:cut==='sparkle'?.32:0,
    roughness:metal?.28:shine?.36:skin?.64:textile==='grain'?.65:.83,
    sheen:metal?0:skin?.15:shine?.65:textile?.38:.19,sheenColor:color.clone().lerp(new THREE.Color('#ffffff'),.35),
    sheenRoughness:shine?.28:.65,clearcoat:shine?.2:0,specularIntensity:skin?.63:.75,
    ...(textile&&textile!=='silk'?{bumpMap:materialPattern(textile),bumpScale:textile==='knit'?.0025:.0011}:{}),
    vertexColors:skin
  });
}

function toMesh(part,profile,detail=false){
  const source=part.vertices, count=source.length/6,positions=new Float32Array(count*3);
  const normal=new Float32Array(count*3),uv=new Float32Array(count*2),tone=new Float32Array(count*3);
  for(let i=0;i<count;i++){
    const a=i*6,p=i*3;
    const x=source[a]-origin,y=source[a+1],z=source[a+2];
    const taper=detail&&y<66?.91:1;
    const width=profile.width*taper,depth=profile.depth;
    positions[p]=x*texel*width;
    positions[p+1]=(floor-y)*texel*profile.height;
    positions[p+2]=z*texel*depth;
    const norm=Math.hypot(source[a+3]/width,source[a+4]/profile.height,source[a+5]/depth)||1;
    normal[p]=source[a+3]/width/norm;normal[p+1]=-source[a+4]/profile.height/norm;normal[p+2]=source[a+5]/depth/norm;
    uv[i*2]=(Math.atan2(x/(6+Math.abs(x)*.2),z/(6+Math.abs(z)*.5))/Math.PI+.99)*29;
    uv[i*2+1]=y/5.4;
    const shade=Math.max(0,1-Math.abs(y-161)/17)*.07+Math.max(0,source[a+5])*.025;
    tone[p]=.91+shade;tone[p+1]=.90+shade*.85;tone[p+2]=.87+shade*.82;
  }
  const indices=new Uint16Array(part.indices);
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
    const ux=positions[b]-positions[a],uy=positions[b+1]-positions[a+1],uz=positions[b+2]-positions[a+2];
    const vx=positions[c]-positions[a],vy=positions[c+1]-positions[a+1],vz=positions[c+2]-positions[a+2];
    const dot=(uy*vz-uz*vy)*normal[a]+(uz*vx-ux*vz)*normal[a+1]+(ux*vy-uy*vx)*normal[a+2];
    if(dot<0)[indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(positions,3));g.setAttribute('normal',new THREE.BufferAttribute(normal,3));
  g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.setIndex(new THREE.BufferAttribute(indices,1));
  if(part.material.cut==='skin')g.setAttribute('color',new THREE.BufferAttribute(tone,3));
  return new THREE.Mesh(g,surfaceMaterial(part.material));
}

function makeStudio(canvas){
  const renderer=new THREE.WebGLRenderer({canvas,alpha:false,antialias:true,preserveDrawingBuffer:true});
  renderer.setClearColor('#eeece7');renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;
  const scene=new THREE.Scene(),pmrem=new THREE.PMREMGenerator(renderer),room=new RoomEnvironment();
  const probe=pmrem.fromScene(room,.035);
  scene.environment=probe.texture;scene.environmentIntensity=.64;
  room.dispose();pmrem.dispose();
  for(const [color,power,x,y,z] of [[0xffecdc,2.0,-3,4,5],[0xeaf0ff,.67,4,1,2],[0xfff5e6,1.24,2,5,-3]]){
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

async function fitHead(id,profile){
  const {scene}=await loader.loadAsync(new URL('avatars/'+id+'.glb',roomAsset).href);
  scene.updateMatrixWorld(true);
  const face=scene.getObjectByName('Body');
  const box=new THREE.Box3().setFromObject(face,true);
  const center=box.getCenter(new THREE.Vector3());
  const faceHeight=box.max.y-box.min.y;
  const scale=.322/faceHeight*profile.height;
  // Align each original head to the collar; retain its facial topology, UVs and hair.
  scene.scale.setScalar(scale);
  scene.position.set(-center.x*scale,(floor-86)*texel*profile.height-box.min.y*scale,-center.z*scale-.009);
  scene.updateMatrixWorld(true);
  const eyes=[];
  scene.traverse(o=>{
    if(o.isBone&&/LeftEye$|RightEye$/.test(o.name))eyes.push(o.getWorldPosition(new THREE.Vector3()));
    if(!o.isMesh)return;
    o.frustumCulled=false;
    if(o.material.normalMap)o.material.normalScale.multiplyScalar(.64);
    if(o.name==='Hair'||o.material.transparent){
      o.material.alphaTest=.12;o.material.depthWrite=false;o.material.roughness=.9;o.material.envMapIntensity=.18;o.renderOrder=2;
    }
  });
  const eyeCenter=eyes[0]?.clone().lerp(eyes[1],.5)||new THREE.Vector3(0,1.58,.05);
  const eyeWidth=eyes[0]&&eyes[1]?Math.abs(eyes[0].x-eyes[1].x):.063;
  const bandY=eyeCenter.y-.033*profile.height,earRadius={mei:.063,aisha:.060,kenji:.066}[id];
  const ears=[-1,1].map(side=>new THREE.Vector3(eyeCenter.x+side*earRadius,bandY,eyeCenter.z-.054));
  return {scene,eyeCenter,eyeWidth,ears};
}

function headAccessory(part,index,breakdown,head,profile){
  const ear=index<breakdown.ears;
  const mesh=toMesh(part,profile,true);
  const cy=ear?50:43.2;
  const left=part.vertices[0]<origin;
  const x=ear?(left?-17.3:18.3):1.5;
  const z=ear?1.2:15.3;
  const base=new THREE.Vector3(x*texel*.91*profile.width,(floor-cy)*texel*profile.height,z*texel*profile.depth);
  const anchor=ear?head.ears[left?0:1]:head.eyeCenter.clone().add(new THREE.Vector3(0,0,.024));
  mesh.scale.setScalar(ear?.63:Math.max(.65,Math.min(.95,head.eyeWidth/.083)));
  mesh.position.copy(anchor).sub(base.multiplyScalar(mesh.scale.x));
  return mesh;
}

const defaultProfile=models.mei;
const views={full:[.87,1.99,0],face:[1.57,.46,.05],fabric:[1.22,.72,.05],bottom:[.72,1.01,.02],feet:[.16,.54,.06],neck:[1.39,.49,.075]};
export function createFashionStudio(canvas){
  const {renderer,scene,camera}=makeStudio(canvas);
  const pool=new Map();
  let activeHead,body,lastKey='',request=0,width=0,height=0;
  function render(w,h,view,angle,zoom=1,interactive=true){
    w=Math.max(1,Math.round(w));h=Math.max(1,Math.round(h));
    if(w!==width||h!==height){width=w;height=h;renderer.setSize(w,h,false);}
    camera.aspect=w/h;
    const [center,size,z]=views[view]||views.full;
    const fitWidth=view==='full'?.8:view==='face'?.33:size*.63;
    const distance=Math.max(size,fitWidth/camera.aspect)/(2*Math.tan(Math.PI*camera.fov/360))/zoom;
    const pitch=view==='full'?.07:.035,theta=angle*Math.PI/180;
    camera.position.set(Math.sin(theta)*distance,center+distance*pitch,Math.cos(theta)*distance+z);
    camera.lookAt(0,center,z);camera.updateProjectionMatrix();
    renderer.render(scene,camera);
    if(interactive)canvas.dataset.rendered='true';
    return canvas;
  }
  async function setLook(items,look,model){
    const id=Object.hasOwn(models,model)?model:'mei',profile=models[id];
    const key=JSON.stringify([id,items.map(item=>[item.id,item.color]),look]);
    const revision=++request;
    if(key===lastKey)return false;
    if(!pool.has(id))pool.set(id,fitHead(id,profile).catch(error=>{pool.delete(id);throw error;}));
    const head=await pool.get(id);
    if(revision!==request)return false;
    if(activeHead!==head.scene){activeHead?.removeFromParent();activeHead=head.scene;scene.add(head.scene);}
    const hair=head.scene.getObjectByName('Hair');
    if(hair)hair.material.color.set(look.hair==='wave'?'#cba18c':'#ffffff');
    const wardrobe=makeWardrobeGeometry(items,look,profile.skin);
    const {body:skin,garments,detail,materials}=wardrobe;
    const refinements=tailor(items,materials);
    if(body)disposeGroup(body);
    body=new THREE.Group();
    for(const part of [...skin,...garments.flat(),...refinements.flat()])body.add(toMesh(part,profile));
    for(const [index,part] of detail.entries())body.add(index<wardrobe.head?headAccessory(part,index,wardrobe,head,profile):toMesh(part,profile,true));
    scene.add(body);lastKey=key;return true;
  }
  return {setLook,render};
}

export function createProductStudio(canvas){
  const {renderer,scene,camera,shadow}=makeStudio(canvas);
  shadow.visible=false;
  renderer.setClearColor('#f0eeea');
  let partGroup;
  function draw(items,slot,look,w=320,h=400,angle=.36){
    if(partGroup)disposeGroup(partGroup);
    const {garments,detail,materials}=makeWardrobeGeometry(items,look,defaultProfile.skin);
    const parts=slot===3?detail:[...garments[slot],...tailor(items,materials)[slot]];
    partGroup=new THREE.Group();
    for(const part of parts)partGroup.add(toMesh(part,defaultProfile,slot===3));
    scene.add(partGroup);
    const box=new THREE.Box3().setFromObject(partGroup),target=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3());
    const viewHeight=Math.max(size.y,size.x*(h/w)) * 1.28;
    const distance=viewHeight/(2*Math.tan(Math.PI*camera.fov/360));
    camera.position.set(target.x+distance*Math.sin(angle),target.y+distance*.2,target.z+distance*Math.cos(angle));
    camera.aspect=w/h;camera.updateProjectionMatrix();camera.lookAt(target);
    renderer.setSize(w,h,false);renderer.render(scene,camera);
    return canvas.toDataURL('image/webp',.88);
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
