import {gradient,line,metal,oval,path,shape} from './drawing.js';
import {t} from './i18n.js';
import {storeText} from './store-locale.js';

export const accessoryGroups = [
  {key:'ear', label:'耳饰', choices:[['none','无耳饰'],['pearl','墨绿珍珠耳环'],['hoop','细金圈'],['drop','水晶长耳坠']]},
  {key:'neck', label:'颈饰', choices:[['none','无颈饰'],['silk','墨绿真丝方巾'],['scarf','印花长围巾'],['tie','酒红斜纹领带']]},
  {key:'eyes', label:'眼镜', choices:[['none','无眼镜'],['amber','琥珀猫眼墨镜'],['wire','细金框眼镜']]},
  {key:'hair', label:'发型', choices:[['bun','侧分盘发'],['wave','栗棕长卷发']]},
  {key:'socks', label:'袜饰', choices:[['none','无袜饰'],['crew','奶油白罗纹短袜'],['varsity','森林绿双杠中筒袜']]},
  {key:'bag', label:'手袋', choices:[['none','无手袋'],['tote','酒红托特包']]},
  {key:'wrist', label:'腕饰', choices:[['none','无腕饰'],['watch','薰衣草紫金属手表']]}
];
export const defaultAccessories={ear:'pearl',neck:'none',eyes:'none',hair:'bun',socks:'none',bag:'none',wrist:'none'};
export const accessoryProducts={C031:['bag','tote'],C033:['neck','silk'],C035:['wrist','watch'],C036:['ear','pearl']};
export function fitAccessories(saved) {
  return Object.fromEntries(accessoryGroups.map(({key,choices})=>[key,
    choices.some(([id])=>id===saved?.[key])?saved[key]:defaultAccessories[key]]));
}
export function accessoryGroupLabel(groupKey, locale='zh') {
  return storeText(groupKey,locale);
}
export function accessoryChoiceLabel(groupKey, itemId, locale='zh') {
  const key='acc_' + groupKey + '_' + itemId;
  const name=t(locale,key);
  return name===key?storeText(itemId==='none'?'noSelection':itemId,locale):name;
}
export function wornNames(look, locale='zh') {
  return accessoryGroups
    .filter(({key})=>key!=='hair')
    .flatMap(({key,choices})=>choices.filter(([id])=>id!=='none'&&id===look[key]).map(([id])=>accessoryChoiceLabel(key,id,locale)));
}
export const hairName=(look, locale='zh')=>accessoryChoiceLabel('hair', look.hair, locale);
export function earring(c,kind,far) {
  if(kind==='none')return;
  c.save();c.translate(far?112.7:80.8,far?50.7:51.9);if(far)c.scale(.76,.88);
  const gold=metal(c,-3,0,7);
  oval(c,0,0,1.08,1.06,gold);oval(c,-.22,-.31,.36,.27,'#fff1c7');
  if(kind==='hoop'){
    const d='M.1 .1 C-4.8 .2 -5.5 9.8 -1.4 11 C3.3 12.4 4.2 4.2 1.5 2';
    line(c,d,'#74482f',1.12);line(c,d,gold,.78);
  }else if(kind==='pearl'){
    line(c,'M0 .6 L-.4 3.4',gold,.8);
    const gem=c.createRadialGradient(-.9,3.3,.18,-.3,4.1,2.35);
    gem.addColorStop(0,'#fffde5');gem.addColorStop(.32,'#b9d4bc');gem.addColorStop(.68,'#5b8d79');gem.addColorStop(1,'#2f5a51');
    oval(c,-.28,4.2,2.05,2.18,gem);
    oval(c,-.85,3.55,.43,.34,'#ffffec');
  }else if(kind==='drop'){
    line(c,'M0 0 L-.35 3.7 L.45 5.3 L-.3 7.7',gold,.72);
    const d='M-.3 6.6 Q.4 8.2 2 10.8 Q3.5 14.2 .25 15 Q-3.3 15 -3 11.8 Q-2.6 10.1 -.3 6.6 Z';
    shape(c,d,gradient(c,-3,9,2,14,[[0,'#ede5ff'],[.28,'#bcadd8'],[.65,'#84689b'],[1,'#d9e2fa']]),'#786087',.48);
    line(c,'M-.4 7.8 L-1.4 12.3 L.1 14.5 L1.3 11.8 Z','#fff5ffba',.38);
  }
  c.restore();
}
const tieTail='M97 84 L101.2 83 L106.8 118.5 L103.4 125.5 L98.5 119.8 Z';
const scarfTail='M100 79 Q103 81 108.5 79 Q110 94 115.4 106 Q118.5 114 119 125 L108.3 127.5 Q108.7 116.8 105.1 109.4 Q99.4 96.3 100 79 Z';
const scarfWrap='M85.9 72.3 Q94.5 79 106.4 71.8 Q112.7 73 113.5 78.2 Q109.3 84.4 96.7 86.6 Q86.5 85.7 81.6 80.6 Z';
export function neckwear(c,kind) {
  if(kind==='none')return;
  if(kind==='tie'){
    shape(c,'M86.2 75.2 Q90.5 79.2 98.5 79.9 L106.8 74 L109 76.8 L99.9 84.2 L95.7 83.8 L86.8 78.6 Z','#79384a','#693546',.45);
    shape(c,tieTail,gradient(c,98,90,106,90,[[0,'#64263f'],[.4,'#ac5768'],[1,'#66283d']]),'#542737',.55);
    c.save();c.clip(path(tieTail));for(let y=83;y<134;y+=5.4){
      line(c,`M94 ${y} l16 -8`,'#e7ba95',.75);line(c,`M94 ${y+1.3} l16 -8`,'#cf8b7a',.38);
    }c.restore();
    shape(c,'M94.1 79.9 L102.8 79.5 L101.1 86 L97.2 86.8 Z','#8e4354','#622d41',.6);
    line(c,'M96 81 L98.2 85.2','#d79991',.5);
  }else if(kind==='silk'){
    const silk=gradient(c,86,75,106,88,[[0,'#214a43'],[.25,'#8fb091'],[.53,'#34675b'],[.79,'#60947c'],[1,'#183f39']]);
    shape(c,'M88 73 Q96 79 106 73 L108 76.8 Q100 80 88 83 L83.1 78 Z',silk,'#305446',.6);
    shape(c,'M89 79 Q86 82 81 83 Q72 85 70 93 Q76 94 86 88 L91 81 Z',silk,'#2f5145',.55);
    shape(c,'M88 79 Q94 81 94 89 L96 97 Q90.6 95 87.3 90 L85.8 83 Z',silk,'#2f5145',.55);
    line(c,'M72 91 Q78 89 85 83 M88 84 Q91 91 94 94 M89 76.2 Q96 80.4 105 75.6','#e9d5a1',.72);
    shape(c,'M85.2 78.3 Q87 76.8 90.7 78 L91.5 80.7 L88.2 83.6 L85.1 81.4 Z',silk,'#3c6250',.48);
  }else if(kind==='scarf'){
    const wool=gradient(c,98,95,118,92,[[0,'#28334e'],[.32,'#536280'],[.67,'#35435d'],[1,'#74809b']]);
    shape(c,scarfTail,wool,'#253047',.65);
    c.save();c.clip(path(scarfTail));
    for(let y=84;y<=128;y+=7){
      line(c,`M98 ${y} l23 -6`,'#ccb393',1.35);
      line(c,`M98 ${y+2} l23 -6`,'#a5b0bd',.65);
    }c.restore();
    for(let i=0;i<8;i++)line(c,`M${108.8+i*1.32} ${127-i*.29} l.55 3.4`,'#40506a',.66);
    shape(c,scarfWrap,wool,'#29364a',.66);
    line(c,'M84 77 Q95 83.6 110.5 74.9 M83 80 Q94 86.6 112 77.2','#d3bc9e',.77);
    line(c,'M88 74.9 Q93 79 98 78.7','#a6b3b8',.65);
  }
}
export function eyewear(c,kind) {
  if(kind==='none')return;
  const amber=kind==='amber', frame=amber?'#533a37':metal(c,85,39,23);
  const lens=amber?gradient(c,92,39,95,50,[[0,'#452f32e8'],[.48,'#80563de6'],[1,'#c4955fcd']]):'#e5efea28';
  line(c,'M85.2 42.8 L80.3 41.6 M110.8 41 L114 39.8',frame,amber?1.05:.72);
  shape(c,amber?'M83.9 40.5 Q90 42.1 97.7 41.8 Q97.4 47.8 92.2 48.5 Q87.4 49.1 85.7 44.9 Z':'M85.4 43.2 Q85.5 40.8 90.8 40.3 Q96.4 40 97 42.8 Q97.6 47.6 92.1 48.4 Q86.5 49 85.4 43.2 Z',lens,frame,amber?1.08:.64);
  shape(c,amber?'M101.2 41.6 Q107.2 41 114.2 38.6 L113 43.5 Q112.2 47.2 107 47.5 Q102.5 47.9 101.2 41.6 Z':'M101.6 42.6 Q101.6 40.4 106.1 39.7 Q112.5 38.6 112.9 41.6 Q113.4 46.9 107.7 47.5 Q102.6 47.9 101.6 42.6 Z',lens,frame,amber?1.05:.64);
  line(c,'M97.2 43 Q99.2 40.9 101.7 42.5',frame,.9);
  if(amber)line(c,'M87.6 42.8 L90.3 46 M89.8 42.9 L91.3 44.7 M104.2 42.5 L106.3 44.6','#f2d8aa8a',.6);
}
