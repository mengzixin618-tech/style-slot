import {itemAt} from './wardrobe.js';
import {gradient, line, metal, oval, path, shape, tint} from './drawing.js';

const weaves = new Map();
// Each repeat is painted at 32 px and spans four illustration units, including in detail views.
export function weave(c, material) {
  if (weaves.has(material)) return weaves.get(material);
  const tile=document.createElement('canvas'); tile.width=tile.height=32;
  const t=tile.getContext('2d');
  if(material==='knit') {
    for(let x=0;x<32;x+=8)for(let y=-8;y<32;y+=8){
      line(t,`M${x+1} ${y} q0 5 3 7 q3 -3 3 -7`,'#261e293e',1.4);
      line(t,`M${x+2} ${y} q0 4 2 5`,'#fff8e66b',1.1);
    }
  } else if(material==='twill'){
    for(let n=-32;n<64;n+=5)line(t,`M${n} 0 l-32 32`,'#fff9e84a',1.4);
    for(let n=1;n<32;n+=8)line(t,`M${n} 0 v32`,'#25223529',1.25);
  } else if(material==='sequin'){
    for(let row=0;row<4;row++)for(let col=-1;col<4;col++){
      const x=col*8+(row%2)*4+4,y=row*8+4;
      oval(t,x,y,3.2,3.5,'#53332865');oval(t,x+.1,y-1,2.9,2.6,(col+row)%2?'#fff2ce74':'#ebd3aa80');oval(t,x,y+1,.7,.7,'#755543');
    }
  } else if(material==='mesh'){
    for(let n=0;n<4;n++)for(let m=0;m<4;m++)oval(t,m*8+2+(n%2)*3,n*8+3,1.7,2.2,'#302b3d60',.4);
  } else {
    for(let n=0;n<32;n+=6){line(t,`M0 ${n} h32`,'#fff8ef3d',1);line(t,`M${n} 0 v32`,'#22233324',1);}
  }
  const pattern=c.createPattern(tile,'repeat');pattern.setTransform(new DOMMatrix().scale(.125));
  weaves.set(material,pattern);return pattern;
}
function fabric(c,d,color,material,x1,x2,y=80) {
  const base=gradient(c,x1,y,x2,y+8,[[0,tint(color,-.31)],[.15,tint(color,.02)],[.31,tint(color,.23)],[.48,color],[.67,tint(color,-.15)],[.85,tint(color,.11)],[1,tint(color,-.29)]]);
  shape(c,d,base,tint(color,-.51),.75);
  if(material)shape(c,d,weave(c,material));
}
function seam(c,d,color) {
  line(c,d,color,.63);
  c.save();c.setLineDash([1,.72]);line(c,d,'#ffffe568',.32);c.restore();
}
function button(c,x,y,color){
  oval(c,x,y,1.17,1.17,'#2a253a88');oval(c,x-.12,y-.18,.91,.91,color);
  oval(c,x-.25,y-.35,.15,.16,'#3a3337');oval(c,x+.17,y-.08,.15,.16,'#3a3337');
}
const shortSleeve='M86 76 Q80 79 72 80 L64 84 Q58 90 50 111 Q58 117 68 120 L75 109 Q77 126 73 151 L72 156 Q92 162 123 156 Q120 136 121 111 L130 119 Q140 116 146 110 Q138 91 131 84 Q124 81 108 76 Q98 86 86 76 Z';
const longSleeve='M86 76 Q76 79 65 84 C59 88 56 100 53 110 L41 151 Q46 156 54 157 Q64 137 75 111 Q77 132 72 157 Q96 164 124 156 Q121 133 120 111 L139 155 Q148 153 154 147 L141 109 Q136 90 131 85 L108 76 Q97 86 86 76 Z';
const coat='M86 75 L68 82 Q60 85 56 99 L39.5 150 Q45 155 54.5 158 L74 115 Q75 142 68 165 L60 213 Q96 223 134 213 Q129 187 124 158 Q120 136 120 115 L139 155 Q148 153 155 146 L138 95 Q135 85 129 82 L108 75 Z';
const puffer='M82 77 Q81 68 93 70 L109 70 Q115 70 115 77 Q134 80 139 94 Q145 109 154.8 144 Q155 151 140 155 L123 125 L127 147 Q127.5 155 120 157 Q93 163 69 155 L74 123 L56 157 Q45 160 38.5 151 Q46 119 54 97 Q60 81 82 77 Z';
const bomber='M86 76 Q69 78 63 85 Q54 94 51 110 L40 147 L42 153 L54 158 L68 134 L75 116 L72 151 L73 157 Q98 165 124 156 L123 116 L131 136 L140 154 L153 148 L153 143 L141 103 Q137 87 130 83 L108 75 Z';
export function top(c,id) {
  const item=itemAt(0,id),cut=item.cut||id,b=item.color;
  const short=['plain','tee','polo','sparkle'].includes(cut);
  const material=({sweater:'knit',cardigan:'knit',polo:'knit',coat:'twill',sparkle:'sequin',hoodie:'knit'})[cut] || (item.id==='C004'||cut==='puffer'?null:'plain');
  const d=({coat,puffer,jacket:bomber})[cut] || (short?shortSleeve:longSleeve);
  const dark=tint(b,-.43),lit=tint(b,.32);
  fabric(c,d,b,material,46,151);
  c.save();c.clip(path(d));
  // Soft underarm and elbow folds follow the fall of the sleeve and the waist.
  for(const fold of ['M65 87 Q65 100 57 114 Q62 110 66 102 Z','M57 121 L49 140 Q55 129 64 127 Z','M74 112 Q77 117 78 129 L83 138 Q77 126 80 120 Z','M124 97 Q126 108 135 116 L129 113 Z','M123 120 Q120 134 114 140 Q120 137 124 132 Z','M106 146 Q111 149 124 146 Q117 151 108 151 Z'])
    shape(c,fold,'#251e3423');
  if(cut==='tee')for(let y=90;y<=160;y+=8)line(c,`M47 ${y} Q95 ${y+8} 148 ${y-1}`,'#33465c',2);
  if(cut==='puffer'){
    for(let y=87;y<=149;y+=14){
      const quilt=`M37 ${y-1} Q53 ${y+8} 72 ${y} Q95 ${y+8} 123 ${y-1} Q137 ${y+3} 156 ${y-6}`;
      line(c,quilt,dark,1.8);c.save();c.translate(0,1.2);line(c,quilt,lit,.7);c.restore();
    }
  }
  seam(c,'M65 85 Q72 90 75 110 M130 85 Q122 92 121 110',dark);
  seam(c,short?'M50 108 Q60 114 69 116 M129 116 Q138 113 145 106':'M40 148 Q46 152 55.5 154 M137 151 Q145 148 152 143',dark);
  seam(c,cut==='coat'?'M60 210 Q94 219 134 210':'M70 153 Q99 161 125 152',dark);
  if(!short && cut!=='puffer'){
    shape(c,'M48 138 C53 128 56 120 62 116 Q55 123 53 131 Q51 136 48 138 Z','#fff1d324');
    shape(c,'M132 108 C133.8 119 140 129 145 134 Q139 131 136 125 Z','#fff5d429');
    line(c,'M51.5 142.2 Q54.5 137.3 59.5 135.1 M134 125.1 Q139 127 142.4 130.4',tint(b,-.15),.45);
  }
  c.restore();
  if(cut==='coat'){
    shape(c,'M86 75 Q93 80.6 98 79 Q104.2 78 108.7 75.5 L100 123 Z','#ebe0c9');
    line(c,'M88 77 Q96 83 106 77','#c3b99d',.8);
    fabric(c,'M85 75 L77 84 L83 92 L79 95 Q88 113 99 131 L101 95 Z',b,'twill',77,101);
    fabric(c,'M109 75 L120 86 L112 93 L118 96 L99 132 L98 216 L93 216 L95 125 Z',b,'twill',97,118);
    for(const y of [139,153,169]){button(c,91,y,dark);button(c,104,y-1,dark);}
    seam(c,'M71 166 L85 157 M114 158 L127 162',dark);
  }else if(cut==='jacket'){
    shape(c,'M86 77 Q97 84 106 77 L111 154 Q98 159 87 154 Z','#e8ddc8',dark,.6);
    fabric(c,'M85 76 Q89 82 92 88 L88 94 L81 83 Z',b,'knit',80,94);
    fabric(c,'M108 75 L115 81 L107 94 L102 87 Z',b,'knit',102,115);
    line(c,'M91 88 L86 156 M104 87 L112 156',dark,1.65);
    seam(c,'M91 90 L86 155 M104 90 L112 155','#efd5a6');
    seam(c,'M74 139 L84 130 M114 129 L123 136',dark);
  }else if(cut==='hoodie'||cut==='sweater'||cut==='puffer'){
    const collar=cut==='hoodie'?'M83 78 Q81 66 91 69 Q109 62 115 78 Q109 86 99 91 Q88 85 83 78 Z':'M85 78 L85 69 Q98 72 108 67 L111 77 Q99 86 85 78 Z';
    fabric(c,collar,b,cut==='puffer'?null:'knit',82,112);
    if(cut==='hoodie'){
      line(c,'M91 85 L90 103 M105 85 L107 101','#eee1cb',.9);
      seam(c,'M83 136 Q98 139 113 135 L118 149 Q99 154 78 150 Z',dark);
    }
    if(cut==='puffer')line(c,'M98 73 L98.5 157',lit,1.3);
  }else if(['shirt','polo','cardigan'].includes(cut)){
    const cardigan=cut==='cardigan';
    if(cardigan)shape(c,'M85 77 Q98 85 108 76 L98 105 Z','#f3e9d7',dark,.55);
    else{
      fabric(c,'M86 75 L98 82 L93 93 Q87 89 81 82 Z',b,material,81,98);
      fabric(c,'M108 75 L113 80 L102 92 L98 82 Z',b,material,98,113);
    }
    const end=cut==='polo'?101:157;
    seam(c,`M98 ${cardigan?104:83} L98.8 ${end}`,dark);
    for(let y=cardigan?109:91;y<end;y+=cardigan?12:9)button(c,98.8,y,cardigan?'#ad8864':lit);
    if(item.id==='C013')seam(c,'M108 96 L119 95 L118 106 L114 110 L108 107 Z',dark);
    if(item.id==='C004')shape(c,'M81 95 Q86 112 83 132 Q92 120 87 107 Z','#fff4ce2e');
    if(cardigan){
      c.save();c.clip(path(d));
      shape(c,'M70 149 Q95 156 125 148 L125 159 Q98 165 69 157 Z',tint(b,-.09));
      for(let x=70;x<125;x+=1.7){
        const curve=4*Math.sin(Math.PI*(x-70)/55);
        line(c,`M${x} ${149+curve} l-.45 7.4`,lit,.48);
      }
      for(const [x,y,dx] of [[43,146,1.65],[138,148,1.7]]){
        for(let i=0;i<7;i++)line(c,`M${x+i*dx} ${y+(x<100?i*.72:-i*.65)} l-2 6`,lit,.7);
      }
      c.restore();
    }
  }else{
    line(c,'M85 77 Q98 90 109 76',dark,2);
    seam(c,'M85 78 Q98 91 110 77',lit);
  }
}

export function bottom(c,id) {
  const item=itemAt(1,id),cut=item.cut||id,b=item.color,dark=tint(b,-.43),light=tint(b,.44);
  if(cut==='skirt'){
    const long=item.id==='C006',hem=long?280:207;
    const skirt=`M77 148 Q98 153 120 147 Q124 175 138 ${hem-2} Q112 ${hem+8} 92 ${hem+4} Q68 ${hem+8} 57 ${hem-1} Q71 176 77 148 Z`;
    fabric(c,skirt,b,'plain',61,139);
    c.save();c.clip(path(skirt));
    for(let i=0;i<10;i++){
      const x=76+i*4.8,end=57+i*8.6;
      shape(c,`M${x} 155 L${end+6} ${hem+6} L${end} ${hem+6} Z`,gradient(c,end,hem,end+6,hem,[[0,tint(b,-.40)],[1,tint(b,.1)]]));
      line(c,`M${x+1} 157 L${end+6} ${hem+5}`,light,.48);
    }
    c.restore();seam(c,'M75 156 Q96 162 123 155',dark);return;
  }
  const cargo=cut==='cargo', denim=cut==='denim';
  const d=cargo?'M77 148 Q99 155 120 147 Q129 168 126 197 L131 263 Q134 279 129 303 L129 312 L112 313 L109 303 L105 254 L96 212 L87 253 L80 307 L77 313 L59 310 L58 302 Q57 280 62 252 L65 204 Q65 173 77 148 Z':
    denim?'M77 148 Q97 154 121 147 Q128 168 125 198 L134 310 Q121 314 106 311 L95 216 L82 309 Q68 313 54 308 L65 207 Q65 171 77 148 Z':
    'M77 148 Q97 154 120 147 Q128 165 126 195 Q130 246 140 308 Q124 317 104 310 L95 219 L83 310 Q65 315 47 306 Q57 260 63 211 Q65 173 77 148 Z';
  fabric(c,d,b,cargo||denim?'twill':'plain',52,136,190);
  c.save();c.clip(path(d));
  shape(c,'M88 160 Q83 197 83 217 Q78 263 69 309 Q82 289 85 250 Q85 221 91 198 Z','#1f1c332c');
  shape(c,'M106 163 Q111 194 113 227 L121 305 L126 311 Q119 259 117 221 Q115 186 106 163 Z','#fff0d523');
  seam(c,'M73 158 Q99 165 126 156 M97 159 L95.8 181 Q95.6 187 91.8 190',dark);
  seam(c,'M79 161 Q76 176 69 179 M115 160 Q117 174 126 177',denim?'#dcb478':dark);
  seam(c,'M67 187 Q64 240 52 303 M122 183 Q125 251 135 303',denim?'#dfbe8b':dark);
  for(const x of [81,94,114])line(c,`M${x} 150 l-1 9`,light,.85);
  if(cargo){
    for(const [x,y] of [[65,196],[112,192]]){
      fabric(c,`M${x} ${y} l14 2 l-2 22 l-14 -2 Z`,b,'twill',x,x+15);
      seam(c,`M${x} ${y} l14 2 l-2 5 l-7 1 l-6 -4 Z`,light);
    }
    line(c,'M57 302 L80 305 M109 303 L131 300',dark,2.1);
  }
  seam(c,'M47 302 Q66 311 84 304 M103 305 Q122 311 139 302',denim?'#dfbe8b':dark);c.restore();
}

function leftShoe(c,cut,b) {
  const edge=tint(b,-.56),shine=tint(b,.66);
  const closed='M58.2 305 Q64 309 72 305 L76 302 Q80.6 305 81.3 312 L80.2 319 Q65 322 52 326 Q42 328 37.3 325 Q36 321 41 318.5 L50.5 314 Z';
  const sole='M36.9 322.7 Q41.8 325.6 53.8 321.9 Q64.2 318.1 76.2 315.1 Q79.2 314.2 80.7 314.8 L81.1 319.8 Q79.8 321.1 74.8 321.8 Q63 324.1 54.8 327.3 Q45.4 330.3 38.8 328.5 Q35.2 327.4 36.1 324.6 Z';
  if(cut==='flats'||cut==='sandals'){
    const foot=gradient(c,52,314,69,323,[[0,'#db9f7f'],[.47,'#efc39f'],[1,'#c68e73']]);
    shape(c,'M58.4 304.7 Q64 309 74.7 303.8 Q74.6 308.1 78.3 310.2 Q81.6 313.1 78.6 317.2 Q71 320.1 63.2 321.2 Q54.2 324.4 46.4 324.7 Q40.3 325.2 39.9 322.4 Q39.5 319.8 43.3 318.3 Q50.4 315.4 53.1 312.8 Q56.4 310.1 58.4 304.7 Z',foot,'#a77865',.43);
    shape(c,cut==='flats'?'M34.6 326 Q43 320 52 316 L59 313 Q53 321 62 319 Q71 317 77 307 L80.7 310 L80 318.6 Q63 322 51 326.5 Q40 329 34.6 326 Z':sole,b,edge,.6);
    if(cut==='flats'){shape(c,'M72 320 L80 317 L79 325 L77 325 Z',edge);line(c,'M39 325 Q45 322 50 321',shine,.8);}
    else{
      line(c,'M40 325 Q48 327 60 322 Q70 319 79 317',tint(b,.45),.7);
      for(const [x,y] of [[48,315.8],[51,314.5],[62,310.4],[65,309.2]]){
        line(c,`M${x} ${y} q5 .1 6.8 6.4`,edge,1.8);
        line(c,`M${x} ${y-.15} q5 .1 6.8 6.4`,b,1.32);
        for(let i=0;i<6;i++)line(c,`M${x+i*1.04} ${y+i*i*.137} l.2 1.1`,shine,.43);
      }
      line(c,'M66 311 Q73.5 313 76.7 306 Q79.7 307.1 80 312.6',edge,1.4);
      shape(c,'M74 309 L76.2 306.1 L77.6 307.2 L75.6 310 Z',null,metal(c,74,306,3),.63);
      for(const [x,y] of [[42.3,320.1],[44.4,319.2],[46.2,318.6]])oval(c,x,y,.71,.35,'#ddae9d',-.4);
    }
    return;
  }
  if(cut==='boots'){
    fabric(c,'M59 288 Q69 291 80 288 L79.6 306.3 Q82 310 81 318 Q66 322 54 326 Q43 329 37.2 325 Q35.7 320.4 43 317 L54 312 Q58.7 309 58.4 303 Z',b,null,40,81,306);
    shape(c,'M67 291 Q72 292 76.6 290 L75.5 305 Q71.2 307 67.8 307 Z',tint(b,-.42));
    for(let x=68.5;x<76;x+=1.3)line(c,`M${x} 292 l-.6 12`,b,.49);
    seam(c,'M61 290 Q63 304 60 308 Q58 314 47 317',edge);
    line(c,'M75 289 L74 285 Q76 283 78 285 L78 290',edge,.9);
  }else{
    fabric(c,closed,b,cut==='runner'?'mesh':null,40,81,313);
    if(cut==='slippers'){
      shape(c,'M47 316 Q50 309 58 308 Q66 308 69 313 L61 320 Q52 318 48 321 Z',tint(b,.23),edge,.55);
      for(let n=0;n<56;n++){const x=49+(n%12)*1.28,y=315+(Math.floor(n/12)-2)*.88+(Math.sin(n*1.7)*.9);line(c,`M${x} ${y} q-.4 -1.2 1 -2`,n%3?shine:edge,.37);}
    }else if(cut==='loafers'){
      seam(c,'M44 320 Q50 316 55 316 Q62 312 68 312',shine);
      shape(c,'M53 315 L59 310 L67 312 L60 317 Z',edge);
      line(c,'M58 313 L62 314',metal(c,58,311),1);
    }else{
      shape(c,'M42 319 Q47 320 54 318 L62 315 L65 317 L56 321 L43 324 Z',tint(b,-.19),edge,.43);
      shape(c,'M65 315 L74 308 L79 309 L78 314 L68 317 Z',cut==='runner'?tint(b,-.35):tint(b,-.14));
      for(let n=0;n<4;n++){const x=53+n*2.1,y=314.4-n*1.35;oval(c,x,y,.7,.7,edge);line(c,`M${x} ${y} l5 1.9`,shine,.83);}
      seam(c,'M40 320 Q44 317 51 317.5',edge);
    }
  }
  shape(c,sole,cut==='boots'||cut==='loafers'?tint(b,-.54):tint(b,.33),edge,.6);
  seam(c,'M38.5 325.4 Q46 327.6 56 323.5 L78.5 318',cut==='boots'?b:shine);
  if(['sneakers','runner','boots'].includes(cut))for(let x=39;x<77;x+=3.4){const y=327-Math.max(0,x-48)*.235;line(c,`M${x} ${y} l1 1.25`,edge,.55);}
}
export function shoe(c,id){
  const item=itemAt(2,id),cut=item.cut||id;
  leftShoe(c,cut,item.color);c.save();c.translate(191,1);c.scale(-1,1);leftShoe(c,cut,item.color);c.restore();
}
