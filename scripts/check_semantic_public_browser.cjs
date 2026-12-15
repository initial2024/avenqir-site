"use strict";
// Ordinary public browser only; no challenge bypass, injected cookies or UA override.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'aq-public-v154-'));
const child=spawn('google-chrome',['--headless','--no-sandbox','--disable-dev-shm-usage','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let ws;
(async()=>{
 try{
  const f=path.join(profile,'DevToolsActivePort');
  for(let i=0;i<150&&!fs.existsSync(f);i++)await delay(100);
  const port=fs.readFileSync(f,'utf8').split('\n')[0];
  let target;
  for(let i=0;i<50&&!target;i++){try{target=(await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page');}catch{}if(!target)await delay(200);}
  if(!target)throw Error('No browser page');
  ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok,bad)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',bad,{once:true});});
  let serial=0;const pending=new Map();
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p[1](Error(m.error.message)):p[0](m.result);}});
  const call=(method,params={})=>new Promise((ok,bad)=>{const id=++serial;pending.set(id,[ok,bad]);ws.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error('Page expression failed');return r.result.value;};
  const wait=async(expression,ms)=>{const deadline=Date.now()+ms;while(Date.now()<deadline){try{if(await evaluate(expression))return;}catch{}await delay(300);}throw Error('Public browser condition failed: '+expression.slice(0,130));};
  await call('Page.enable');await call('Runtime.enable');
  await call('Page.navigate',{url:'https://avenqir.bg5.net/directory.html'});
  await wait("location.origin==='https://avenqir.bg5.net'&&!!document.getElementById('atlasQuery')&&window.AVENQIR_RESEARCH_MANIFEST?.sha256==='dc1c46e99d38a4476592b83f16a80f73e2222b1aa1ce0044d97f46118bcaa0b2'&&document.getElementById('atlasSemanticPanel')?.dataset.state==='idle'",30000);
  const initial=await evaluate("(async()=>{const u=new URL('/semantic-v2/atlas-semantic-bundle-v2-dc1c46e99d38a4476592b83f.json',location.href).href;let cached=false;for(const k of await caches.keys())if(await (await caches.open(k)).match(u))cached=true;return {cached,requested:performance.getEntriesByName(u).length,hidden:document.getElementById('atlasSemanticPanel').hidden}})()");
  if(initial.cached||initial.requested||!initial.hidden)throw Error('Model downloaded before consent');
  // The ordinary search works before consent, and does not enable semantic search.
  await wait("[...document.scripts].some(s=>s.src.endsWith('/directory.js?v=154-382d0930993195f9'))&&[...document.scripts].some(s=>s.src.endsWith('/atlas-search.js?v=155'))",10000);
  for(const [q,want] of [['合并PDF','Adobe Acrobat PDF 合并'],['图片压缩','Squoosh|TinyPNG'],['二维码生成器','QRCode Monkey'],['谷歌学术','Google Scholar']]){
   await evaluate("document.getElementById('atlasQuery').value="+JSON.stringify(q)+";document.getElementById('atlasForm').requestSubmit();true");
   await wait("document.querySelector('#atlasResults .atlas-result-title')&&new RegExp("+JSON.stringify(want)+").test(document.querySelector('#atlasResults .atlas-result-title').textContent)",10000);
  }
  await evaluate(`(()=>{
   const filter=document.getElementById('atlasSourceFilter'),box=document.getElementById('atlasQuery');
   filter.value='reviewed';filter.dispatchEvent(new Event('change',{bubbles:true}));
   box.value='github';box.dispatchEvent(new Event('input',{bubbles:true}));return true;
  })()`);
  await wait(`(()=>{
   const a=[...document.querySelectorAll('#atlasResults .atlas-result-title')].slice(0,5).map(x=>x.textContent.replace(/ ↗$/,''));
   const b=[...document.querySelectorAll('#atlasSuggestions .atlas-suggest-item')].map(x=>x.firstChild.textContent);
   return b.length>0&&JSON.stringify(a)===JSON.stringify(b);
  })()`,10000);
  const passiveStill=await evaluate("document.getElementById('atlasSemanticPanel').hidden&&!performance.getEntriesByType('resource').some(r=>r.name.includes('atlas-semantic-bundle-v2-'))");
  if(!passiveStill)throw Error('Ordinary search changed opt-in mode');
  await evaluate("const f=document.getElementById('atlasSourceFilter');f.value='all';f.dispatchEvent(new Event('change',{bubbles:true}));true");
  console.log('PUBLIC_SEARCH_LEXICAL_PASS',JSON.stringify({revision:'382d0930993195f9',top1:4,filteredSuggestions:true,noWeightsBeforeConsent:true}));
  await evaluate("document.getElementById('atlasSemanticOpen').click();document.getElementById('atlasSemanticDownload').click();true");
  await wait("document.getElementById('atlasSemanticPanel')?.dataset.state==='ready'",55000);
  const cache=await evaluate("(async()=>{const u=new URL('/semantic-v2/atlas-semantic-bundle-v2-dc1c46e99d38a4476592b83f.json',location.href).href;const r=await (await caches.open('avenqir-semantic-model-v2-candidate')).match(u);if(!r)return null;const b=await r.arrayBuffer();return {bytes:b.byteLength,sha:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('')}})()");
  if(cache?.bytes!==92260||cache.sha!=='dc1c46e99d38a4476592b83f16a80f73e2222b1aa1ce0044d97f46118bcaa0b2')throw Error('Browser cache integrity failure');
  await evaluate("document.getElementById('atlasQuery').value='QR 코드 생성';document.getElementById('atlasForm').requestSubmit();true");
  await wait("[...document.querySelectorAll('#atlasResults .atlas-result-title')].some(a=>/QRCode Monkey/i.test(a.textContent))&&!!document.querySelector('#atlasResults .atlas-semantic-match')",12000);
  await wait("[...document.scripts].some(s=>s.src.includes('atlas-semantic-directory-adapter.js?v=154-382d0930993195f9'))&&document.getElementById('atlasSemanticQueryState')?.dataset.state==='hit'",12000);
  await evaluate("document.getElementById('atlasQuery').value='큐알코드 만들기';document.getElementById('atlasForm').requestSubmit();true");
  await wait("document.getElementById('atlasSemanticQueryState')?.dataset.state==='hit'&&[...document.querySelectorAll('#atlasResults .atlas-result-title')].some(a=>/QRCode Monkey/i.test(a.textContent))",12000);
  await evaluate("document.getElementById('atlasQuery').value='코드 생성';document.getElementById('atlasForm').requestSubmit();true");
  await wait("document.getElementById('atlasNoMatchDialog')?.open&&document.getElementById('atlasSemanticDialogClarification')?.hidden===false&&document.getElementById('atlasSemanticDialogQueryState')?.dataset.state==='miss'",12000);
  const choices=await evaluate("[...document.querySelectorAll('#atlasSemanticDialogClarification button')].map(b=>b.textContent)");
  if(JSON.stringify(choices)!==JSON.stringify(['QR 코드 생성','프로그래밍 자료','AI 도구']))throw Error('Public ambiguity choices differ');
  await evaluate("document.getElementById('atlasSemanticDialogClarification').querySelector('button').click();true");
  await wait("document.getElementById('atlasQuery').value==='QR 코드 생성'&&document.getElementById('atlasSemanticQueryState')?.dataset.state==='hit'&&!!document.querySelector('#atlasResults .atlas-semantic-match')",12000);
  const closed="document.getElementById('atlasSemanticPanel').hidden&&getComputedStyle(document.getElementById('atlasSemanticPanel')).display==='none'";
  if(!await evaluate(closed))throw Error('Panel remained open after semantic search');
  await evaluate("document.getElementById('atlasSemanticOpen').click();true");
  if(!await evaluate("!document.getElementById('atlasSemanticPanel').hidden"))throw Error('Manual management entry failed');
  await evaluate("document.getElementById('atlasQuery').value='GitHub';document.getElementById('atlasForm').requestSubmit();true");
  await wait(closed,5000);
  await call('Page.reload');
  await wait("document.getElementById('atlasSemanticPanel')?.dataset.state==='ready'&&"+closed,30000);
  await evaluate("document.getElementById('atlasQuery').value='QR 코드 생성';document.getElementById('atlasForm').requestSubmit();true");
  await wait("document.getElementById('atlasSemanticQueryState')?.dataset.state==='hit'&&"+closed,12000);
  // Real public results for the newly audited capability-specific intents.
  const taskProbes=[
   ['把长视频剪短','VEED|Kapwing'],
   ['我想把这张照片裁小一点','Photopea'],
   ['把照片合成PDF','iLovePDF|Smallpdf|PDF24'],
   ['想自学新知识','Khan Academy|OpenCourseWare|OpenLearn|edX|Coursera'],
   ['提高英语阅读能力','British Council|BBC Learning English'],
   ['番茄钟学习','Pomofocus'],
   ['查DNS泄漏','DNS Leak Test'],
   ['查看飞机实时位置','Flightradar24']
  ];
  for(const [q,expected] of taskProbes){
   await evaluate("document.getElementById('atlasQuery').value="+JSON.stringify(q)+";document.getElementById('atlasForm').requestSubmit();true");
   await wait("document.getElementById('atlasQuery').value==="+JSON.stringify(q)+"&&[...document.querySelectorAll('#atlasResults .atlas-result-title')].some(a=>new RegExp("+JSON.stringify(expected)+",'i').test(a.textContent))&&"+closed,12000);
   if(!await evaluate("!/Worker|Compatibility|兼容模式|相容模式/.test(document.getElementById('atlasSemanticQueryState').textContent)"))throw Error('Internal mode exposed');
  }
  console.log('PUBLIC_V154_BROWSER_PASS',JSON.stringify({consent:true,download:true,cacheBytes:cache.bytes,cacheSHA256:cache.sha,semanticQuery:true,revision:'382d0930993195f9',shortKorean:true,ambiguityChoice:true,queryState:true,manualPanelOnly:true,cachedReloadClosed:true,practicalTaskProbes:taskProbes.length,internalModeHidden:true}));
 }catch(e){console.error('PUBLIC_V154_BROWSER_FAIL',e.message);process.exitCode=1;}
 finally{try{ws?.close()}catch{}child.kill('SIGTERM');}
})().catch(e=>{console.error(e.message);process.exitCode=1;child.kill('SIGTERM');});
