<?php
declare(strict_types=1);
ini_set('display_errors','0');
if(!in_array($_SERVER['HTTPS']??'', ['on','1'],true)||strtolower($_SERVER['HTTP_HOST']??'')!=='practice-ave.claua.de'){http_response_code(403);exit;}
$nonce=base64_encode(random_bytes(18));
header('Cache-Control: no-store, private');
header('X-Robots-Tag: noindex, nofollow');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; connect-src 'self'; script-src 'nonce-".$nonce."'; style-src 'nonce-".$nonce."'");
header('Content-Type: text/html; charset=utf-8');
?><!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>AVE 阅读器 · API 诊断</title>
<style nonce="<?=htmlspecialchars($nonce,ENT_QUOTES,'UTF-8')?>">
:root{font-family:system-ui,-apple-system,sans-serif;color-scheme:light dark}
body{max-width:680px;margin:auto;padding:24px 16px;line-height:1.65}main{border:1px solid #8886;padding:22px;border-radius:18px}
button{display:block;width:100%;padding:12px;border:0;border-radius:10px;background:#2463e6;color:#fff;font:inherit}li{margin:10px 0}
a{color:inherit;text-decoration:underline}code{font-family:ui-monospace,monospace;font-size:.9em}
</style></head><body><main><h1>AVE 英语一 · API 诊断</h1>
<p>仅测试匿名请求，不上传令牌、不修改数据库、不清除主机验证 Cookie。</p>
<button id="start" type="button">开始检测</button><p id="status" role="status">尚未执行。</p>
<ol id="rows" aria-live="polite"></ol>
<p>若检测未通过，可以复制下方诊断代码发给助手；不要发送访问令牌、Cookies 或请求内容。</p>
<button id="copy" type="button" disabled>复制不含隐私的诊断代码</button>
<p><a href="/reader-v47.php">返回修复版阅读器</a> · <a href="/reader-check-v45.php">原站内自检</a></p>
</main>
<script nonce="<?=htmlspecialchars($nonce,ENT_QUOTES,'UTF-8')?>">
"use strict";
const output=[],list=document.getElementById('rows'),status=document.getElementById('status'),copy=document.getElementById('copy'),start=document.getElementById('start');
function row(name,code){const li=document.createElement('li');li.textContent=name+'：'+code;list.appendChild(li);output.push(name.replace(/[^A-Za-z0-9_-]/g,'_')+'='+code);}
async function check(name,path,method){
 try{
  const response=await fetch(path,{
   method,headers:method==='POST'?{'Content-Type':'application/json'}:{},
   body:method==='POST'?JSON.stringify({op:'whoami',data:{}}):undefined,
   credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)
  });
  const type=(response.headers.get('content-type')||'').toLowerCase();
  const text=(await response.text()).slice(0,4096);
  let code='HTTP_'+response.status+'_'+(type.includes('json')?'JSON':type.includes('html')?'HTML':'OTHER');
  if(type.includes('json')){
    try{const obj=JSON.parse(text);
      if(obj?.probe==='reader-v47'&&obj.ok===true)code+='_PROBE_OK';
      else if(obj?.error==='AUTH_REQUIRED'&&response.status===401)code+='_AUTH_DENIED_OK';
      else if(typeof obj?.error==='string')code+='_API_ERROR';
      else code+='_JSON_UNEXPECTED';
    }catch{code+='_JSON_INVALID';}
  }else if(/<html|<!doctype/i.test(text))code+='_HTML_INTERSTITIAL';
  row(name,code);
 }catch(e){
   const m=String(e?.name||'UNKNOWN');
   row(name,m==='AbortError'||m==='TimeoutError'?'TIMEOUT':'FETCH_FAILED');
 }
}
start.addEventListener('click',async()=>{
 start.disabled=true;copy.disabled=true;output.length=0;list.replaceChildren();status.textContent='正在进行匿名检查…';
 try{
  await check('PROBE_GET','/reader-probe-v47.php','GET');
  await check('PROBE_POST','/reader-probe-v47.php','POST');
  await check('API_POST','/reader-api-v44.php','POST');
  status.textContent='已完成。若 PROBE_GET/POST 均返回 JSON_PROBE_OK，且 API_POST 返回 HTTP_401_JSON_AUTH_DENIED_OK，则主机基础连通正常。';
  copy.disabled=false;
 }finally{start.disabled=false;}
});
copy.addEventListener('click',()=>{navigator.clipboard?.writeText(output.join('\n')).then(()=>{status.textContent='诊断代码已复制，无令牌与 Cookie。'},()=>{status.textContent='复制不可用，请手动抄录三行检查结果。'});});
</script></body></html>
