#!/usr/bin/env node
'use strict';
// Run against two staged immutable builds, never a live host. Requires Playwright.
// CHROME=... node tests/browser_search_comparison.cjs BEFORE_DIR CANDIDATE_DIR
const fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright'),assert=require('node:assert/strict');
const dirs=process.argv.slice(2).map(v=>fs.realpathSync(v));
assert.equal(dirs.length,2,'Expected staged baseline and candidate');
const cases=[
 ['合并PDF','Adobe Acrobat PDF 合并'],['ＰＤＦ分割','Adobe Acrobat PDF 拆分'],['PDF压缩','Smallpdf'],
 ['图片压缩','Squoosh|TinyPNG'],['压缩照片','Squoosh|TinyPNG'],['图片格式转换','Squoosh'],
 ['二维码生成器','QRCode Monkey'],['生成二维码','QRCode Monkey'],['正则测试','regex101'],
 ['网速测试','Speedtest|FAST.com|Cloudflare Speed Test'],['谷歌学术','Google Scholar'],['谷歌地图','Google Maps'],
 ['谷歌文档','Google Docs'],['维基百科','Wikipedia'],['牛津词典',"Oxford Learner's Dictionaries"],['剑桥词典','Cambridge Dictionary']
];
const controls=[
 ['github','GitHub'],['github docs','GitHub Docs'],['githbu','GitHub'],['zgzw','中国知网'],['百度地图','百度地图'],
 ['googlescholar','Google Scholar'],['Google Scholar','Google Scholar'],['pdf 合并','Adobe Acrobat PDF 合并'],
 ['图片 压缩','Squoosh|TinyPNG'],['盲打','TypingClub'],['color palette','Adobe Color'],['qr','QRCode Monkey'],
 ['ip','IP.SB|IPinfo|IP.FS.KG · IP 查询'],['IP.SB','IP.SB'],['dns','Google Public DNS|DNSChecker'],['qrcode','QRCode Monkey']
];
const rejects=['不合并PDF','不要图片压缩','图片不要压缩','不生成二维码','谷歌地图片','无需网速测试','PDF拆分但不上传','qzxvkj8943miss'];
// Unchanged controls only, same sequence per build, one warmup + six measured rounds.
// Synchronous submit + results DOM update; excludes input debounce, paint and network.
const perf=['github','github docs','githbu','zgzw','百度地图','Google Scholar','图片 压缩','正则表达式','color palette','qrcode','IP.SB','盲打','speedtest','openstreetmap','中国知网','arxiv'];
async function open(browser,root,width){
 const context=await browser.newContext({viewport:{width,height:width===390?844:900},isMobile:width===390,hasTouch:width===390,locale:'zh-CN',serviceWorkers:'block'});
 const page=await context.newPage(),errors=[],downloads=[];
 page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!=='http://127.0.0.1:31088')return route.abort();
   if(url.pathname.includes('semantic-bundle'))downloads.push(url.pathname);
   if(url.pathname.endsWith('.php'))return route.fulfill({status:503,contentType:'application/json',body:'{}'});
   const file=path.resolve(root,'.'+url.pathname);
   if(!file.startsWith(root+path.sep)||!/\.(js|html|json|css|svg|png|webmanifest|woff2|ico)$/.test(file)||!fs.existsSync(file))return route.fulfill({status:404,body:''});
   return route.fulfill({path:file});
 });
 await page.goto('http://127.0.0.1:31088/directory.html');
 await page.waitForFunction(()=>document.querySelector('#atlasResults article')&&document.querySelector('#atlasLiveCount')?.textContent.includes('1342'));
 await page.waitForLoadState('networkidle');
 return {page,context,errors,downloads,ms:[]};
}
function submitQueries(queries){
 const $=id=>document.getElementById(id);
 return queries.map(query=>{
  if($('atlasNoMatchDialog')?.open)$('atlasNoMatchDialog').close();
  $('atlasQuery').value=query;
  const t=performance.now();
  $('atlasForm').requestSubmit();
  const ms=performance.now()-t;
  const names=Array.from(document.querySelectorAll('#atlasResults .atlas-result-title'),a=>a.textContent.replace(/ ↗$/,''));
  const total=Number($('atlasSummary').textContent.match(/\d+/)[0]);
  if(!total&&$('atlasNoMatchDialog')?.open)$('atlasNoMatchDialog').close();
  return {query,total,names,ms};
 });
}
async function assess(tab){
 const {page}=tab;
 const qs=[...cases,...controls].map(([q])=>q).concat(rejects);
 const all=await page.evaluate(submitQueries,qs);
 const grade=(set,offset)=>set.map(([q,want],i)=>{
   const row=all[offset+i],names=row.names;
   const rank=names.findIndex(n=>want.split('|').includes(n))+1;
   return {q,want,rank:rank||null,top:names.slice(0,5),count:row.total};
 });
 const targets=grade(cases,0),control=grade(controls,cases.length);
 const abstentions=all.slice(cases.length+controls.length).map(({query,total})=>[query,total]);
 const ip=all.find(r=>r.query==='ip');
 return {top5:targets.filter(r=>r.rank&&r.rank<=5).length,top1:targets.filter(r=>r.rank===1).length,
  controlsTop5:control.filter(r=>r.rank&&r.rank<=5).length,rejected:abstentions.filter(r=>r[1]===0).length,
  ipCount:ip.total,ipNames:ip.names,targets,control,abstentions};
}
async function filters(tab){
 const {page}=tab;
 await page.evaluate(()=>{
  localStorage.setItem('avenqir.link-atlas.favorites.v8',JSON.stringify(['https://docs.github.com/en']));
  sessionStorage.setItem('avenqir.atlas.session-opens.v90',JSON.stringify(['https://docs.github.com/en']));
 });
 await page.goto('http://127.0.0.1:31088/directory.html');
 await page.waitForLoadState('networkidle');
 const click=id=>page.evaluate(id=>document.getElementById(id).click(),id);
 const change=(id,value)=>page.evaluate(([id,value])=>{const x=document.getElementById(id);x.value=value;x.dispatchEvent(new Event('change',{bubbles:true}));},[id,value]);
 const state=()=>page.evaluate(()=>({
  shown:[...document.querySelectorAll('#atlasResults .atlas-result-title')].slice(0,5).map(a=>a.textContent.replace(/ ↗$/,'')),
  suggest:[...document.querySelectorAll('#atlasSuggestions .atlas-suggest-item')].map(a=>a.firstChild.textContent)
 }));
 async function type(){
  await page.locator('#atlasQuery').fill('github');
  await page.waitForFunction(()=>new URL(location.href).searchParams.get('q')==='github');
  await page.waitForTimeout(125);
  return state();
 }
 await click('atlasSaved');
 const saved=await type();
 await click('atlasAll');await change('atlasSourceFilter','pending');
 const changed=await state();
 await click('atlasClear');
 const pending=await type();
 await change('atlasSourceFilter','reviewed');
 const reranked=await state();
 await click('atlasClear');await change('atlasSourceFilter','reviewed');
 const reviewed=await type();
 await click('atlasClear');await change('atlasSourceFilter','all');await change('atlasSort','recent');
 const recent=await type();
 await page.locator('#atlasQuery').press('Escape');await change('atlasSort','relevance');
 const escape=await state();
 const region=await page.evaluate(()=>{
  const $=id=>document.getElementById(id),toggle=$('atlasRegionToggle'),select=$('atlasRegionSelect');
  const defaultOff=!toggle.checked;
  toggle.click();
  const jp=Array.from(select.options).find(o=>o.value.toUpperCase()==='JP');
  select.value=jp?.value||select.options[1].value;select.dispatchEvent(new Event('change'));
  const value=select.value,links=$('atlasRegionCards').querySelectorAll('a').length;
  $('atlasRegionClear').click();
  return {defaultOff,value,links,cleared:!toggle.checked};
 });
 return {saved,changed,pending,reranked,reviewed,recent,escape,region};
}
async function main(){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME||undefined,args:['--disable-background-networking','--disable-dev-shm-usage']});
 const result={chromium:browser.version(),catalog:1342,method:'staged synchronous requestSubmit + results DOM update; no model, network, paint or input debounce',perf,widths:{}};
 try{
  for(const width of [390,1366]){
   const tabs=[];
   for(const root of dirs)tabs.push(await open(browser,root,width));
   for(let i=0;i<tabs.length;i++){
    const tab=tabs[i];
    tab.cold=(await tab.page.evaluate(submitQueries,['github']))[0].ms;
    tab.quality=await assess(tab);
   }
   let sameCount=0;
   for(let run=0;run<7;run++){
    const rows=[];
    for(const id of run%2?[1,0]:[0,1]){
     const tab=tabs[id];
     rows[id]=await tab.page.evaluate(submitQueries,perf);
     if(run)tab.ms.push(...rows[id].map(r=>r.ms));
    }
    sameCount=rows[0].filter((r,i)=>r.total===rows[1][i].total&&JSON.stringify(r.names)===JSON.stringify(rows[1][i].names)).length;
   }
   result.widths[width]={identicalPerfLists:sameCount};
   for(let i=0;i<tabs.length;i++){
    const tab=tabs[i],sorted=tab.ms.slice().sort((a,b)=>a-b),p=f=>+sorted[Math.ceil(f*sorted.length)-1].toFixed(2);
    const latency={n:sorted.length,singleColdGitHubMs:+tab.cold.toFixed(2),p50:p(.50),p95:p(.95)};
    const ui=await filters(tab);
    result.widths[width][i?'after':'before']={latency,ui,quality:tab.quality,errors:tab.errors,modelRequests:tab.downloads.length};
    await tab.context.close();
   }
  }
 }finally{await browser.close();}
 console.log(JSON.stringify(result,null,2));
 for(const {before,after,identicalPerfLists} of Object.values(result.widths)){
  assert.equal(identicalPerfLists,perf.length);
  for(const tab of [before,after]){
   assert.deepEqual(tab.errors,[]);
   assert.equal(tab.modelRequests,0);
  }
  assert.equal(after.quality.top5,cases.length);
  assert.equal(after.quality.controlsTop5,controls.length);
  assert.equal(after.quality.rejected,rejects.length);
  assert(!after.quality.ipNames.some(n=>/wikipedia|ezyzip/i.test(n)));
  assert.deepEqual(after.ui.saved.shown,['GitHub Docs']);
  assert.equal(after.ui.recent.shown[0],'GitHub Docs');
  for(const k of ['saved','pending','reranked','reviewed','recent'])assert.deepEqual(after.ui[k].suggest,after.ui[k].shown);
  assert.deepEqual(after.ui.changed.suggest,[]); // clicking outside dismisses the suggestions
  assert.deepEqual(after.ui.escape.suggest,[]);
  assert(after.ui.region.defaultOff&&after.ui.region.links>0&&after.ui.region.cleared);
 }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
