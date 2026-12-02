import {ellipsoid, tube, loft} from './mesh.js';
import {solid} from './turntable-renderer.js';

function shaded(material,amount){
  return {...material,rgb:material.rgb.map(c=>Math.max(0,Math.min(255,c+amount)))};
}
function pointOnFront(x,y,extra=0){
  const radius=y<112?24:23;
  const depth=(y<90?10+(y-80)*.35:15.5)+Math.max(0,y-145)*.12;
  return [x,y,depth*Math.sqrt(Math.max(.18,1-((x-97.5)/radius)**2))+extra];
}
function panel(material,points){
  const n=points.length,vertices=new Float32Array(points.flatMap(p=>[...p,0,0,1]));
  const indices=new Uint16Array(Array.from({length:n-2},(_,i)=>[0,i+1,i+2]).flat());
  return {material,vertices,indices};
}

export function tailor(items,m){
  const [top,lower]=items,[shirt,pants]=m;
  const cut=top.cut||top.id,bot=lower.cut||lower.id;
  const upper=[],bottom=[],edge=shaded(shirt,-13),stitch=shaded(shirt,16);
  const curved=(mat,points,r)=>tube(mat,points.map(([x,y,z])=>pointOnFront(x,y,z??.6)),r);
  if(['shirt','coat','cardigan','polo'].includes(cut)){
    const lapel=cut==='coat'||cut==='shirt';
    const end=cut==='coat'?208:cut==='polo'?99:151;
    const collar=lapel?[[97.5,80],[87,77],[80,84],[89,100],[94,92]]:[[97.5,84],[89,77],[86,81],[89,94]];
    for(const sign of [-1,1]){
      const points=collar.map(([x,y])=>pointOnFront(97.5+sign*(x-97.5),y,1.25));
      upper.push(panel(shaded(shirt,7),points),tube(edge,points,.4));
    }
    upper.push(curved(edge,Array.from({length:17},(_,i)=>[97.5,88+(end-88)*i/16,1]),.63));
    const button={...solid(cut==='cardigan'?'#a48563':cut==='coat'?'#805c55':'#c6c5ba'),cut:'button'};
    for(let y=97;y<end;y+=cut==='coat'?16:10){
      const depth=y>156?18+(y-156)*.088:pointOnFront(99,y,1.15)[2];
      upper.push(ellipsoid(button,99,y,depth,1.15,1.1,.58,12));
    }
  }else if(['jacket','puffer'].includes(cut)){
    upper.push(curved(edge,Array.from({length:18},(_,i)=>[98,82+4*i,1.35]),.62));
    upper.push(ellipsoid({...solid('#a19a88'),cut:'metal'},98,100,17.4,.75,2,.46,10));
    for(const sign of [-1,1])upper.push(curved(stitch,[[98+sign*13,130,1],[98+sign*17,137,1],[98+sign*19,142,1]],.54));
  }else{
    upper.push(curved(edge,[[86,79,1],[90,84,1],[95,87,1],[101,87,1],[106,84,1],[110,79,1]],.65));
  }
  if(cut==='hoodie'){
    upper.push(panel(edge,[[83,136],[112,136],[117,148],[79,148]].map(([x,y])=>pointOnFront(x,y,1.1))));
    for(const x of [93,102])upper.push(curved(stitch,[[x,83,2],[x+.8,90,1.2],[x+.6,103,1]],.5));
  }
  if(cut==='coat'){
    const belt=loft(edge,[[137,97.5,24.9,16.8],[141,97.5,25.3,17.5],[145,97.5,25.5,17.8]],{segments:40,arc:[0,Math.PI*2]});
    upper.push(belt,panel(edge,[[102,141,18],[108,142,19],[113,165,20],[109,169,20.4]]));
  }
  if(bot!=='skirt'){
    const seam=shaded(pants,-13);
    for(const sign of [-1,1]){
      const x=97.5+sign*13.4;
      bottom.push(tube(seam,[[x+sign*9,161,11],[x+sign*7,167,13],[x+sign*3,171,15]],.45));
      if(['cargo','denim'].includes(bot)){
        const y=bot==='cargo'?187:172;
        const pocket=[[x-5,y,-16],[x+6,y,-17],[x+6,y+9,-16],[x,y+12,-16],[x-5,y+9,-16]];
        bottom.push(panel(shaded(pants,7),pocket.slice().reverse()),tube(seam,[...pocket,pocket[0]],.35));
      }
    }
  }
  return [upper,bottom,[]];
}
