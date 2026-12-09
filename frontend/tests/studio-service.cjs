const {spawn}=require('node:child_process');
const {randomUUID}=require('node:crypto');
const {once}=require('node:events');
const path=require('node:path');
const {createInterface}=require('node:readline');

const serve=`
import json, os, sys, threading
from datetime import datetime, timezone
from functools import partial
from pathlib import Path
from frontend.serve import FrontHandler, FrontServer
from backend.catalog import Catalog
from backend.engine import Engine
from backend.server import make_server
from ai_engine import adapter

class TestFront(FrontServer):
    def handle_error(self, request, address):
        if not isinstance(sys.exc_info()[1], ConnectionError):
            super().handle_error(request, address)

front = TestFront(('127.0.0.1', 0), partial(FrontHandler, directory='frontend'))
base = 'http://127.0.0.1:' + str(front.server_port)
config = json.loads(Path('configs/style_slot.json').read_text(encoding='utf-8'))
engine = Engine(':memory:', config, Catalog(), clock=lambda: datetime(2026, 12, 5, 12, tzinfo=timezone.utc))
ai = adapter if os.environ.get('STUDIO_TEST_AI') == '1' else None
api = make_server(engine, port=0, admin_token=os.environ['STUDIO_TEST_TOKEN'], origins=[base], ai=ai)
threading.Thread(target=api.serve_forever, daemon=True).start()
print(json.dumps([base, 'http://127.0.0.1:' + str(api.server_port)]), flush=True)
front.serve_forever()
`;

async function startStudioService({liveModel=false,fixtureModelUrl}={}){
  const token=randomUUID();
  const modelEnv=fixtureModelUrl
    ? {DEEPSEEK_API_KEY:'studio-fixture',DEEPSEEK_BASE_URL:fixtureModelUrl,DEEPSEEK_MODEL:'studio-fixture'}
    : liveModel?{}:{DEEPSEEK_API_KEY:''};
  const child=spawn(process.env.PYTHON||'python',['-B','-u','-c',serve],{
    cwd:path.resolve(__dirname,'../..'),windowsHide:true,
    env:{...process.env,...modelEnv,STUDIO_TEST_TOKEN:token,STUDIO_TEST_AI:liveModel||fixtureModelUrl?'1':'0'},
    stdio:['ignore','pipe','inherit'],
  });
  const lines=createInterface({input:child.stdout});
  try{
    const [line]=await Promise.race([
      once(lines,'line',{signal:AbortSignal.timeout(15000)}),
      once(child,'exit').then(([code,signal])=>{throw Error('Studio test service exited: '+(code??signal));}),
    ]);
    const [base,api]=JSON.parse(line);
    return {base,api,token,close:()=>child.kill()};
  }catch(error){
    child.kill();
    throw error;
  }finally{
    lines.close();
  }
}

async function routeStudioApi(context,base,api){
  const front=new URL(base);
  const local=['localhost','127.0.0.1'].includes(front.hostname);
  const browserApi=local?front.protocol+'//'+front.hostname+':8000':front.origin;
  if(browserApi===new URL(api).origin)return;
  await context.route(url=>url.origin===browserApi&&url.pathname.startsWith('/api/'),async route=>{
    const {pathname,search}=new URL(route.request().url());
    const response=await route.fetch({url:new URL(pathname+search,api).href,maxRedirects:0});
    await route.fulfill({response});
  });
}

async function dismissAutomaticGuide(context){
  await context.addInitScript(()=>{
    if(!location.pathname.endsWith('/ai-fitting.html')||new URL(location.href).searchParams.has('embed_preview'))return;
    const dismiss=()=>document.querySelector('dialog.onboarding[open] .guide-close')?.click();
    new MutationObserver(dismiss).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['open']});
    dismiss();
  });
}

module.exports={startStudioService,routeStudioApi,dismissAutomaticGuide};
