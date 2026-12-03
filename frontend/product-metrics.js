import {request} from './client.js';

// Session-local retries retain the event ID across navigation. Telemetry never blocks play.
export function createMetrics(root=document){
  const queueKey='style-slot.events.v1', sessionKey='style-slot.metrics-session.v1';
  let session=crypto.randomUUID(), pending=[], scope=null, timer, sending=false;
  try{
    session=sessionStorage.getItem(sessionKey)||session;sessionStorage.setItem(sessionKey,session);
    pending=JSON.parse(sessionStorage.getItem(queueKey)||'[]');
    if(!Array.isArray(pending))pending=[];
  }catch{pending=[];}
  const seen=new Set(), observed=new Map();
  const persist=()=>{try{sessionStorage.setItem(queueKey,JSON.stringify(pending));}catch{}};
  function schedule(delay){if(!timer)timer=setTimeout(()=>{timer=null;flush();},delay);}
  async function flush(){
    if(sending||!pending.length)return;
    const first=pending[0];
    const batch=pending.filter(e=>e.activity===first.activity&&e.version===first.version).slice(0,40);
    const ids=new Set(batch.map(e=>e.event.id));
    sending=true;let delay=100;
    try{
      await request('/api/game/product-events',{activity_id:first.activity,version:first.version,session_id:session,events:batch.map(e=>e.event)},{keepalive:true});
      pending=pending.filter(e=>!ids.has(e.event.id));
    }catch(e){
      if(e.status===400||e.status===404)pending=pending.filter(entry=>!ids.has(entry.event.id));
      else delay=4000;
    }finally{sending=false;persist();if(pending.length)schedule(delay);}
  }
  function track(kind,subject,look){
    if(!scope||!subject)return;
    if(kind==='save_look' ? !scope.looks?.has(subject) : !scope.products.has(subject))return;
    const event={id:crypto.randomUUID(),kind,subject};
    if(look&&scope.looks?.has(look))event.look_id=look;
    pending.push({activity:scope.activity,version:scope.version,event});pending=pending.slice(-350);persist();schedule(120);
  }
  function impression(el){
    if(!scope||document.hidden||!el.isConnected||el.closest('.rolling,.shuffling'))return;
    const id=el.dataset.productId, key=JSON.stringify([scope.activity,scope.version,id]);
    if(scope.products.has(id)&&!seen.has(key)){seen.add(key);track('impression',id,el.dataset.lookId);}
  }
  const observer=new IntersectionObserver(rows=>{
    for(const row of rows){if(row.isIntersecting&&row.intersectionRatio>=.5)impression(row.target);}
  },{threshold:[.5]});
  function scan(){
    const cards=scope?new Set(root.querySelectorAll('[data-product-id]')):new Set();
    for(const el of observed.keys())if(!cards.has(el)||observed.get(el)!==el.dataset.productId){
      observer.unobserve(el);observed.delete(el);
    }
    for(const el of cards)if(!observed.has(el)){
      observer.observe(el);observed.set(el,el.dataset.productId);
    }
  }
  new MutationObserver(scan).observe(root===document?document.body:root,{childList:true,subtree:true,attributes:true,attributeFilter:['data-product-id']});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){flush();}else{observer.disconnect();observed.clear();scan();}});
  window.addEventListener('pagehide',flush);
  if(pending.length)schedule(150);
  return {track,context(activity,version,products,looks){
    if(scope?.activity===activity&&scope.version===version)return;
    scope={activity,version,products:new Set(products),looks:new Set(looks||[])};
    observer.disconnect();observed.clear();scan();
  }};
}
