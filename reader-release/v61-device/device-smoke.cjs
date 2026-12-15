"use strict";
// Ordinary browser with no injected cookies, challenge bypass or UA override.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process');
const origin='https://practice-ave.claua.de';
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'ave-v61-device-smoke-'));
const child=spawn(process.env.CHROME_BIN || 'google-chrome',['--headless','--no-sandbox','--disable-dev-shm-usage','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let ws;
(async()=>{
 try{
  const portFile=path.join(profile,'DevToolsActivePort');
  for(let i=0;i<150&&!fs.existsSync(portFile);i++)await delay(100);
  const port=fs.readFileSync(portFile,'utf8').split('\n')[0];
  let target;
  for(let i=0;i<50&&!target;i++){try{target=(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page');}catch{}if(!target)await delay(200);}
  if(!target)throw Error('NO_BROWSER_PAGE');
  if(!target)throw Error('NO_BROWSER_TAB');
  ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok,bad)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',bad,{once:true});});
  let serial=0;const pending=new Map();
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);
    if(m.method==='Fetch.requestPaused'){
      const p=m.params; let allowed=false;
      try{allowed=new URL(p.request.url).origin===origin && ['GET','HEAD'].includes(p.request.method)}catch{}
      call(allowed?'Fetch.continueRequest':'Fetch.failRequest',allowed?{requestId:p.requestId}:{requestId:p.requestId,errorReason:'BlockedByClient'}).catch(()=>{});
      return;
    }const p=pending.get(m.id);if(p){pending.delete(m.id);clearTimeout(p[2]);m.error?p[1](Error('CDP_ERROR')):p[0](m.result);}});
  const call=(method,params={})=>new Promise((ok,bad)=>{const id=++serial;const timer=setTimeout(()=>{pending.delete(id);bad(Error('CDP_TIMEOUT'));},20000);pending.set(id,[ok,bad,timer]);ws.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error('BROWSER_EVAL_FAILED');return r.result.value;};
  const [version,digest,mode]=process.argv.slice(2);
  if(!['closeout','device'].includes(version)||!['current','staged'].includes(mode)||!/^[a-f0-9]{64}$/.test(digest))throw Error('BAD_SMOKE_ARGUMENTS');
  const legacy='/reader-adapter-v61-closeout.js', next='/reader-adapter-v61-device.js';
  const expected=version==='closeout'?legacy:next;
  const entry='/reader-learn-v61.php';
  await call('Page.enable');await call('Runtime.enable');
  // Fresh browser profile. Allow only normal read requests to the production origin.
  // No login, role tokens, challenge override, user sessions or write requests.
  await call('Fetch.enable',{patterns:[{urlPattern:'*'}]});
  await call('Page.navigate',{url:origin+entry});
  const ready=JSON.stringify([origin,entry,expected,version==='device']);
  const deadline=Date.now()+26000;
  let seen=false;
  while(Date.now()<deadline){
    try{
      seen=await evaluate(`(()=>{const [origin,path,script,device]=${ready};
        return location.origin===origin&&location.pathname===path&&!!document.getElementById('ave-home')&&!!document.querySelector('script[src="'+script+'"]')&&!!document.getElementById('ave-dashboard')?.hidden&&
          (!device||(document.getElementById('ave-remember-device')?.checked===false&&document.getElementById('ave-remember-days')?.value==='7'&&document.getElementById('ave-remember-days')?.disabled===true));
      })()`);
      if(seen)break;
    }catch{}
    await delay(350);
  }
  if(!seen)throw Error('ANONYMOUS_ENTRY_NOT_CONFIRMED');
  const args=JSON.stringify({entry,script:mode==='staged'?next:expected,digest,gates:mode==='staged'||version==='device'});
  const ok=await evaluate(`(async()=>{const a=${args};
    const get=path=>fetch(path,{method:'GET',cache:'no-store',redirect:'error'});
    const page=await get(a.entry);if(!page.ok||!page.headers.get('content-type')?.includes('text/html')||!page.headers.get('cache-control')?.includes('no-store'))return 'ENTRY_PROTECTION';
    const js=await get(a.script);if(!js.ok)return 'ASSET_HTTP';
    const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',await js.arrayBuffer()));
    if(Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')!==a.digest)return 'ASSET_DIGEST';
    if(a.gates){
      const api=await get('/reader-device-v61.php');
      if(api.status!==403||(await api.json()).error!=='ORIGIN_OR_METHOD_DENIED')return 'API_METHOD_GATE';
      const core=await get('/reader-core/ReaderDeviceV61.php');
      if(![403,404].includes(core.status)||/class ReaderDeviceV61|function credentialTag/.test(await core.text()))return 'CORE_HTTP_DENIAL';
    }
    return 'PASS';
  })()`);
  if(ok!=='PASS')throw Error('HTTP_CHECK_FAILED:'+ok);
  console.log('V61_DEVICE_HTTP_READ_ONLY_PASS',version,mode);
 }catch(e){console.error('V61_DEVICE_HTTP_READ_ONLY_FAIL',e.message);process.exitCode=1;}
 finally{try{ws?.close()}catch{}child.kill('SIGTERM');try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:2})}catch{}}
})().catch(()=>{process.exitCode=1;child.kill('SIGTERM');});
