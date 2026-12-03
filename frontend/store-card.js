import {itemAt} from './wardrobe.js';
import {fitAccessories} from './accessories.js';
import {productName} from './storefront.js';
import {localize,t} from './store-locale.js';

let capture;
let previousExport=Promise.resolve();
export function makeLookCard(selection){
  const task=previousExport.then(()=>renderLookCard(selection));
  previousExport=task.catch(()=>{});
  return task;
}
async function renderLookCard({items,look,model,title,comment,number=0,date}){
  if(!capture)capture=import('./fashion-3d.js').then(({createFashionStudio})=>createFashionStudio(document.createElement('canvas')));
  const studio=await capture;
  const outfit=items.map((p,i)=>itemAt(i,p.item_id));
  await studio.setLook(outfit,fitAccessories(look),model);
  const canvas=document.createElement('canvas');canvas.width=1440;canvas.height=2200;
  const c=canvas.getContext('2d');
  c.fillStyle='#fff';c.fillRect(0,0,1440,2200);
  const render=studio.render(1440,1480,'full',15,1.0,false);
  c.drawImage(render,0,240);
  c.fillStyle='#191817';c.font='bold 72px sans-serif';c.textAlign='center';c.fillText('STYLE SLOT',720,139,1290);
  c.font='24px sans-serif';c.fillText('LOOK '+String(number).padStart(3,'0')+(date?'  ·  '+date:''),720,193);
  const rtl=document.documentElement.dir==='rtl';
  c.direction=rtl?'rtl':'ltr';c.textAlign=rtl?'right':'left';
  const x=rtl?1340:100;
  c.font='bold 55px sans-serif';c.fillText(title||t('localizedLook'),x,1810,1240);
  c.font='32px sans-serif';
  for(const [i,item] of items.entries())c.fillText(productName(item),x,1880+50*i,1230);
  c.fillStyle='#635e57';c.font='27px sans-serif';c.fillText(comment||t('localizedText'),x,2080,1230);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob)throw Error(t('webglFailed'));
  return new File([blob],`Style-Slot-Look-${number}.png`,{type:'image/png'});
}

export function downloadCard(file){
  const link=document.createElement('a'),url=URL.createObjectURL(file);
  link.href=url;link.download=file.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
