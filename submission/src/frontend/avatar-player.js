/* Every visible layer uses the same camera angle, including across zero.
   Only complete, registered photographs are sampled. The camera never deforms limbs. */
function createAvatarPlayer(index, manifest, legacySource, fileSource) {
  const photos = new Map(), ensembles = new Map();
  const roles = manifest?.roles || {};
  const descriptor = key => manifest?.layers[key];
  const canonical = new Map();
  function specs(key) {
    if (descriptor(key)) return descriptor(key);
    if (!canonical.has(key)) {
      const angles=Array.from({length:8*index.steps},(_,i)=>i*45/index.steps);
      const old={legacy:key,rect:index.layers[key],columns:8,angles,layout:'angle-columns'};
      canonical.set(key,{anchor:old,detail:old});
    }
    return canonical.get(key);
  }
  function photo(spec, role, tint) {
    const raw=spec.src ? fileSource(spec.src,spec.revision) : legacySource(spec.legacy);
    const id=(spec.src || spec.legacy)+(tint?'/skin'+role:'');
    if (photos.has(id))return photos.get(id);
    const promise=(async()=>{
      const img=new Image(); img.decoding='async'; img.src=raw; await img.decode();
      if (!tint || !role)return img;
      const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
      const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
      const p=ctx.getImageData(0,0,c.width,c.height);
      const delta=[[0,0,0],[-58,-69,-68],[-18,-26,-35],[11,3,2]][role];
      for(let i=0;i<p.data.length;i+=4)if(p.data[i+3])for(let j=0;j<3;j++)p.data[i+j]+=delta[j];
      ctx.putImageData(p,0,0);return c;
    })().catch(error=>{photos.delete(id);throw error;});
    photos.set(id,promise);
    if(photos.size>96)photos.delete(photos.keys().next().value);
    return promise;
  }
  async function ensemble(role,keys) {
    const id=[role,...keys].join('/');
    if(ensembles.has(id))return ensembles.get(id);
    const getting=(async()=>{
      const layers=await Promise.all(keys.map(async key=>{
        const s=specs(key), tint=/^(limb-|leg-|underarm-)/.test(key);
        const shots=new Map();
        function add(spec,img,onlyAnchors) {
          const [x,y,w,h]=spec.rect;
          if(spec.files){
            if(img.length!==spec.angles.length)throw Error('Incomplete camera sequence: '+key);
            spec.angles.forEach((deg,i)=>{
              if(onlyAnchors && deg%45 || spec.omitAngles?.includes(deg))return;
              if(img[i].width!==w || img[i].height!==h)throw Error('Invalid frame dimensions: '+key);
              shots.set(deg,{img:img[i],x,y,w,h,sx:0,sy:0});
            });
            return;
          }
          const rows=Math.ceil(spec.angles.length/spec.columns);
          if(img.width!==w*spec.columns || img.height!==h*rows)throw Error('Invalid layer dimensions: '+key);
          spec.angles.forEach((deg,i)=>{
            if((onlyAnchors && deg%45) || spec.omitAngles?.includes(deg))return;
            const column=spec.layout==='angle-columns'?Math.floor(i/rows):i%spec.columns;
            const row=spec.layout==='angle-columns'?i%rows:Math.floor(i/spec.columns);
            shots.set(deg,{img,x,y,w,h,sx:column*w,sy:row*h});
          });
        }
        function load(spec){
          return spec.files?Promise.all(spec.files.map(src=>photo({src,revision:spec.revision},role,tint))):photo(spec,role,tint);
        }
        add(s.anchor,await load(s.anchor),true);
        return {shots};
      }));
      return {layers,frames:new Map()};
    })().catch(e=>{ensembles.delete(id);throw e;});
    ensembles.set(id,getting);
    if(ensembles.size>10)ensembles.delete(ensembles.keys().next().value);
    return getting;
  }
  return {ensemble,roles,descriptor};
}
