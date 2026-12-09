/* The only camera views are complete studio photographs. The dressing board has one front view. */
function createWearableView(index,fileSource,looks) {
  const [width,height]=index.size;
  const slot=key=>index.slots[key];
  const order=['dress','top','bottom','socks','shoes','hat','bag'];
  const keyOf=(role,items)=>[role,...items.slice().sort()].join('/');
  const sets=new Map(looks.map(look=>[keyOf(look.model,look.items),look]));
  const allFrames=[0,1,2,3,4,5,6,7];
  const images=new Map(),decoded=new Set(),missing=new Set(),revisions=new WeakMap();
  function image(path){
    if(!images.has(path)){
      const src=fileSource(path);
      if(!src)return Promise.reject(new Error('Missing photograph: '+path));
      const im=new Image();im.decoding='async';im.src=src;
      images.set(path,im.decode().then(()=>im).catch(error=>{images.delete(path);throw error;}));
      if(images.size>110)images.delete(images.keys().next().value);
    }
    return images.get(path);
  }
  async function loadFrame(file){
    try{
      const still=await image(file);
      decoded.add(file);
      return still;
    }catch(error){
      missing.add(file);
      throw error;
    }
  }
  function equip(items,key){
    const place=slot(key);
    if(!place)return items;
    const replaced=new Set([place]);
    if(place==='dress'){replaced.add('top');replaced.add('bottom');}
    if(place==='top'||place==='bottom')replaced.add('dress');
    return [...items.filter(item=>slot(item)&&!replaced.has(slot(item))),key]
      .sort((a,b)=>order.indexOf(slot(a))-order.indexOf(slot(b)));
  }
  const match=look=>sets.get(keyOf(look.model,look.items));
  const original=look=>match(look)?.id;
  function frameFiles(look){
    if(look.dressing)return [];
    const known=match(look);
    // Optional paths are relative to the wardrobe assets, ordered 0° through 315°.
    const files=look.frames??known?.frames??(known?allFrames.map(i=>known.id+'-'+i+'.webp'):[]);
    if(!Array.isArray(files))return [];
    const frontOnly=look.isFrontOnly||known?.isFrontOnly;
    return (frontOnly?files.slice(0,1):files).map(file=>typeof file==='string'?file.trim():'');
  }
  function turntable(look){
    const files=frameFiles(look);
    if(files.length!==allFrames.length||!allFrames.every(i=>files[i]&&!missing.has(files[i])))return 'front-only';
    return files.every(file=>decoded.has(file))?'ready':'loading';
  }
  function surface(){
    const c=document.createElement('canvas');c.width=width;c.height=height;return c;
  }
  function frontKeys(role,items){
    const worn=Object.fromEntries(items.map(k=>[slot(k),k]));
    const clothing=k=>role+'-'+k;
    return [!worn.dress&&clothing(worn.bottom||'plainBottom'),worn.bag,'head-'+role,
      clothing(worn.dress||worn.top||'plainTop'),worn.socks,worn.shoes||'plainShoes',worn.hat].filter(Boolean);
  }
  async function drawFront(g,role,items){
    const keys=frontKeys(role,items);
    const photos=await Promise.all(keys.map(k=>image('front-views/'+k+'.webp')));
    const wash=g.createLinearGradient(0,0,0,height);
    wash.addColorStop(0,'#dedad5');wash.addColorStop(.82,'#e9e6e1');wash.addColorStop(1,'#dbd6cf');
    g.fillStyle=wash;g.fillRect(0,0,width,height);
    g.save();g.translate(width*.5,height*.962);g.scale(width*.14,height*.011);
    const shade=g.createRadialGradient(0,0,0,0,0,1);
    shade.addColorStop(0,'#524a4066');shade.addColorStop(1,'#524a4000');
    g.fillStyle=shade;g.fillRect(-1,-1,2,2);g.restore();
    const upper=items.find(k=>slot(k)==='top'||slot(k)==='dress')||'plainTop';
    photos.forEach((photo,i)=>{
      const key=keys[i];
      let [x,y]=index.positions[key];
      const grip=index.bagGrips[key];
      if(grip){
        const hand=index.hands[upper][grip[2]];
        x+=hand[0]-grip[0];y+=hand[1]-grip[1];
      }
      g.drawImage(photo,x,y);
    });
  }
  async function snapshot(look,angle=0){
    const files=frameFiles(look);
    let frame=Number.isFinite(angle)?((Math.round(angle)%8)+8)%8:0;
    if(frame&&turntable(look)==='loading')await preload(look);
    if(turntable(look)!=='ready')frame=0;
    const c=surface(),g=c.getContext('2d');
    let path='';
    let still;
    if(files[frame]&&!missing.has(files[frame])){
      try{still=await loadFrame(files[frame]);path=files[frame];}
      catch(error){
        if(frame)return snapshot(look,0);
        // A defective front photograph can still use the 2D dressing board.
      }
    }
    if(still){
      // A single draw of the complete frame; no blending or geometry at angle boundaries.
      c.width=still.naturalWidth;c.height=still.naturalHeight;
      g.drawImage(still,0,0);
    }else{
      frame=0;await drawFront(g,look.model,look.items);
    }
    Object.assign(c.dataset,{characterId:look.model,items:JSON.stringify(look.items),frame:frame*45,yaw:frame*45,
      frames:turntable(look)==='ready'?8:1,source:still?'studio-photo':'front-photo',photoFile:path});
    return c;
  }
  function present(canvas,pose){
    revisions.set(canvas,(revisions.get(canvas)||0)+1);
    if(canvas.width!==pose.width)canvas.width=pose.width;
    if(canvas.height!==pose.height)canvas.height=pose.height;
    const g=canvas.getContext('2d');
    g.clearRect(0,0,canvas.width,canvas.height);
    g.drawImage(pose,0,0);
    Object.assign(canvas.dataset,pose.dataset);
  }
  async function paint(canvas,look,angle){
    const token=(revisions.get(canvas)||0)+1;
    revisions.set(canvas,token);
    try{
      const pose=await snapshot(look,angle);
      if(revisions.get(canvas)!==token)return false;
      present(canvas,pose);return true;
    }catch(error){
      if(revisions.get(canvas)!==token)return false;
      canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
      delete canvas.dataset.photoFile;
      throw error;
    }
  }
  async function portrait(img,look,angle=0){
    const token=(revisions.get(img)||0)+1;revisions.set(img,token);
    const pose=await snapshot(look,angle);
    if(revisions.get(img)===token){img.src=pose.toDataURL('image/webp',.94);img.dataset.lookId=look.id;}
  }
  function preload(look){
    if(turntable(look)!=='loading')return Promise.resolve();
    return Promise.all(frameFiles(look).map(loadFrame)).catch(()=>{});
  }
  function target(key){
    const point=index.targets[key]||[.5,.5];
    return [.5+(point[0]-.5)*.7,point[1]];
  }
  return {slot,equip,original,turntable,paint,present,snapshot,portrait,preload,target};
}
