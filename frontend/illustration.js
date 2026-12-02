import {itemAt,itemName} from './wardrobe.js';
import {oval} from './drawing.js';
import {body,portrait,longHairBack} from './portrait.js';
import {top,bottom,shoe} from './garments.js';
import {earring,neckwear,eyewear,fitAccessories,wornNames,hairName} from './accessories.js';
import {t} from './i18n.js';

const garments=[top,bottom,shoe];
const frames={full:[32,8,136,329],face:[55,8,88,89],neck:[64,57,75,76],fabric:[30,100,129,95],feet:[29,281,134,55]};

function figure(c,ids,accessories){
  if(accessories.hair==='wave')longHairBack(c);
  body(c);
  shoe(c,ids[2]);bottom(c,ids[1]);top(c,ids[0]);
  neckwear(c,accessories.neck);earring(c,accessories.ear,true);
  portrait(c,accessories.hair);earring(c,accessories.ear,false);eyewear(c,accessories.eyes);
}

function setup(canvas,[x,y,w,h],padding=1){
  const c=canvas.getContext('2d');
  c.clearRect(0,0,canvas.width,canvas.height);c.save();
  const scale=Math.min(canvas.width/w,canvas.height/h)*padding;
  c.translate((canvas.width-w*scale)/2,(canvas.height-h*scale)/2);
  c.scale(scale,scale);c.translate(-x,-y);
  c.lineJoin='round';c.lineCap='round';return c;
}
export function drawFigure(canvas,ids,accessories,view='full'){
  const c=setup(canvas,frames[view]||frames.full,1);
  if(view==='full')oval(c,97,330.3,63,3.2,'#21303f21');
  figure(c,ids,fitAccessories(accessories));c.restore();
}
export function drawThumb(canvas,slot,id){
  const info=itemAt(slot,id);
  const bounds=slot===0?[37,65,121,info.cut==='coat'?155:98]:
    slot===1&&(info.cut||id)==='skirt'?[55,145,85,id==='C006'?143:70]:
    slot===1?[44,145,99,172]:[33,282,125,50];
  const c=setup(canvas,bounds,.9);
  garments[slot](c,id);c.restore();
}
function cardImage(play,description){
  const canvas=document.createElement('canvas');canvas.width=1440;canvas.height=2200;
  const c=canvas.getContext('2d');
  c.scale(2,2);c.lineCap='round';c.lineJoin='round';
  c.fillStyle='#a9bce7';c.fillRect(0,0,720,1100);
  c.fillStyle='#202534';c.font='italic bold 68px Arial';c.fillText('STYLE SLOT',46,86);
  c.font='22px sans-serif';c.fillText(play.activity,48,126,620);
  if(description.rarity){c.textAlign='right';c.fillText(description.rarity+' / OOTD',672,126);c.textAlign='left';}
  c.save();c.translate(185,140);c.scale(1.8,1.8);figure(c,play.outfit,fitAccessories(play.accessories));c.restore();
  c.fillStyle='#e2fc79';c.fillRect(0,775,720,325);
  const locale=description.locale||play.locale||'zh';
  c.fillStyle='#202534';c.font='bold 42px sans-serif';c.fillText(description.title,46,837,628);
  c.font='24px sans-serif';c.fillText(play.outfit.map((id,i)=>itemName(i,id,locale)).join(' / '),46,887,628);
  const look=fitAccessories(play.accessories),extras=wornNames(look,locale);
  c.font='20px sans-serif';c.fillText(hairName(look,locale)+'  ·  '+(extras.join(' / ')||t(locale,'noAccessories')),46,925,628);
  c.font='18px monospace';c.fillText('LOOK '+String(play.number).padStart(3,'0')+'   /   '+play.day,46,963);
  c.font='20px sans-serif';
  let lineText='',y=999;
  for(const ch of (description.text||'')){
    if(c.measureText(lineText+ch).width>624){c.fillText(lineText,46,y);y+=24;lineText='';}
    lineText+=ch;
  }
  c.fillText(lineText,46,y);
  return canvas;
}
export function saveCard(play,description){
  const canvas=cardImage(play,description);
  const a=document.createElement('a');a.href=canvas.toDataURL('image/png');a.download='Style-Slot-Look-'+play.number+'.png';a.click();
}
export function cardFile(play,description){
  const png=cardImage(play,description).toDataURL('image/png');
  const bytes=Uint8Array.from(atob(png.split(',')[1]),ch=>ch.charCodeAt(0));
  return new File([bytes],'Style-Slot-Look-'+play.number+'.png',{type:'image/png'});
}
