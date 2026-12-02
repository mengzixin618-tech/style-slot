import {itemAt} from './wardrobe.js';
import {portrait} from './portrait.js';
import {top,bottom,shoe,weave} from './garments.js';
import {line,shape,tint} from './drawing.js';
import {loft,ellipsoid,tube} from './mesh.js';
import {armMeshes} from './arm-mesh.js';
import {paintTexture,solid} from './turntable-renderer.js';

const mid=97.5,TAU=2*Math.PI;
const skin=solid('#e5b293'),hairDark=solid('#483238'),chestnut=solid('#825641');
const gold=solid('#d4ad68'),silver=solid('#c4b4d3');
function loop(m,x,y,z,rx,ry,rz,r){
  const pts=Array.from({length:33},(_,i)=>{
    const a=i*TAU/32;return [x+rx*Math.cos(a),y+ry*Math.sin(a),z+rz*Math.sin(a)];
  });return tube(m,pts,r);
}

function head(parts,style,face){
  const wave=style.hair==='wave',hair=wave?chestnut:hairDark;
  const headRows=[
    [22,98,1,1,-1],[24,98,8.4,6.4,-1],[27,98,11.7,9.4,-1],[32,98,15.3,12.8,-.6],
    [38,98,17.3,15.3],[42,98,17.3,15.3],[45,98,17,15],[48,98,16.7,15.1],
    [50,98.5,16.3,15],[52,98.7,15.9,14.4],[55,99,14.7,13.6,.3],
    [58,99.1,13,12.5,.9],[61,99.3,10.4,11.3,1.9],[64,99.4,7.1,8.8,3.5],[66.1,99.4,2,3.2,5]
  ];
  parts.push(loft(face,headRows,{segments:64,adjust:([x,y,z],a)=>{
    const nose=Math.exp(-((x-100.8)**2)/5.5)*(3.8*Math.exp(-((y-50)**2)/6)+2.6*Math.exp(-((y-45)**2)/30));
    return [x,y,z+Math.max(0,Math.cos(a))*(nose+.8*Math.exp(-((y-57)**2+(x-100)**2)/18))];
  }}));
  parts.push(loft(skin,[[60,97.4,7.2,6.8,-.8],[71,97.4,7.5,7,-.2],[77,97,9.8,8.4],[83,97,14,10]]));
  for(const side of [-1,1]){
    parts.push(ellipsoid(skin,98+side*16.3,46.6,-.2,2.5,4.7,3.2));
    parts.push(ellipsoid(solid('#c99279'),98+side*17.8,46.6,.3,1.15,2.8,1.8));
  }
  // Hairline is higher over the forehead and wraps lower over the nape.
  const domePoint=(t,a)=>{
    const f=Math.cos(a),end=1.65-.75*f+.14*Math.max(0,f)*Math.cos(a+1.3);
    const v=.015+t*end;
    return [97.1+18.3*Math.sin(v)*Math.sin(a),44-26.5*Math.cos(v),
      -1.1+16.8*Math.sin(v)*f];
  };
  const capRows=Array.from({length:14},(_,i)=>[i,97,1,1]);
  parts.push(loft({...hair,front:face.hairFront},capRows,{segments:56,adjust:([,y],a)=>domePoint(Math.max(0,Math.min(1,y/13)),a)}));
  for(let i=0;i<32;i++){
    const a=i*TAU/32;
    const pts=Array.from({length:13},(_,j)=>{
      const t=.12+j*.073,p=domePoint(t,a+.54*(1-t));
      return [97+(p[0]-97)*1.008,p[1]-.12,p[2]*1.009];
    });
    parts.push(tube(solid(wave?(i%3?'#8e6248':'#a47755'):(i%3?'#574043':'#78594e')),pts,.13,4));
  }
  if(!wave){
    parts.push(ellipsoid(hair,88,29,-15,10.1,10.6,8.6));
    for(const [offset,color] of [[0,'#73554b'],[.55,'#5c4341']]){
      const coil=Array.from({length:105},(_,i)=>{
        const t=i/104,r=.09+.88*t,a=t*TAU*2.2+offset;
        return [88+10.3*r*Math.cos(a),29+10.8*r*Math.sin(a),-15-8.85*Math.sqrt(1-r*r)];
      });
      parts.push(tube(solid(color),coil,.25,5));
    }
  }else{
    const rows=[[33,97,17.7,14,-1],[43,97,18.7,16,-2],[54,97,19.2,16,-3],
      [66,97,21,15,-4],[78,97,22.6,13,-5],[89,97,24,12,-4],[97,97,22,8,-4]];
    const waves=([x,y,z],a)=>{
      const curl=1.3*Math.sin(y*.23+a*3),tip=Math.max(0,(y-84)/13);
      return [x+Math.sin(a)*curl,y-tip*(2+2*Math.cos(a*9)),z+Math.cos(a)*curl];
    };
    parts.push(loft(hair,rows,{segments:56,arc:[1.24,TAU-1.24],adjust:waves}));
    for(let i=0;i<26;i++){
      const a=1.25+i*(TAU-2.5)/25;
      const pts=rows.map(([y,x,rx,rz,z])=>waves([x+(rx+.25)*Math.sin(a),y,z+(rz+.25)*Math.cos(a)],a));
      parts.push(tube(solid(i%3?'#92654e':'#ac7d59'),pts,.28,5));
    }
  }
}

function armsAndLegs(parts,bottomItem){
  parts.push(...armMeshes(skin,mid));
  const skirt=(bottomItem.cut||bottomItem.id)==='skirt';
  const legStart=skirt?(bottomItem.id==='C006'?259:195):300;
  for(const side of [-1,1]){
    const map=rows=>rows.map(([y,d,rx,rz,z])=>[y,mid+side*d,rx,rz,z]);
    parts.push(loft(skin,map([[195,18.5,9.3,10,0],
      [219,20.6,6.9,7.4,.9],[226,21.1,6.7,7,.3],[243,22.7,8,8.1,-1],
      [259,23.7,7.3,7.7,-1.8],[282,25,4.8,5,-1],[300,25.8,4.2,4.4,-.2],[305,26,4.1,4.3,0],[314,26.2,4.7,5.8,1]].filter(r=>r[0]>=legStart))));
  }
}

function backOfTop(c,cut,color){
  const ink=tint(color,-.35),light=tint(color,.25);
  if(cut==='hoodie'){
    shape(c,'M80 78 Q97 68 115 78 Q118 95 101 111 Q86 107 80 90 Z',tint(color,-.09),ink,1);
    line(c,'M96 77 Q105 90 101 107',light,.7);
  }else{
    line(c,'M81 77 Q97 85 113 77',ink,1.2);
    if(['coat','shirt','jacket'].includes(cut)){
      line(c,'M62 90 Q97 101 134 90',ink,1);
      line(c,'M65 91 Q97 102 131 91',light,.38);
      line(c,cut==='coat'?'M98 97 L98 215 M98 191 L94 214':'M97 97 Q95 105 96 112',ink,.65);
    }
  }
  if(cut==='puffer')for(let y=89;y<154;y+=14)line(c,`M37 ${y} Q97 ${y+9} 155 ${y}`,ink,1.6);
  if(cut==='tee')for(let y=90;y<157;y+=8)line(c,`M40 ${y} Q97 ${y+6} 153 ${y}`,'#33465c',1.8);
  if(['sweater','cardigan','polo'].includes(cut))for(let x=44;x<155;x+=2)line(c,`M${x} 79 q2 33 0 80`,light,.27);
  line(c,'M70 152 Q97 158 125 152',ink,.72);
}
function backOfBottom(c,cut,color){
  const dark=tint(color,-.39),stitch=tint(color,.4);
  line(c,'M69 157 Q97 163 125 157',dark,1);
  if(cut==='skirt')return;
  line(c,'M66 165 L96 172 L129 165 M97 162 L96 191',dark,.8);
  if(['denim','cargo'].includes(cut)){
    for(const x of [73,106]){
      const d=`M${x} 171 l14 1 l-1 13 l-7 4 l-7 -5 Z`;shape(c,d,tint(color,-.05),dark,.8);
      line(c,`M${x+1} 173 l12 .8`,stitch,.7);
    }
  }
}
function webTrouserLeg(material,cut,side) {
  const wide=cut==='pants',cargo=cut==='cargo';
  const sections=[
    [148,22,14,12.3],[154,24.1,16.1,13],[164,27.2,17.6,15],
    [174,27,17,16],[185,26.5,16.4,16],[200,27,15.3,17.1],[227,28,13.8,20.2],
    [257,31,13.9,23.1],[283,33,13.3,25.2],[303,35,13,27.2],[310,35,13,27.4]
  ];
  return loft(material,sections.map(([y,,depth,d])=>[y,mid,d,depth]),{
    segments:72,smooth:true,arc:[0,Math.PI*2],adjust:([,y],angle)=>{
      const u=angle/TAU;
      const j=Math.max(0,sections.findIndex(row=>row[0]>=y));
      const start=sections[Math.max(0,j-1)],end=sections[j],t=j?(y-start[0])/(end[0]-start[0]):0;
      const interp=i=>start[i]+(end[i]-start[i])*t;
      const width=interp(1),depth=interp(2),offset=interp(3);
      const f=u<=.75?u/.75:1;
      const hipX=.01+Math.sin(f*Math.PI)*width;
      const hipZ=u<=.75?Math.cos(f*Math.PI)*depth:depth*(-1+2*(u-.75)/.25);
      const a=angle-Math.PI/4;
      const blend=Math.min(1,Math.max(0,(y-168)/34));
      const root=blend*blend*(3-2*blend);
      const hem=Math.max(0,(y-224)/86);
      const radial=13.6+(wide?4.8:cargo?-4.6:.2)*hem;
      const fold=.28*Math.sin(y*.52+a*5)*root;
      const legX=offset+Math.sin(a)*(radial+fold),legZ=Math.cos(a)*(depth+fold);
      return [mid+side*(hipX*(1-root)+legX*root),y,hipZ*(1-root)+legZ*root];
    }
  });
}
function clothing(parts,items,mats,web=false){
  const [topItem,botItem,footItem]=items;
  const [coatMat,pantsMat,shoeMat]=mats;
  const cut=topItem.cut||topItem.id,bot=botItem.cut||botItem.id,foot=footItem.cut||footItem.id;
  const coat=cut==='coat',puff=cut==='puffer',short=['plain','tee','sparkle','polo'].includes(cut);
  const pad=puff?3.5:cut==='hoodie'?1.5:web?({jacket:2,cardigan:.85,plain:.55,polo:-.55,sparkle:-1.25}[cut]||0):0;
  const torso=[[76,97.5,10.5,8.4,0],[79.5,97.5,19,9.8,0],[85,97.5,29+pad,12+pad,0],
    [90,97.5,(web?31:29)+pad,13+pad,.25],[100,97.5,(web?26.6:25.2)+pad,15.7+pad,.75],
    [111,97.5,22.7+pad,15+pad,.8],[123,97.5,21.6+pad,13.6+pad,.3],
    [137,97.5,22.8+pad,14.9+pad,.2],[149,97.5,25.5+pad,17.1+pad,0],[156.4,97.5,26+pad,17.8+pad,0]];
  if(coat)torso.push([171,97.5,28.4,18.3,0],[192,97.5,33.1,21.1,-.6],[215,97.5,36.4,22.3,-1]);
  if(web&&puff)torso.splice(-2,2,[144,97.5,26,17.1],[148,97.5,23,15.6]);
  const folds=([x,y,z],a)=>{
    if(!web)return [x,y,z];
    const turnout=Math.sin(Math.PI*Math.min(1,Math.max(0,(y-76)/96)));
    const ripple=puff?1.35*Math.pow(Math.sin((y-83)*.46),4):turnout*.45*(Math.sin(y*.42+a*5)+.6*Math.sin(y*.63-a*9));
    return [x+Math.sin(a)*ripple,y,z+Math.cos(a)*ripple];
  };
  parts.push(loft(coatMat,torso,{segments:48,smooth:web,adjust:folds}));
  if(['puffer','hoodie','sweater'].includes(cut))parts.push(loft(coatMat,[[69.7,97.5,10.6,8.6],[73,97.5,11.7,9],[80,97.5,12.4,9.6]]));
  if(cut==='hoodie')parts.push(ellipsoid(coatMat,97.5,89,-11,15,14.5,8));
  for(const s of [-1,1]){
    const side=rows=>rows.map(([y,d,rx,rz,z=0])=>[y,mid+s*d,rx,rz,z]);
    const sleeve=[[80.5,23,1.3,3],[83.3,26,6+pad,8+pad],[89,29.5,8.4+pad,9+pad],
      [99,33,9+pad,9.2+pad],[110,37,9+pad,8.4+pad,.3]];
    if(short)sleeve.push([115,38.5,9.4,8.3,.4]);else sleeve.push([128,43.3,8+pad,7.2+pad,.9],[148,48.7,7+pad,6.1+pad,2],[154,50,6.3+pad,5.6+pad,2.6]);
    parts.push(loft(coatMat,side(sleeve),{segments:28,smooth:web,adjust:([x,y,z],a)=>{
      const ripple=web?(puff?.84:.29)*Math.sin(y*.76+a*4)*Math.min(1,Math.max(0,(y-105)/10)):0;
      return [x+Math.sin(a)*ripple,y+(short&&y>112?(x-(mid+s*38.5))*s*-.25:0),z+Math.cos(a)*ripple];
    }}));
  }
  const upperEnd=parts.length;
  if(bot==='skirt'){
    const long=botItem.id==='C006',hem=long?280:207;
    parts.push(loft(pantsMat,[[147,mid,21,14],[156,mid,23,16],[169,mid,26,17.3],[184,mid,28.7,18.5],
      [(184+hem)/2,mid,33,21],[hem,mid,38.4,23.5]],{segments:144,adjust:([x,y,z],a)=>{
      const pleat=Math.min(1,Math.max(0,(y-152)/28))*2.1*Math.sin(a*24);
      return [x+Math.sin(a)*pleat,y,z+Math.cos(a)*pleat];
    }}));
  }else if(web){
    parts.push(webTrouserLeg(pantsMat,bot,-1),webTrouserLeg(pantsMat,bot,1));
  }else{
    parts.push(loft(pantsMat,[[148,mid,22,14.8],[158,mid,25,17],[171,mid,27.8,17.6],[181,mid,27.5,16.6],[188,mid,24.4,13.7]]));
    for(const s of [-1,1]){
      const cargo=bot==='cargo',wide=bot==='pants';
      const rows=[[166,14,12.2,15.3],[177,14.3,14.1,17],[189,15.6,14.1,16],[208,17.8,13.6,15],
        [227,20.2,wide?14.7:12.4,13],[254,22.6,wide?16:12.3,13.8],[285,25.9,wide?17.2:13.4,13.4],
        [302,27.2,wide?18:cargo?10.3:13.7,wide?14.5:10.8],[310,27.4,wide?18:cargo?8.5:13.9,wide?14.7:10.8]];
      parts.push(loft(pantsMat,rows.map(([y,d,rx,rz])=>[y,mid+s*d,rx,rz,0]),{smooth:web,adjust:([x,y,z],a)=>{
        const fold=web?.52*Math.sin(y*.41+a*5)*Math.min(1,Math.max(0,(y-196)/12)):0;
        return [x+Math.sin(a)*fold,y,z+Math.cos(a)*fold];
      }}));
    }
  }
  const lowerEnd=parts.length;
  for(const s of [-1,1]){
    const x=mid+s*26,boot=foot==='boots',open=['sandals','flats','slippers'].includes(foot);
    const tilt=([px,y,z])=>[px+s*z*.62,y,z];
    const base=solid(boot||foot==='loafers'?tintHex(footItem.color,.56):open?tintHex(footItem.color,.85):'#d9d7cf');
    const shoeTilt=([px,y,z])=>{
      if(foot==='flats')px=x+(px-x)*(1-Math.max(0,z-11)*.045);
      if(open&&y>=325)y=325+(y-325)*.55;
      return tilt([px,y-Math.max(0,z-12)*.13,z]);
    };
    parts.push(loft(base,[[324,x,8,16.7,6.9],[325.2,x,8.3,17.2,7.2],[328.5,x,8,17,7.2],[329.5,x,7.1,16,7]],{adjust:shoeTilt}));
    const upper=boot?[[288,x,7,7.6,-.5],[293,x,7.8,8,-.5],[305,x,7.3,8.5,.4]]:
      [[open?309:305,x,5.4,6.6],[311,x,6.7,8.8,1.3]];
    upper.push([316,x,7.1,11.6,3.4],[320,x,7.8,15.6,6.5],[325,x,8.15,17,7.1]);
    parts.push(loft(open?skin:shoeMat,upper,{adjust:shoeTilt}));
    const welt=Array.from({length:49},(_,i)=>{
      const a=TAU*i/48;return shoeTilt([x+8.22*Math.sin(a),325.8,7.15+17.1*Math.cos(a)]);
    });
    parts.push(tube(solid(tintHex(footItem.color,.68)),welt,.32,6));
    if(open){
      if(foot==='sandals'){
        for(const [z,w,rise] of [[8,7.6,10],[16,6.7,6.1],[18.4,5.8,4.8]]){
          const strap=Array.from({length:13},(_,i)=>{
            const a=i*Math.PI/12;return shoeTilt([x+w*Math.cos(a),323.7-rise*Math.sin(a),z+.9*Math.cos(a)]);
          });
          parts.push(tube(shoeMat,strap,1.05));
        }
        parts.push(loop(shoeMat,x,311,.5,6.7,.8,8.2,1));
      }else if(foot==='flats'){
        parts.push(loft(shoeMat,[[317.2,x,4.3,3.8,12.8],[320,x,6.3,7.4,14.1],
          [324.7,x,7.6,9.9,14.1]],{adjust:shoeTilt}));
        parts.push(loft(base,[[324,x,3.9,3.7,-5.5],[329,x,2.6,2.5,-6.2]],{adjust:tilt}));
      }else{
        parts.push(loft(shoeMat,[[314,x,3.7,4.4,9.5],[316.2,x,6.5,7.2,10.1],
          [320.2,x,7.8,11.9,11.8],[325,x,7.8,12.4,11.4]],{adjust:shoeTilt}));
      }
    }
    if(foot==='loafers'){
      const band=Array.from({length:13},(_,i)=>{
        const a=Math.PI*i/12;return shoeTilt([x+7.1*Math.cos(a),319.3-4.8*Math.sin(a),8.5]);
      });
      parts.push(tube(solid(tintHex(footItem.color,.65)),band,1.7));
    }
    if(boot){
      for(const dir of [-1,1])parts.push(ellipsoid(solid(tintHex(footItem.color,.65)),x+dir*7.1,298.1,-.3,.72,6.4,3));
      parts.push(tube(base,[[x-s*4,290,-6],[x-s*5,285.7,-7.6],[x-s*5,286.2,-8.3],[x-s*4,292,-7.4]],.78));
    }
    if(['sneakers','runner'].includes(foot)){
      for(const side of [-1,1]){
        const stripe=[[-6,318.4,5.7],[0,319.7,7.7],[6,319,7.7],[12,320.4,7.45],[17.5,321.8,6.3]];
        parts.push(tube(solid(tintHex(footItem.color,.79)),stripe.map(([z,y,d])=>shoeTilt([x+side*d,y,z])),.7));
      }
      for(let i=0;i<4;i++){
        const z=5.6+i*2.6,xx=x+s*z*.62,y=311.8+i*1.73;
        parts.push(tube(solid('#dddcd4'),[[xx-4,y+.9,z],[xx,y-.8,z+1.4],[xx+4,y+.5,z+1.9]],.5));
      }
    }
  }
  return [upperEnd,lowerEnd];
}
function tintHex(hex,factor){
  return '#'+[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*factor).toString(16).padStart(2,'0')).join('');
}

function ornaments(parts,look,outer){
  for(const side of [-1,1]){
    const x=98+side*17.8;
    if(look.ear!=='none')parts.push(ellipsoid(gold,x,50,1.2,.95,1,.95,14));
    if(look.ear==='pearl')parts.push(ellipsoid(solid('#7ca799'),x,53.3,1.3,1.95,2.25,1.75,16));
    if(look.ear==='drop'){
      parts.push(tube(gold,[[x,50,1.2],[x+side*.3,56.8,1.5]],.43));
      parts.push(loft(silver,[[56.4,x,.2,.2,1.5],[61.2,x,2.2,1.6,1.6],[63.1,x,1.6,1.2,1.6],[64,x,.55,.5,1.6]],{segments:8}));
    }
    if(look.ear==='hoop')parts.push(loop(gold,x,55.2,1.2,1.9,5.2,1.6,.58));
  }
  const earCount=parts.length;
  if(look.eyes!=='none'){
    const sunglass=look.eyes==='amber',rim=sunglass?solid('#593c32'):gold;
    for(const side of [-1,1]){
      const x=99+side*7.8;
      const rimPts=Array.from({length:33},(_,i)=>{
        const a=i*TAU/32,dx=5.8*Math.cos(a);
        return [x+dx,43.3+3.5*Math.sin(a)-side*dx*.12,14.2-side*dx*.35];
      });
      parts.push(tube(rim,rimPts,sunglass?.65:.4));
      if(sunglass)parts.push(loft(solid('#79563e'),[[40,x,3.8,.35,14],[41,x,5.6,.55,14],
        [43.2,x,5.8,.65,14],[46,x,3.9,.44,14],[46.8,x,1,.2,14]],{adjust:([px,y,z])=>[px,y-side*(px-x)*.12,z-side*(px-x)*.35]}));
      parts.push(tube(rim,[[x+side*5.6,42,12.3],[98+side*16.6,41.5,6],[98+side*17.5,42.8,-1.5]],.5));
    }
    parts.push(tube(rim,[[96.4,43.3,16],[99,42.5,17.7],[101.4,43.2,16]],.52));
  }
  const headCount=parts.length;
  if(look.neck==='none')return [earCount,headCount];
  const scarf=look.neck==='scarf',tie=look.neck==='tie';
  const cloth=solid(tie?'#883e51':scarf?'#435572':'#396e5c');
  const accent=solid(scarf?'#d2b791':tie?'#ddb391':'#cfbb86');
  const rad=scarf?12.3:10.8;
  parts.push(loft(cloth,[[scarf?72.5:74.6,mid,rad-.5,8.4],[77,mid,rad,9.2],[scarf?84:80,mid,rad+.7,10.7]]));
  const thick=['puffer','hoodie'].includes(outer)?3.7:0;
  const ribbon=tie?[[78,98,3,1,9.5],[83,98,2,1.1,12.5],[91,99,1.8,1,15.2],[101,100,2.8,1,17.6],
    [118,102,4,1,16.2],[124,103,.45,.6,15.4]]:scarf?[[78,101,3.9,1.8,9.8],[85,103,5.2,2,12.5],
    [100,105,5.6,1.7,17.9],[116,109,5.2,1.7,15.9],[127,110,5.3,1.4,14.8]]:
    [[77.3,89,3,1.4,8.6],[81,87,2.9,1.6,10],[86,84,2.9,1.3,10.9],[92,81,.5,1,11.9]];
  for(const row of ribbon)row[4]+=thick;
  parts.push(loft(cloth,ribbon,{segments:16}));
  for(let i=2;i<ribbon.length;i++){
    const [y,x,rx,rz,z]=ribbon[i-1];
    parts.push(tube(accent,[[x-rx*.7,y+.85,z+rz*.78],[x,y,z+rz+.12],[x+rx*.7,y-.85,z+rz*.78]],.42));
  }
  return [earCount,headCount];
}

export function makeWardrobeGeometry(items,look,skinColor){
  const parts=[];
  const materials=items.map(item=>({...solid(item.color),cut:item.cut||item.id,item:item.id}));
  const legs=[];
  armsAndLegs(legs,items[1]);
  const skinMat={...solid(skinColor),cut:'skin'};
  for(const part of legs)parts.push({...part,material:skinMat});
  const bodyCount=parts.length;
  const [upperEnd,lowerEnd]=clothing(parts,items,materials,true);
  // Subparts such as a sole, zipper and metal pieces keep their own material.
  const detail=[];
  const [ears,head]=ornaments(detail,look,items[0].cut||items[0].id);
  return {body:parts.slice(0,bodyCount),garments:[parts.slice(bodyCount,upperEnd),parts.slice(upperEnd,lowerEnd),parts.slice(lowerEnd)],
    detail,ears,head,materials};
}

export function createOutfitBuilder(){
  // Cache only the current item in each slot so dragging and trying jewellery never rebake fabric.
  const cache=[],faces=new Map();
  return (ids,look)=>{
    const items=ids.map((id,i)=>itemAt(i,id));
    const mats=items.map((item,i)=>{
      if(cache[i]?.item===item.id && cache[i].color===item.color)return cache[i].mat;
      const cut=item.cut||item.id,mat=solid(item.color);
      const textile=({cardigan:'knit',sweater:'knit',polo:'knit',hoodie:'knit',coat:'twill',denim:'twill',cargo:'twill',sparkle:'sequin',runner:'mesh'})[cut]||'plain';
      if(!['puffer','boots','flats','sandals','loafers'].includes(cut)&&item.id!=='C004'){
        mat.tile=paintTexture(c=>{
          c.fillStyle=item.color;c.fillRect(0,0,4,4);c.globalAlpha=.62;
          c.fillStyle=weave(c,textile);c.fillRect(0,0,4,4);
        },[0,0,4,4],4);
      }
      const bounds=[[37,65,121,155],[44,144,101,171],[33,282,128,50]][i];
      mat.front=paintTexture(c=>[top,bottom,shoe][i](c,item.id),bounds);
      mat.back=paintTexture(c=>{
        if(i===0)backOfTop(c,cut,item.color);
        else if(i===1)backOfBottom(c,cut,item.color);
        else for(const x of [71,124]){line(c,`M${x-7} 316 q7 3 14 0 M${x} 311 v9`,tint(item.color,-.34),.8);}
      },bounds,2);
      cache[i]={item:item.id,color:item.color,mat};return mat;
    });
    if(!faces.has(look.hair)){
      const mat={...skin,front:paintTexture(c=>portrait(c,look.hair),[73,15,49,54],5)};
      // Only hair pigment belongs on the outer cap; face colour stays on the shaped head beneath it.
      const pixels=new Uint8ClampedArray(mat.front.data);
      for(let i=0;i<pixels.length;i+=4){
        const x=73+(i/4%mat.front.w)/5,y=15+Math.floor(i/4/mat.front.w)/5;
        if(pixels[i]>(look.hair==='wave'?170:137)||(x>85&&x<113&&y>37))pixels[i+3]=0;
      }
      mat.hairFront={...mat.front,data:pixels};
      faces.set(look.hair,mat);
    }
    const parts=[];armsAndLegs(parts,items[1]);head(parts,look,faces.get(look.hair));
    clothing(parts,items,mats);ornaments(parts,look,items[0].cut||items[0].id);return parts;
  };
}
