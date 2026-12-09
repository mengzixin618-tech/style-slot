import * as THREE from 'three';

export function studioEnvironment(renderer) {
  const width = 512, height = 256;
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#151515';
  ctx.fillRect(0, 0, width, height);
  // White strip boxes with black flags. Their reflections remain distinct at grazing angles.
  for (const [x,y,w,h,angle] of [[62,115,36,165,-.25],[145,96,20,126,.22],[250,111,39,138,.42],
    [369,128,31,153,-.39],[464,108,17,140,.23],[174,39,224,28,.05],[340,194,99,28,-.1]]) {
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);
    const falloff=ctx.createLinearGradient(-w/2,0,w/2,0);
    for(const [p,alpha] of [[0,0],[.14,.6],[.30,1],[.70,1],[.86,.6],[1,0]]) {
      falloff.addColorStop(p,`rgba(255,255,255,${alpha})`);
    }
    ctx.fillStyle=falloff;ctx.fillRect(-w/2,-h/2,w,h);ctx.restore();
  }
  const pixels=ctx.getImageData(0,0,width,height).data;
  const hdr=new Uint16Array(pixels.length), half=THREE.DataUtils.toHalfFloat;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const level=.022+6.2*(pixels[(y*width+x)*4]/255)**2.5;
    const i=((height-1-y)*width+x)*4;
    hdr[i]=half(level);hdr[i+1]=half(level*.98);hdr[i+2]=half(level*.94);hdr[i+3]=half(1);
  }
  const input=new THREE.DataTexture(hdr,width,height,THREE.RGBAFormat,THREE.HalfFloatType);
  input.mapping=THREE.EquirectangularReflectionMapping;
  input.colorSpace=THREE.LinearSRGBColorSpace;
  input.minFilter=input.magFilter=THREE.LinearFilter;
  input.needsUpdate=true;
  const generator=new THREE.PMREMGenerator(renderer);
  const result=generator.fromEquirectangular(input);
  input.dispose();generator.dispose();
  return result;
}

export function stageSpotlight(scene) {
  const light=new THREE.SpotLight(0xffeed8,2.0,5,.44,.92,2);
  light.position.set(-.04,2.10,.51);
  light.target.position.set(.02,-.55,0);
  scene.add(light,light.target);

  // A feathered air-light cone behind the bag preserves the transparent stage.
  const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    uniforms:{power:{value:0}},
    vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;uniform float power;
      void main(){
        float down=1.-p.y;
        float across=(p.x-.50-.024*down)/(.055+.39*down);
        float core=exp(-3.0*across*across), edge=exp(-1.22*across*across);
        float fade=smoothstep(0.,.13,down)*(1.-smoothstep(.24,1.,down));
        gl_FragColor=vec4(.87,.79,.65,power*fade*(core*.62+edge*.38));
      }`});
  const cone=new THREE.Mesh(new THREE.PlaneGeometry(2.65,2.42),material);
  cone.position.set(0,.38,-.36);
  cone.renderOrder=-1;
  scene.add(cone);
  return {
    illuminate(charge,focus){
      light.intensity=1.75+charge*3.05+focus*1.4;
      material.uniforms.power.value= .32+charge*.24+focus*.16;
    },
    dispose(){light.dispose();cone.geometry.dispose();material.dispose();},
  };
}

export function createPackEffects(scene) {
  const foilCount=76,sparkCount=20,dustCount=92;
  const quad=new THREE.PlaneGeometry(1,1);
  const scrap=new THREE.BufferGeometry();
  // A curled sliver spreads a softbox reflection across its face as it tumbles.
  const strip=[],indices=[];
  for(let i=0;i<=8;i++){
    const t=i/8,arc=Math.PI*t;
    for(const edge of [-.5,.5]){
      strip.push(t-.5+edge*(.08-.19*t),edge*(.55+.08*Math.sin(arc))+.10*Math.sin(arc),
        .17*Math.sin(arc*1.65)+edge*.29*Math.cos(arc));
    }
    const k=i*2;
    if(i)indices.push(k-2,k,k-1,k-1,k,k+1);
  }
  scrap.setAttribute('position',new THREE.Float32BufferAttribute(strip,3));
  scrap.setIndex(indices);scrap.computeVertexNormals();
  const foilMaterial=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,metalness:.85,roughness:.24,
    envMapIntensity:2.45,emissive:0x75685a,emissiveIntensity:.16});
  const foil=new THREE.InstancedMesh(scrap,foilMaterial,foilCount);
  const colors=[0xf9f7f2,0xe2c397,0xc3c9d2,0xf4d7a9,0xbfc3c8].map(hex=>new THREE.Color(hex));
  for(let i=0;i<foilCount;i++)foil.setColorAt(i,colors[i%colors.length]);
  const sparkMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
    blending:THREE.AdditiveBlending,uniforms:{fade:{value:1}},
    vertexShader:`varying vec2 p; void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p; uniform float fade; void main(){
      float width=mix(.08,.43,pow(p.y,1.7));
      float streak=exp(-pow((p.x-.5)/width,2.)*3.)*pow(p.y,2.4)*(1.-smoothstep(.92,1.,p.y));
      gl_FragColor=vec4(mix(vec3(1.,.66,.32),vec3(1.,.97,.86),p.y),streak*fade);
    }`});
  const sparks=new THREE.InstancedMesh(quad,sparkMaterial,sparkCount);
  for(const mesh of [foil,sparks]){
    mesh.visible=false;mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(mesh);
  }

  const light=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    uniforms:{power:{value:0},clock:{value:0},impact:{value:0}},
    vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;uniform float power,clock,impact;
      void main(){
        float y=p.y;
        float spread=.064+.55*y;
        float u=(p.x-.5)/spread;
        float fade=(1.-smoothstep(.37,1.,y))*smoothstep(0.,.024,y);
        float cool=exp(-9.*pow(abs(u+.32),2.));
        float gold=exp(-15.*pow(abs(u-.52),2.));
        float side=exp(-26.*pow(abs(u+.85),2.))+.70*exp(-34.*pow(abs(u-.98),2.));
        float bands=.68+.32*pow(.5+.5*cos(u*22.+.16*sin(clock*1.6+u*5.)),3.);
        float core=exp(-u*u*3.4-y*6.);
        vec3 shafts=cool*vec3(.72,.80,.89)+gold*vec3(.93,.76,.56)+side*vec3(.47,.47,.48);
        vec3 radiance=shafts*bands*(.24+impact*.86)+core*vec3(2.05,1.95,1.78);
        gl_FragColor=vec4(radiance,clamp(power*fade,0.,.96));
      }`});
  const beam=new THREE.Mesh(new THREE.PlaneGeometry(2.1,1),light);
  beam.visible=false;beam.frustumCulled=false;scene.add(beam);
  const dustVertices=new Float32Array(dustCount*3),dustMotion=new Float32Array(dustCount*3);
  const dustGeometry=new THREE.BufferGeometry();
  const dustPositions=new THREE.BufferAttribute(dustVertices,3).setUsage(THREE.DynamicDrawUsage);
  dustGeometry.setAttribute('position',dustPositions);
  const dustMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    uniforms:{fade:{value:0}},
    vertexShader:`varying float shimmer;void main(){
      shimmer=.58+.42*sin(position.x*53.+position.y*17.+position.z*29.);
      gl_PointSize=1.+shimmer*2.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader:`uniform float fade;varying float shimmer;void main(){
      vec2 d=gl_PointCoord-.5;float a=1.-smoothstep(.03,.25,dot(d,d));
      gl_FragColor=vec4(vec3(2.5,1.82,1.17),a*fade*shimmer);
    }`});
  const dust=new THREE.Points(dustGeometry,dustMaterial);
  dust.visible=false;dust.frustumCulled=false;scene.add(dust);
  const origin=new THREE.Vector3(), object=new THREE.Object3D();
  const particles=new Float32Array((foilCount+sparkCount)*8);
  let active=false,density=1,visibleDust=dustCount;

  function setDensity(value){
    if(density===value)return;
    density=value;
    foil.count=Math.ceil(foilCount*value);
    sparks.count=Math.ceil(sparkCount*value);
    visibleDust=Math.ceil(dustCount*value);
    dustGeometry.setDrawRange(0,visibleDust);
  }

  function launch(mouth){
    origin.copy(mouth);active=true;
    for(let i=0;i<foilCount+sparkCount;i++){
      const spark=i>=foilCount, angle=i*2.39996, spread=.54+Math.random()*(spark?2.35:2.63);
      particles.set([Math.cos(angle)*spread,.74+Math.random()*(spark?1.47:2.03),
        Math.sin(angle)*spread*.30,.024+Math.random()*.049,
        (Math.random()-.5)*20,(Math.random()-.5)*14,Math.random()*6.28,(Math.random()-.5)*.42],i*8);
    }
    for(let i=0;i<dustMotion.length;i+=3){
      dustMotion[i]=(Math.random()-.5)*1.35;
      dustMotion[i+1]=.42+Math.random()*1.65;
      dustMotion[i+2]=(Math.random()-.5)*.53;
    }
  }

  function draw(mouth,camera,time,seam,elapsed,charge){
    const age=active&&elapsed!==undefined?elapsed:Infinity;
    const impact=age<1.51?(1-.22*THREE.MathUtils.smoothstep(age,.36,.82))*(1-THREE.MathUtils.smoothstep(age,.88,1.51)):0;
    const leak=age<.08?0:seam*.67;
    const height=.12+leak*.38+impact*1.55;
    beam.visible=leak>0||impact>.02;
    if(beam.visible){
      beam.position.copy(mouth);beam.position.y+=height*.493;beam.position.z+=.022;
      beam.quaternion.copy(camera.quaternion);beam.scale.set(.41+impact*1.04,height,1);
      light.uniforms.power.value=Math.min(1.12,leak*.78+impact*1.02);
      light.uniforms.clock.value=time/1000;light.uniforms.impact.value=impact;
    }
    foil.visible=age<1.46;sparks.visible=age<.69;dust.visible=age<1.28||charge>.56&&seam>.006;
    if(dust.visible&&!foil.visible){
      for(let i=0;i<visibleDust;i++){
        const angle=i*2.39996+time*.00023, phase=(i*.41421356237+time*.00029)%1;
        const radius=(.18+(i*.75487766624)%1)*(.11+phase*.45);
        dustVertices[i*3]=mouth.x+Math.cos(angle)*radius;
        dustVertices[i*3+1]=mouth.y+.032+phase*(.24+charge*.65);
        dustVertices[i*3+2]=mouth.z+Math.sin(angle)*radius*.47;
      }
      dustPositions.needsUpdate=true;
      dustMaterial.uniforms.fade.value=seam*.95;
    }
    if(!foil.visible)return;
    const drift=(1-Math.exp(-1.63*age))/1.63, drag=Math.exp(-1.63*age);
    const fade=1-THREE.MathUtils.smoothstep(age,1.02,1.46);
    if(dust.visible){
      const plume=(1-Math.exp(-1.2*age))/1.2;
      for(let i=0;i<visibleDust*3;i+=3){
        dustVertices[i]=origin.x+dustMotion[i]*plume+Math.sin(i+age*4)*.019;
        dustVertices[i+1]=origin.y+dustMotion[i+1]*plume-.44*age*age;
        dustVertices[i+2]=origin.z+dustMotion[i+2]*plume+.04;
      }
      dustPositions.needsUpdate=true;
      dustMaterial.uniforms.fade.value=.64*(1-THREE.MathUtils.smoothstep(age,.57,1.28));
    }
    for(let index=0,limit=foil.count+(sparks.visible?sparks.count:0);index<limit;index++){
      const i=index<foil.count?index:index-foil.count+foilCount;
      const n=i*8;
      const vx=particles[n],vy=particles[n+1],vz=particles[n+2],size=particles[n+3];
      const spin=particles[n+4],roll=particles[n+5],turn=particles[n+6],offset=particles[n+7];
      object.position.set(origin.x+offset*.27+vx*drift,origin.y+vy*drift-.89*age*age,
        origin.z+vz*drift+age*.4);
      if(i<foilCount){
        object.rotation.set(turn+age*spin,turn*.72+age*roll,turn*.51+age*(spin-roll));
        object.scale.set(size*1.30*fade,size*(.97+size*5)*fade,size*fade);object.updateMatrix();
        foil.setMatrixAt(i,object.matrix);
      }else{
        object.rotation.set(0,0,Math.atan2(vy*drag-1.78*age,vx*drag)-Math.PI/2);
        object.scale.set(.013+size*.13,(.11+Math.hypot(vx,vy)*.075)*(1-age),1);object.updateMatrix();
        sparks.setMatrixAt(i-foilCount,object.matrix);
      }
    }
    foil.instanceMatrix.needsUpdate=true;
    if(sparks.visible){sparkMaterial.uniforms.fade.value=1-THREE.MathUtils.smoothstep(age,.34,.69);sparks.instanceMatrix.needsUpdate=true;}
  }

  return {draw,launch,setDensity,reset(){active=false;},prewarm(render){
    const meshes=[beam,foil,sparks,dust];
    const visibility=meshes.map(mesh=>mesh.visible);
    meshes.forEach(mesh=>mesh.visible=true);
    try{render();}finally{meshes.forEach((mesh,index)=>mesh.visible=visibility[index]);}
  },dispose(){
    foil.dispose();sparks.dispose();quad.dispose();scrap.dispose();foilMaterial.dispose();sparkMaterial.dispose();
    beam.geometry.dispose();light.dispose();dustGeometry.dispose();dustMaterial.dispose();
  }};
}
