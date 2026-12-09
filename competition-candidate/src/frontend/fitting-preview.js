// The masks are indexed by catalogue photo number, in rows of ten.
let fittingMasks;
function loadFittingMasks(url) {
  fittingMasks ??= new Promise(resolve=>{
    const image=new Image();
    image.onload=()=>{
      const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
      resolve(ctx.getImageData(0,0,image.width,image.height));
    };
    image.onerror=()=>resolve(null);image.src=url;
  });
  return fittingMasks;
}

// The catalogue poses are photographed front-on against the same neutral backdrop.
// Waistlines and hand-carried bags are registered to the individual front frames.
window.createFittingPreview = function createFittingPreview(canvas, baseLook, nextLook, frameFile, maskUrl) {
  const waistlines = [
    .45,.47,.43,.45,.384,.43,.49,.44,.43,.46,
    .47,.44,.43,.52,.45,.45,.49,.47,.48,.49,
    .48,.44,.46,.46,.47,.376,.49,.49,.43,.392,
    .45,.50,.435,.425,.44,.432,.435,.425,.434,.435,
  ];
  const bagBoxes = {
    look01:[.29,.55,.14,.22],look02:[.60,.54,.15,.24],look03:[.29,.53,.12,.24],
    look04:[.25,.55,.14,.25],look05:[.24,.53,.18,.30],look06:[.60,.54,.17,.22],
    look07:[.27,.54,.16,.25],look08:[.58,.53,.19,.24],look09:[.27,.51,.16,.20],
    look10:[.24,.55,.17,.24],look11:[.29,.23,.13,.28],look12:[.59,.56,.17,.26],
    look13:[.62,.52,.15,.19],look14:[.22,.56,.15,.25],look15:[.59,.54,.17,.23],
    look16:[.25,.54,.18,.23],look17:[.28,.56,.13,.23],look18:[.24,.55,.20,.26],
    look19:[.28,.55,.15,.22],look20:[.60,.53,.17,.21],look21:[.60,.51,.15,.22],look22:[.20,.59,.20,.28],
    look23:[.61,.54,.15,.21],look24:[.59,.57,.16,.22],look25:[.25,.53,.16,.24],
    look26:[.58,.57,.14,.22],look27:[.59,.56,.15,.21],look28:[.27,.52,.14,.26],
    look29:[.60,.49,.16,.20],look30:[.61,.53,.16,.21],look31:[.26,.55,.17,.21],
    look32:[.27,.54,.15,.23],look33:[.27,.57,.15,.22],look34:[.25,.54,.18,.23],
    look35:[.24,.54,.19,.26],look36:[.24,.56,.18,.24],look37:[.25,.55,.16,.25],look38:[.60,.55,.17,.23],
    look39:[.26,.51,.16,.29],
  };
  const hats = new Set(['acc0','acc1','acc8','acc13']);
  const bagReference = {acc3:'look05',acc4:'look09',acc9:'look02',acc15:'look07'};
  const longBottoms = new Set(['bottom2','bottom6','bottom14']);
  const ankleLines={look01:[.805,.907],look05:[.783,.892],look09:[.852,.905],look26:[.824,.909],look30:[.796,.908]};
  const necklines={look26:.194,look30:.187};
  const fittedSleeves=new Set(['top1','top4','top6','top9','top10','top15','dress2','dress4','dress13']);
  // The tied hem is part of the shirt even where it overlaps a pale waistband.
  const shirtKnots={look03:[.502,.386],look16:[.495,.375],look22:[.501,.397],look26:[.504,.374]};
  // Left and right wrist centers, normalized against each original front frame.
  // Keep pose landmarks separate from garment hems: the two do not move together.
  const wrists=[
    [.34,.515,.64,.511],[.316,.514,.670,.515],[.336,.538,.636,.538],[.32,.538,.67,.538],
    [.333,.513,.659,.514],[.324,.514,.665,.514],[.343,.511,.644,.511],[.328,.497,.655,.499],
    [.347,.514,.675,.510],[.32,.523,.671,.525],[.328,.511,.657,.511],[.318,.512,.659,.515],
    [.343,.519,.663,.524],[.319,.531,.683,.527],[.347,.525,.638,.521],[.345,.522,.671,.519],
    [.337,.528,.648,.528],[.343,.52,.667,.523],[.338,.531,.620,.531],[.345,.515,.649,.515],
    [.339,.53,.645,.53],[.304,.54,.669,.542],[.339,.525,.645,.524],[.331,.53,.648,.53],
    [.355,.526,.636,.526],[.321,.539,.675,.543],[.346,.521,.619,.527],[.323,.532,.663,.534],
    [.34,.528,.622,.528],[.338,.526,.686,.524],[.344,.530,.644,.53],[.325,.532,.666,.531],
    [.346,.53,.652,.531],[.33,.532,.657,.532],[.334,.531,.662,.534],[.338,.53,.671,.525],
    [.332,.528,.646,.529],[.33,.533,.668,.534],[.337,.526,.659,.522],[.336,.531,.671,.53],
  ];
  const bagContours={
    look01:[[.352,.545],[.372,.545],[.392,.63],[.397,.723],[.373,.753],[.322,.748],[.312,.701],[.335,.620]],
    look05:[[.371,.535],[.397,.535],[.415,.624],[.417,.796],[.392,.819],[.306,.811],[.29,.785],[.314,.638]],
    look09:[[.352,.538],[.375,.537],[.395,.561],[.411,.611],[.407,.657],[.377,.681],[.321,.677],[.295,.658],[.296,.615],[.322,.563]],
  };
  const fitted = new Map();
  const compositor=canvas.getContext('2d');
  const layer=document.createElement('canvas'), matte=document.createElement('canvas');
  const garmentSource=document.createElement('canvas');
  const registeredTorso=document.createElement('canvas');
  let garmentSourceReady=false,torsoReady=false,lowerSourcePixels;
  const wrist=look=>wrists[Number(look.id.slice(4))-1];
  const [leftX,leftY,rightX,rightY]=wrist(baseLook);
  const [donorLeftX,donorLeftY,donorRightX,donorRightY]=wrist(nextLook);
  const baseHasDress=baseLook.items.some(key=>key.startsWith('dress'));
  const nextHasDress=nextLook.items.some(key=>key.startsWith('dress'));
  const isLeg=label=>label===12||label===13;
  const isLower=label=>label===5||label===6||label===7||label===8;
  const lerp=(a,b,t)=>a+(b-a)*t;
  const ramp=(a,b,x)=>{
    const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
    return t*t*(3-2*t);
  };
  let mayaHem;
  const waist=look=>waistlines[Number(look.id.slice(4))-1]||.46;
  const part=(key,slot)=>slot==='acc'?(hats.has(key)?'hat':'bag'):slot;
  const changed=area=>fitted.has(area)&&!baseLook.items.includes(fitted.get(area));
  const handX=()=>bagBoxes[baseLook.id]?.[0]>.50 ? .655 : .345;
  let active=true,oldBag,masks,baseWaist,nextWaist;
  const maskReady=loadFittingMasks(maskUrl).then(atlas=>{
    masks=atlas;
    baseWaist=visibleWaist(baseLook,baseHasDress);
    nextWaist=visibleWaist(nextLook,nextHasDress);
    torsoReady=garmentSourceReady=false;lowerSourcePixels=undefined;oldBag=undefined;bagLayers.clear();paint();
  });

  function load(look) {
    const image=new Image();
    const ready=new Promise(resolve=>{
      image.onload=()=>resolve(image);
      image.onerror=()=>resolve(null);
      image.src=frameFile(look,0);
    });
    return {image,ready};
  }
  const base=load(baseLook),next=load(nextLook);
  const references=new Map(nextLook.items.filter(key=>bagReference[key]).map(key=>[key,load({id:bagReference[key]})]));
  [base.ready,next.ready,...Array.from(references.values(),ref=>ref.ready)].forEach(promise=>promise.then(paint));

  function segment(look){
    if(!masks)return null;
    const i=Number(look.id.slice(4))-1,w=271,h=362;
    const x0=i%10*w,y0=Math.floor(i/10)*h;
    const knot=shirtKnots[look.id];
    return (x,y)=>{
      const col=Math.max(0,Math.min(w-1,Math.floor(x*w)));
      const row=Math.max(0,Math.min(h-1,Math.floor(y*h)));
      const label=Math.round(masks.data[((y0+row)*masks.width+x0+col)*4]/13);
      if(label===5&&knot&&((x-knot[0])/.028)**2+((y-knot[1])/.012)**2<1)return 4;
      return label;
    };
  }

  function visibleWaist(look,hasDress){
    const guide=waist(look),owner=segment(look);
    if(!owner||hasDress)return guide;
    // Find the first stable row of waistband. A hem can dip well below it off-center.
    let rows=0;
    for(let y=guide-.075;y<=guide+.055;y+=1/362){
      let cloth=0;
      for(let x=.40;x<=.60;x+=.02)if(isLower(owner(x,y)))cloth++;
      rows=cloth>=5 ? rows+1 : 0;
      if(rows===3)return y-.008;
    }
    return guide;
  }

  function necklineAt(look,owner){
    if(owner){
      for(let y=.150;y<=.224;y+=1/362){
        const labels=[owner(.476,y),owner(.500,y),owner(.524,y)];
        if(labels.filter(label=>label===4||label===7).length>=2)return y;
      }
    }
    return necklines[look.id]??.170;
  }

  function target(key,slot){
    switch(part(key,slot)){
      case 'top': return [.50,.31];
      case 'bottom': return [.50,.64];
      case 'dress': return [.50,.46];
      case 'shoes': return [.50,.935];
      case 'socks': return [.50,.87];
      case 'hat': return [.50,.072];
      case 'bag': return [handX(),.558];
      default: return [.50,.50];
    }
  }

  function polygon(g,points,w,h){
    g.beginPath();
    points.forEach(([x,y],index)=>{
      if(index)g.lineTo(x*w,y*h);else g.moveTo(x*w,y*h);
    });
    g.closePath();g.fill();
  }

  function bagContour(look){
    const box=bagBoxes[look.id];
    if(!box)return null;
    const [x,y,w,h]=box;
    return bagContours[look.id]||[[x+w*.33,y],[x+w*.65,y],[x+w,y+h*.59],
      [x+w*.86,y+h],[x+w*.09,y+h],[x,y+h*.64]];
  }

  function clothingPhoto(){
    const contour=bagContour(nextLook);
    if(!contour)return next.image;
    if(garmentSourceReady)return garmentSource;
    const w=garmentSource.width=next.image.naturalWidth,h=garmentSource.height=next.image.naturalHeight;
    const g=garmentSource.getContext('2d');
    const mask=document.createElement('canvas');mask.width=w;mask.height=h;
    const cut=mask.getContext('2d'),owner=segment(nextLook);
    if(owner){
      const pixels=cut.createImageData(w,h);
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        pixels.data[(y*w+x)*4+3]=owner(x/w,y/h)===16?255:0;
      }
      cut.putImageData(pixels,0,0);
    }else{
      cut.filter='blur(2px)';polygon(cut,contour,w,h);
    }
    cut.filter='none';cut.globalCompositeOperation='source-in';
    // Fill the garment patch behind the photographed bag from the opposite side of the pose.
    // The base photo's own bag is composited back on top until its card is revealed.
    cut.translate(w,0);cut.scale(-1,1);cut.drawImage(next.image,0,0,w,h);
    g.drawImage(next.image,0,0,w,h);g.drawImage(mask,0,0);
    garmentSourceReady=true;
    return garmentSource;
  }

  function alignTorso(photo,w,h){
    if(torsoReady)return registeredTorso;
    registeredTorso.width=w;registeredTorso.height=h;
    const ctx=registeredTorso.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(photo,0,0,w,h);
    const crop=Math.round(h*.61);
    const source=ctx.getImageData(0,0,w,crop);
    const output=ctx.createImageData(w,crop);
    const baseMask=segment(baseLook),donorMask=segment(nextLook);
    const cloth=label=>label===4||label===7||label===17;
    const arm=label=>label===14||label===15;
    const lower=label=>label===5||label===6||label===8;
    const original=baseMask&&compositor.getImageData(0,0,w,crop);
    const neck=necklineAt(baseLook,baseMask),donorNeck=necklineAt(nextLook,donorMask);
    const lowerEquipped=changed('bottom')||changed('dress');
    // Garments have different hems, but the wrists and shoulders describe the pose.
    const torsoEnd=(leftY+rightY)/2,donorTorsoEnd=(donorLeftY+donorRightY)/2;
    const longSleeves=nextLook.items.some(key=>fittedSleeves.has(key));
    for(let j=0;j<crop;j++){
      const y=j/h;
      const torsoY=lerp(donorNeck,donorTorsoEnd,(y-neck)/(torsoEnd-neck));
      const armY=(end,donorEnd)=>lerp(donorNeck,donorEnd,(y-neck)/(end-neck));
      const leftArmY=armY(leftY,donorLeftY),rightArmY=armY(rightY,donorRightY);
      const sleeve=ramp(neck,.49,y);
      for(let i=Math.floor(w*.20);i<w*.80;i++){
        const x=i/w;
        // The wardrobe can meet the neckline, but cannot replace the opening face.
        if(y<.162&&x>.395&&x<.605)continue;
        const leftArm=1-ramp(leftX+.019,leftX+.105,x);
        const rightArm=ramp(rightX-.105,rightX-.019,x);
        const sx=i+w*sleeve*((donorLeftX-leftX)*leftArm+(donorRightX-rightX)*rightArm);
        const sy=h*(torsoY+(leftArmY-torsoY)*leftArm+(rightArmY-torsoY)*rightArm);
        const ix=Math.max(0,Math.min(w-2,Math.floor(sx))), iy=Math.max(0,Math.min(crop-2,Math.floor(sy)));
        const fx=Math.max(0,Math.min(1,sx-ix)), fy=Math.max(0,Math.min(1,sy-iy));
        const a=(iy*w+ix)*4,b=(j*w+i)*4;
        if(baseMask){
          const previous=baseMask(x,y),incoming=donorMask(sx/w,sy/h);
          if(previous===1||previous===2||previous===11||previous===16)continue;
          const outsideBaseArm=previous===0&&arm(baseMask(x+(x<.5?.008:-.008),y));
          const coveredArm=longSleeves&&(arm(previous)||outsideBaseArm)&&y>.28&&y<(x<.5?leftY:rightY)-.007;
          if(incoming===0&&(cloth(previous)||coveredArm)&&original){
            const edge=(j*w+Math.round(w*(x<.5 ? .19 : .81)))*4;
            output.data.set(original.data.subarray(edge,edge+4),b);
            continue;
          }
          if(arm(incoming)&&!cloth(previous))continue;
          if(!cloth(incoming)&&!arm(incoming)){
            if(!lower(incoming)||!cloth(previous)||!original)continue;
            if(lowerEquipped)continue;
            // Exposed waist pixels come from the original lower garment, never the donor skirt.
            let below=j;
            while(below<crop-1&&below<j+h*.105&&!lower(baseMask(x,below/h)))below++;
            if(!lower(baseMask(x,below/h)))continue;
            output.data.set(original.data.subarray((below*w+i)*4,(below*w+i)*4+4),b);
            continue;
          }
        }
        for(let c=0;c<3;c++)output.data[b+c]=lerp(lerp(source.data[a+c],source.data[a+c+4],fx),
          lerp(source.data[a+c+w*4],source.data[a+c+(w+1)*4],fx),fy);
        output.data[b+3]=255;
      }
    }
    ctx.clearRect(0,0,w,h);ctx.putImageData(output,0,0);
    torsoReady=true;return registeredTorso;
  }

  function garment(g,area,w,h){
    const originalBelt=baseWaist??waist(baseLook),from=nextWaist??waist(nextLook);
    const neck=necklineAt(baseLook,segment(baseLook));
    const donorNeck=necklineAt(nextLook,segment(nextLook));
    const torsoEnd=(leftY+rightY)/2,donorTorsoEnd=(donorLeftY+donorRightY)/2;
    const mappedBelt=lerp(neck,torsoEnd,(from-donorNeck)/(donorTorsoEnd-donorNeck));
    const sharedTop=baseLook.items.some(key=>key.startsWith('top')&&nextLook.items.includes(key));
    // A long top can hide the waistband. Place the new garment at the anatomical
    // waist and let the existing top occlude it instead of pushing the skirt down.
    const belt=!masks||sharedTop ? originalBelt : changed('top')||changed('dress') ? mappedBelt : Math.min(originalBelt,mappedBelt);
    const neckline=neck-.022;
    const baseLong=baseLook.items.some(key=>longBottoms.has(key));
    const nextLong=nextLook.items.some(key=>longBottoms.has(key));
    const [baseSock,baseShoe]=ankleLines[baseLook.id]||[baseLong?.852:.805,.903];
    const [nextSock,nextShoe]=ankleLines[nextLook.id]||[nextLong?.852:.805,.903];
    const upper=[[.392,neckline],[.608,neckline],[.727,neckline+.055],[.77,.37],[rightX+.056,rightY+.002],
      [rightX-.037,rightY+.002],[.613,masks ? .575 : belt+.022],[.387,masks ? .575 : belt+.022],[leftX+.037,leftY+.002],
      [leftX-.056,leftY+.002],[.23,.37],[.273,neckline+.055]];
    const lowerEdge=nextLong?Math.max(baseSock,nextSock):baseSock;
    const replaceDressBottom=baseHasDress&&fitted.has('bottom');
    const fittedSeparates=replaceDressBottom&&fitted.has('top');
    const replaceTop=changed('top')||changed('dress');
    // Lap the waistband behind the new top to cover the original dress at the join.
    const waistOverlap=fittedSeparates ? .067 : .040;
    const lowerStart=Math.min(belt-waistOverlap,originalBelt-.022);
    const throughHipLeft=Math.min(.438,Math.max(leftX,donorLeftX)+.021);
    const throughHipRight=Math.max(.562,Math.min(rightX,donorRightX)-.021);
    const lower=masks?[[.275,lowerStart],[.725,lowerStart],[.756,.66],[.71,lowerEdge],[.29,lowerEdge],[.244,.66]]
      : [[.359,belt-.016],[.641,belt-.016],[throughHipRight,.51],
        [.681,.625],[.666,lowerEdge],[.334,lowerEdge],[.319,.625],[throughHipLeft,.51]];
    const settledBottom=fitted.get('bottom');
    const pants=settledBottom?longBottoms.has(settledBottom):baseLook.items.some(key=>longBottoms.has(key));
    const polygons={
      top:upper,bottom:lower,
      hat:[[.28,.012],[.72,.012],[.72,.125],[.575,.122],[.554,.097],[.446,.097],[.425,.122],[.28,.125]],
      shoes:[[.338,baseShoe],[.662,baseShoe],[.685,.982],[.315,.982]],
      socks:[[.352,pants?lowerEdge-.005:Math.min(baseSock,nextSock)],[.648,pants?lowerEdge-.005:Math.min(baseSock,nextSock)],
        [.655,baseShoe],[.345,baseShoe]],
    };
    const m=matte.getContext('2d'),p=layer.getContext('2d');
    m.clearRect(0,0,w,h);m.globalCompositeOperation='source-over';m.filter='blur(2px)';
    polygon(m,polygons[area],w,h);
    m.filter='none';m.globalCompositeOperation='destination-out';
    // Keep facial features from the opening pose even when the new hat has a wide brim.
    if(area==='hat'){
      m.filter='blur(2px)';
      polygon(m,[[.423,.157],[.429,.117],[.461,.103],[.539,.103],[.571,.117],[.577,.157],[.56,.178],[.44,.178]],w,h);
      m.filter='none';
    }
    // A sleeve or trouser patch must not copy the handbag in the source photo.
    if(!masks&&(area==='top'||area==='bottom')){
      const contour=bagContour(baseLook);
      if(contour)polygon(m,contour,w,h);
    }
    p.clearRect(0,0,w,h);p.globalCompositeOperation='source-over';p.drawImage(matte,0,0);
    p.globalCompositeOperation='source-in';
    let y0=0,y1=1,to0=0,to1=1;
    if(area==='bottom'){y0=from;y1=nextSock;to0=belt;to1=lowerEdge;}
    if(area==='shoes'){y0=nextShoe;to0=baseShoe;}
    if(area==='socks'){y0=nextSock;y1=nextShoe;to0=pants?lowerEdge:Math.min(baseSock,nextSock);to1=baseShoe;}
    const scale=(to1-to0)/(y1-y0);
    const photo=area==='top' ? alignTorso(clothingPhoto(),w,h) : area==='bottom' ? clothingPhoto() : next.image;
    p.drawImage(photo,0,(to0-y0*scale)*h,w,h*scale);
    if(masks&&(area==='bottom'||area==='hat')){
      const baseMask=segment(baseLook), donorMask=segment(nextLook);
      const start=area==='hat'?0:Math.floor((lowerStart-.005)*h);
      const end=Math.ceil((area==='hat' ? .144 : lowerEdge+.015)*h);
      const pixels=p.getImageData(0,start,w,end-start);
      const original=area==='bottom'?compositor.getImageData(0,start,w,end-start):null;
      if(area==='bottom'&&!lowerSourcePixels){
        const readback=document.createElement('canvas');
        readback.width=w;readback.height=h;
        const context=readback.getContext('2d',{willReadFrequently:true});
        context.drawImage(photo,0,0,w,h);
        lowerSourcePixels=context.getImageData(0,0,w,h).data;
      }
      const hasGreenTrim=baseLook.items.includes('bottom15');
      for(let j=start;j<end;j++)for(let i=0;i<w;i++){
        const offset=((j-start)*w+i)*4+3;
        if(!pixels.data[offset])continue;
        const x=i/w,y=j/h,sourceY=(y-to0)/scale+y0;
        const previous=baseMask(x,y),incoming=donorMask(x,sourceY);
        if(area==='hat'){
          if(previous===11||incoming!==1&&previous!==1||incoming===11)pixels.data[offset]=0;
        }else{
          // The green trim can touch a wrist and get labelled as skin at the boundary.
          let oldTrim=false;
          if(hasGreenTrim&&x>.315&&x<.694&&y>.375&&y<.56){
            const red=original.data[offset-3],green=original.data[offset-2],blue=original.data[offset-1];
            oldTrim=green-red>10&&green-blue>5;
          }
          const protectedArea=!oldTrim&&(previous===14||previous===15||previous===16||previous===9||previous===10);
          // Some catalogue dress masks label the same continuous fabric as a top.
          const oldDress=replaceDressBottom&&(previous===7||previous===4&&y>=belt-waistOverlap&&x>.33&&x<.67);
          const oldHem=replaceTop&&previous===4&&y>belt-.028&&y<belt+.115&&x>.38&&x<.62;
          const oldCloth=oldTrim||oldDress||oldHem||isLower(previous);
          if(protectedArea||previous===4&&!oldCloth||!isLower(incoming)&&!oldCloth){
            pixels.data[offset]=0;continue;
          }
          if(isLower(incoming)||isLeg(incoming))continue;
          if(y<belt+.105&&x>.33&&x<.67){
            let row=Math.max(0,Math.round(Math.max(sourceY,from-.012)*h));
            const limit=Math.min(h-1,row+Math.round(h*(oldDress?.16:.09)));
            while(row<limit&&!isLower(donorMask(x,row/h)))row++;
            if(row<limit){
              const pixel=(row*w+i)*4;
              pixels.data.set(lowerSourcePixels.subarray(pixel,pixel+3),offset-3);
              continue;
            }
          }
          if(incoming===0||incoming===14||incoming===15||incoming===16){
            const background=((j-start)*w+Math.round(w*(x<.5 ? .19 : .81)))*4;
            pixels.data.set(original.data.subarray(background,background+3),offset-3);
          }else pixels.data[offset]=0;
        }
      }
      p.putImageData(pixels,0,start);
    }
    p.globalCompositeOperation='source-over';
    g.save();
    if(masks&&['top','bottom','hat'].includes(area))g.filter='blur(.75px)';
    g.drawImage(layer,0,0);g.restore();
  }

  function extractBag(photo,box,contour,owner){
    const source=document.createElement('canvas');
    source.width=photo.naturalWidth;source.height=photo.naturalHeight;
    const g=source.getContext('2d',{willReadFrequently:true});
    g.drawImage(photo,0,0);
    const [left,top,width,height]=box.map((n,index)=>Math.round(n*(index%2?source.height:source.width)));
    const rgb=g.getImageData(left,top,width,height);
    const referenceX=Math.round(source.width*(box[0]>.5?.87:.13));
    const backdrop=g.getImageData(referenceX,top,1,height);
    const erase=g.createImageData(width,height);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const i=(y*width+x)*4,j=y*4;
      const delta=Math.max(Math.abs(rgb.data[i]-backdrop.data[j]),Math.abs(rgb.data[i+1]-backdrop.data[j+1]),
        Math.abs(rgb.data[i+2]-backdrop.data[j+2]));
      const edge=Math.min(1,x/5,(width-1-x)/5,y/5,(height-1-y)/5);
      const bag=owner?.((left+x)/source.width,(top+y)/source.height)===16;
      const a=(owner ? Number(bag) : Math.min(1,Math.max(0,(delta-17)/29)))*edge;
      rgb.data[i+3]=erase.data[i+3]=255*a;
      for(let k=0;k<3;k++)erase.data[i+k]=backdrop.data[j+k];
    }
    const cut=document.createElement('canvas'),clean=document.createElement('canvas');
    cut.width=clean.width=width;cut.height=clean.height=height;
    cut.getContext('2d').putImageData(rgb,0,0);clean.getContext('2d').putImageData(erase,0,0);
    if(contour){
      const mask=document.createElement('canvas');mask.width=width;mask.height=height;
      const ctx=mask.getContext('2d');ctx.filter='blur(1px)';
      polygon(ctx,contour.map(([x,y])=>[(x*source.width-left)/width,(y*source.height-top)/height]),width,height);
      for(const canvas of [cut,clean]){
        const layer=canvas.getContext('2d');layer.globalCompositeOperation='destination-in';layer.drawImage(mask,0,0);
      }
    }
    return {cut,clean,box};
  }
  const bagLayers=new Map();

  function coverOldJacketHem(w,h){
    // The varsity jacket overlaps the original black skirt near the waist.
    // Extend a narrow strip of that skirt into the yellow hem before compositing the T-shirt.
    const x=Math.round(.362*w),y=Math.round(.397*h);
    if(!mayaHem){
      mayaHem=document.createElement('canvas');
      const width=mayaHem.width=Math.round(.257*w),height=mayaHem.height=Math.round(.063*h);
      const g=mayaHem.getContext('2d',{willReadFrequently:true});
      g.drawImage(base.image,x,y,width,height,0,0,width,height);
      const patch=g.getImageData(0,0,width,height);
      g.drawImage(base.image,.458*w,y,.067*w,height,0,0,width,height);
      const skirt=g.getImageData(0,0,width,height);
      for(let i=0;i<patch.data.length;i+=4){
        const [red,green,blue]=[patch.data[i],patch.data[i+1],patch.data[i+2]];
        const gold=Math.min(1,Math.max(0,(red-blue-33)/47),Math.max(0,(green-blue-24)/38));
        skirt.data[i+3]=Math.round(255*gold);
      }
      g.putImageData(skirt,0,0);
    }
    compositor.drawImage(mayaHem,x,y);
  }

  function paint(){
    if(!active||!fitted.size||!compositor||!base.image.naturalWidth||!next.image.naturalWidth)return;
    const w=base.image.naturalWidth,h=base.image.naturalHeight;
    // The display canvas persists between rounds. The scratch layers are new each time.
    for(const surface of [canvas,layer,matte]){
      if(surface.width!==w||surface.height!==h){surface.width=w;surface.height=h;}
    }
    compositor.clearRect(0,0,w,h);compositor.drawImage(base.image,0,0,w,h);
    if(baseLook.id==='look30'&&fitted.get('top')==='top5'&&!fitted.has('bottom'))coverOldJacketHem(w,h);
    for(const area of ['socks','bottom','top','dress','shoes','hat']){
      if(!changed(area))continue;
      if(area==='dress'){
        garment(compositor,'bottom',w,h);
        garment(compositor,'top',w,h);
      }else garment(compositor,area,w,h);
    }
    const key=fitted.get('bag'),reference=references.get(key);
    if(reference?.image.naturalWidth&&!baseLook.items.includes(key)){
      const source=bagReference[key];
      const sourceLook={id:source};
      if(!bagLayers.has(key))bagLayers.set(key,extractBag(reference.image,bagBoxes[source],bagContour(sourceLook),segment(sourceLook)));
      if(oldBag===undefined)oldBag=bagBoxes[baseLook.id]?extractBag(base.image,bagBoxes[baseLook.id],bagContour(baseLook),segment(baseLook)):null;
      if(oldBag){
        const [x,y,a,b]=oldBag.box;compositor.drawImage(oldBag.clean,x*w,y*h,a*w,b*h);
      }
      const bag=bagLayers.get(key);
      const bagWidth=bag.box[2]*w,bagHeight=bag.box[3]*h,px=handX()*w-bagWidth/2;
      compositor.drawImage(bag.cut,px,.541*h,bagWidth,bagHeight);
    }
    canvas.hidden=false;
  }

  return {
    ready:Promise.all([base.ready,next.ready,maskReady,...Array.from(references.values(),ref=>ref.ready)]),
    target,
    apply(key,slot){
      const area=part(key,slot);
      if(area==='bottom'||area==='dress')torsoReady=false;
      fitted.set(area,key);paint();
    },
    clear(){active=false;canvas.hidden=true;},
  };
};
