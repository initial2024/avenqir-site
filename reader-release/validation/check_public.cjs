"use strict";
// Ordinary browser with no injected cookies, challenge bypass or UA override.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process');
const origin='https://practice-ave.claua.de';
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'ave-v43-public-'));
const child=spawn('google-chrome',['--headless','--no-sandbox','--disable-dev-shm-usage','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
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
  ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok,bad)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',bad,{once:true});});
  let serial=0;const pending=new Map();
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);const p=pending.get(m.id);if(p){pending.delete(m.id);clearTimeout(p[2]);m.error?p[1](Error('CDP_ERROR')):p[0](m.result);}});
  const call=(method,params={})=>new Promise((ok,bad)=>{const id=++serial;const timer=setTimeout(()=>{pending.delete(id);bad(Error('CDP_TIMEOUT'));},20000);pending.set(id,[ok,bad,timer]);ws.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error('BROWSER_EVAL_FAILED');return r.result.value;};
  await call('Page.enable');await call('Runtime.enable');
  await call('Page.navigate',{url:origin+'/ave-reader-capability-v43.php'});
  const keys=['php_8_1','pdo_mysql','program_read','deny_file','static_canary','php_canary'];
  let cap=null;const deadline=Date.now()+35000;
  while(Date.now()<deadline){
    try{cap=await evaluate("(()=>{if(location.href!=="+JSON.stringify(origin+'/ave-reader-capability-v43.php')+")return null;try{return JSON.parse(document.body.innerText)}catch{return null}})()");if(cap?.version==='ave-ftps-v43')break;}catch{}await delay(500);
  }
  if(cap?.version!=='ave-ftps-v43')throw Error('CAPABILITY_NOT_CONFIRMED');
  for(const k of keys){console.log('CAPABILITY',k,cap[k]===true?'PASS':'FAIL');}
  if(!keys.every(k=>cap[k]===true)||cap.configuration_uploaded!==false)throw Error('CAPABILITY_GATE_FAILED');
  // Confirm application endpoint is reachable before claiming deny checks.
  const check=async p=>evaluate("(async()=>{const url="+JSON.stringify(origin+p)+";const r=await fetch(url,{cache:'no-store',redirect:'manual',credentials:'same-origin'});const t=await r.text();return {status:r.status,url:r.url,redirected:r.redirected,leaked:/AVE_V43_(STATIC|PHP)_DENY_CANARY_20261130/.test(t),challenge:/slowAES|document\\.cookie\\s*=|\\/aes\\.js|checking your browser|just a moment/i.test(t),closed:t.includes('AVE Reader: configuration and authentication pending.')}})()");
  const live=await check('/reader-v43.php');
  if(live.status!==503||live.url!==origin+'/reader-v43.php'||!live.closed||live.challenge)throw Error('FRONT_DOOR_NOT_CONFIRMED');
  for(const p of ['/reader-core/deny-check.txt','/reader-core/deny-check.php','/reader-core/History.php']){
    const r=await check(p);
    console.log('HTTP_DENIAL',p,r.status,r.leaked?'LEAK':'NO_MARKER',r.challenge?'CHALLENGE':'NO_CHALLENGE');
    if(![403,404].includes(r.status)||r.url!==origin+p||r.redirected||r.leaked||r.challenge)throw Error('HTTP_DENIAL_NOT_CONFIRMED');
  }
  console.log('V43_BROWSER_PROTECTION_PASS');
 }catch(e){console.error('V43_BROWSER_PROTECTION_FAIL',e.message);process.exitCode=1;}
 finally{try{ws?.close()}catch{}child.kill('SIGTERM');}
})().catch(()=>{process.exitCode=1;child.kill('SIGTERM');});
