import {createDraftViewer} from './fashion-3d.js';

const canvas=document.getElementById('draft-model'),status=document.getElementById('draft-status');
const sample=document.getElementById('sample'),file=document.getElementById('file');
let viewer,angle=.55,start,version=0;
async function preview(url){
  const revision=++version;
  sample.disabled=file.disabled=true;status.hidden=false;status.textContent='Loading draft…';
  try{
    viewer||=createDraftViewer(canvas);
    await viewer.load(url);
    if(revision!==version)return;
    viewer.draw(angle);canvas.dataset.rendered='true';status.hidden=true;
  }catch{status.textContent='The file could not be displayed. Check the GLB and WebGL 2 support.';}
  finally{sample.disabled=file.disabled=false;}
}
sample.onclick=()=>preview('./assets/drafts/C028-study.glb');
file.onchange=async()=>{
  if(!file.files.length)return;
  const url=URL.createObjectURL(file.files[0]);
  try{await preview(url);}finally{URL.revokeObjectURL(url);}
};
const draw=()=>viewer?.draw(angle);
new ResizeObserver(draw).observe(canvas);
canvas.addEventListener('pointerdown',e=>{
  start={x:e.clientX,angle};canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove',e=>{
  if(start){angle=start.angle+(e.clientX-start.x)*.014;draw();}
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{start=null;});
canvas.addEventListener('keydown',e=>{
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();angle+=e.key==='ArrowLeft'?-.2:.2;draw();}
});
