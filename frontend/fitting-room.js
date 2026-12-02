import {$,element} from './client.js';
import {initialOutfit,itemAt,itemName} from './wardrobe.js';
import {accessoryGroups,accessoryGroupLabel,accessoryChoiceLabel,fitAccessories,hairName,wornNames} from './accessories.js';
import {drawFigure} from './illustration.js';
import {createOutfitBuilder} from './outfit-model.js';
import {renderTurntable} from './turntable-renderer.js';
import {t} from './i18n.js';

export function bindFittingRoom(onChange){
  let view='full',detail='face',onStage=initialOutfit,styling=fitAccessories(),locale='zh';
  const canvas=$('model'),build=createOutfitBuilder();
  let modelKey='',parts=[],angle=0,drag=null,frame=0;
  const accessoryButtons=[], accessoryLegends=[];
  const controls=element('div',undefined,'turn-controls'),help=element('small',t(locale,'orbitHelp'));
  help.id='orbit-help';
  const angleText=element('span','0°','orbit-angle');
  controls.append(help);
  const orbitButtons=[];
  for(const [labelKey,nameKey,step,fixedLabel] of [
    [null,'orbitLeft',-30,'‹'],
    [null,'orbitRight',30,'›'],
    ['orbitReset','orbitResetTitle',0,null]
  ]){
    const b=element('button',fixedLabel||t(locale,labelKey));b.type='button';
    const titleText=t(locale,nameKey);
    b.setAttribute('aria-label',titleText);b.title=titleText;
    b.onclick=()=>turn(step?angle+step:0);
    controls.append(b);
    orbitButtons.push({button:b,labelKey,nameKey,fixedLabel});
  }
  controls.insertBefore(angleText,controls.children[2]);
  canvas.closest('figure').querySelector('figcaption').append(controls);
  canvas.tabIndex=0;canvas.setAttribute('role','slider');
  canvas.setAttribute('aria-valuemin','0');canvas.setAttribute('aria-valuemax','359');
  canvas.setAttribute('aria-describedby','orbit-help');
  function paintStage(){
    const bounds=canvas.getBoundingClientRect();
    if(!bounds.width||!bounds.height)return;
    const density=drag?1:Math.min(2.5,Math.max(2,window.devicePixelRatio||1));
    const width=Math.round(bounds.width*density),height=Math.round(bounds.height*density);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    const nextKey=JSON.stringify([onStage.map((id,i)=>[id,itemAt(i,id).color]),styling]);
    if(nextKey!==modelKey){parts=build(onStage,styling);modelKey=nextKey;}
    renderTurntable(canvas,parts,view,angle);
    const deg=Math.round(angle)%360;
    const dirs=[t(locale,'dirFront'),t(locale,'dirSide'),t(locale,'dirBack'),t(locale,'dirSide')];
    angleText.textContent=deg+'°';canvas.setAttribute('aria-valuenow',String(deg));
    canvas.setAttribute('aria-valuetext',deg+'°, '+dirs[Math.round(deg/90)%4]);
  }
  function turn(value){
    angle=(value%360+360)%360;
    if(!frame)frame=requestAnimationFrame(()=>{frame=0;paintStage();});
  }
  canvas.addEventListener('pointerdown',e=>{
    if(drag||!e.isPrimary||e.button!==0)return;
    drag={id:e.pointerId,x:e.clientX,angle,span:Math.min(420,canvas.clientWidth*.85)};
    canvas.setPointerCapture(e.pointerId);canvas.classList.add('dragging');
  });
  canvas.addEventListener('pointermove',e=>{
    if(drag?.id===e.pointerId)turn(drag.angle+(e.clientX-drag.x)*360/drag.span);
  });
  function finishDrag(e){
    if(drag?.id!==e.pointerId)return;
    if(e.type==='pointerup')angle=((drag.angle+(e.clientX-drag.x)*360/drag.span)%360+360)%360;
    drag=null;canvas.classList.remove('dragging');turn(angle);
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,finishDrag);
  canvas.addEventListener('keydown',e=>{
    const step=e.shiftKey?45:15;
    const keys={ArrowLeft:angle-step,ArrowDown:angle-step,ArrowRight:angle+step,ArrowUp:angle+step,Home:0,End:359};
    if(Object.hasOwn(keys,e.key)){e.preventDefault();turn(keys[e.key]);}
  });
  function paintModel(){
    paintStage();
    if($('fitting-detail').clientWidth)drawFigure($('fitting-detail'),onStage,styling,detail);
    const labels=onStage.map((id,i)=>itemName(i,id,locale)).concat(hairName(styling,locale),wornNames(styling,locale));
    const activeViewBtn=$('view-tools').querySelector('[aria-pressed=true]');
    canvas.setAttribute('aria-label',labels.join(' / ')+(activeViewBtn?' · '+activeViewBtn.textContent:''));
  }
  for(const {key:group,label,choices} of accessoryGroups){
    const field=element('fieldset'),legend=element('legend',label);
    legend.dataset.group=group;
    field.append(legend);
    accessoryLegends.push(legend);
    for(const [id,name] of choices){
      const button=element('button',name);button.type='button';button.disabled=true;
      button.dataset.group=group;button.dataset.item=id;
      button.onclick=()=>{
        detail=group==='neck'?'neck':'face';
        styling={...styling,[group]:id};
        onChange(styling);
        syncAccessories();paintModel();
      };
      field.append(button);accessoryButtons.push(button);
    }
    $('accessories').append(field);
  }
  function syncAccessories(){
    for(const b of accessoryButtons)b.setAttribute('aria-pressed',String(styling[b.dataset.group]===b.dataset.item));
  }
  function applyLocale(nextLocale){
    locale=nextLocale||'zh';
    help.textContent=t(locale,'orbitHelp');
    for(const item of orbitButtons){
      if(item.labelKey)item.button.textContent=t(locale,item.labelKey);
      const nameText=t(locale,item.nameKey);
      item.button.setAttribute('aria-label',nameText);
      item.button.title=nameText;
    }
    for(const legend of accessoryLegends){
      legend.textContent=accessoryGroupLabel(legend.dataset.group,locale);
    }
    for(const button of accessoryButtons){
      button.textContent=accessoryChoiceLabel(button.dataset.group,button.dataset.item,locale);
    }
    const vt=$('view-tools');
    if(vt){
      vt.setAttribute('aria-label',t(locale,'viewGroupLabel'));
      const map={full:'viewFull',face:'viewFace',fabric:'viewFabric',feet:'viewFeet'};
      for(const b of vt.querySelectorAll('button')){
        if(map[b.dataset.view])b.textContent=t(locale,map[b.dataset.view]);
      }
      const mob=vt.querySelector('.mobile-fit');
      if(mob)mob.textContent=t(locale,'mobileFit');
    }
    paintModel();
  }
  for(const button of $('view-tools').querySelectorAll('button')){
    button.onclick=()=>{
      view=button.dataset.view;
      for(const b of $('view-tools').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===button));
      paintModel();
    };
  }
  new ResizeObserver(paintModel).observe($('model'));syncAccessories();
  return {
    show(ids,look,nextLocale){
      onStage=ids;styling=fitAccessories(look);
      if(nextLocale&&nextLocale!==locale){syncAccessories();applyLocale(nextLocale);}
      else{syncAccessories();paintModel();}
    },
    setLocale(nextLocale){applyLocale(nextLocale);},
    setDisabled(value){for(const button of accessoryButtons)button.disabled=value;}
  };
}
