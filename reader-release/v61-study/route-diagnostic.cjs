"use strict";
// Ordinary browser with no injected cookies, challenge bypass or UA override.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process');
const origin='https://practice-ave.claua.de';
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'ave-v61-closeout-smoke-'));
const child=spawn(process.env.CHROME_BIN || 'google-chrome',['--headless','--no-sandbox','--disable-dev-shm-usage','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const expectedPath='/reader-learn-v61.php', old='/reader-adapter-v61-study.js', current='/reader-adapter-v61-closeout.js';
const allowedPaths=new Set([expectedPath,'/aes.js',old,current,'/reader-legacy-v52.css','/reader-layout-v54.css','/reader-home-v61-mobile.css']);
const route=url=>{try{const u=new URL(url);return {sameOrigin:u.origin===origin,path:allowedPaths.has(u.pathname)?u.pathname:'other',hasQuery:!!u.search}}catch{return {sameOrigin:false,path:'unavailable',hasQuery:false}}};
const responses=[], redirects=[], failures=[], routes=new Map();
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
      const r=route(p.request.url);allowed=r.sameOrigin && r.path!=='other' && ['GET','HEAD'].includes(p.request.method);
      call(allowed?'Fetch.continueRequest':'Fetch.failRequest',allowed?{requestId:p.requestId}:{requestId:p.requestId,errorReason:'BlockedByClient'}).catch(()=>{});
      return;
    }
    if(m.method==='Network.requestWillBeSent'){
      routes.set(m.params.requestId,route(m.params.request.url));
      const r=m.params.redirectResponse;
      if(r && m.params.type==='Document')redirects.push({from:route(r.url),to:route(m.params.request.url),status:r.status});
    }
    if(m.method==='Network.responseReceived'){
      const r=m.params.response,p=route(r.url);
      if(m.params.type==='Document'||[old,current,'/aes.js'].includes(p.path))responses.push({...p,type:m.params.type,status:r.status,mime:r.mimeType,serverType:String(Object.entries(r.headers).find(([k])=>k.toLowerCase()==='server')?.[1]||'').split(/[^a-zA-Z0-9-]/)[0].slice(0,24)});
    }
    if(m.method==='Network.loadingFailed'&&m.params.type==='Document')failures.push({route:routes.get(m.params.requestId),failure:String(m.params.errorText).slice(0,60)});
    const p=pending.get(m.id);if(p){pending.delete(m.id);clearTimeout(p[2]);m.error?p[1](Error('CDP_ERROR')):p[0](m.result);}});
  const call=(method,params={})=>new Promise((ok,bad)=>{const id=++serial;const timer=setTimeout(()=>{pending.delete(id);bad(Error('CDP_TIMEOUT'));},20000);pending.set(id,[ok,bad,timer]);ws.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error('BROWSER_EVAL_FAILED');return r.result.value;};
  await call('Network.enable');await call('Page.enable');await call('Runtime.enable');
  await call('Fetch.enable',{patterns:[{urlPattern:'*'}]});
  let navigation=null;
  try{navigation=await call('Page.navigate',{url:origin+expectedPath})}catch{}
  // Ordinary browser execution only. Never follow an off-origin or unrecognized route.
  let summary=null;const until=Date.now()+18000;
  while(Date.now()<until){
    try{summary=await evaluate(`(()=>{const text=document.body?.innerText?.slice(0,4000)||'';
       const scripts=Array.from(document.scripts,s=>s.getAttribute('src'));return {
       path:location.pathname,origin:location.origin,hasQuery:!!location.search,
       app:!!document.getElementById('ave-home'),login:!!document.getElementById('ave-login'),
       dashboardHidden:document.getElementById('ave-dashboard')?.hidden===true,
       markerOld:scripts.includes('/reader-adapter-v61-study.js'),
       markerNew:scripts.includes('/reader-adapter-v61-closeout.js'),
       challenge:scripts.includes('/aes.js')||/checking your browser|just a moment|captcha|enable javascript and cookies/i.test(text),
       gateway:/gateway|service unavailable|access denied|not found|forbidden/i.test(text)
    }})()`)}catch{}
    if(summary?.app&&summary?.login)break;
    await delay(400);
  }
  const p=summary?route(summary.origin+summary.path+(summary.hasQuery?'?observed':'')):null;
  const view=summary?{...summary,...p,path:p.path}:null;
  if(view)delete view.origin;
  console.log('READER_HTTP_ROUTE_EVIDENCE',JSON.stringify({navigationError:navigation?.errorText||null,redirects:redirects.slice(0,8),responses:responses.slice(0,20),failures:failures.slice(0,8),view}));
 }catch(e){console.error('READER_HTTP_ROUTE_DIAGNOSTIC_ERROR',e.message);process.exitCode=1;}
 finally{try{ws?.close()}catch{}child.kill('SIGTERM');try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:2})}catch{}}
})().catch(()=>{process.exitCode=1;child.kill('SIGTERM');});
