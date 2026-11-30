<?php
declare(strict_types=1);
ini_set('display_errors','0');
if(strtolower($_SERVER['HTTP_HOST']??'')!=='practice-ave.claua.de'||!in_array($_SERVER['HTTPS']??'',['on','1'],true)){http_response_code(403);exit;}
$nonce=base64_encode(random_bytes(18));
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store, private');
header('X-Robots-Tag: noindex, nofollow');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; connect-src 'self'; script-src 'nonce-".$nonce."'; style-src 'nonce-".$nonce."'");
?><!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AVE V4.8 身份认证诊断</title>
<style nonce="<?=htmlspecialchars($nonce,ENT_QUOTES,'UTF-8')?>">
:root{font-family:system-ui,-apple-system,sans-serif;color-scheme:light dark}body{max-width:650px;margin:0 auto;padding:24px 16px;line-height:1.65}
main{border:1px solid #9996;border-radius:18px;padding:20px}h1{font-size:1.4rem}button,input{font:inherit;border-radius:9px;padding:12px;box-sizing:border-box}
button{background:#2563eb;color:#fff;border:0;margin:10px 0;width:100%}input{width:100%;border:1px solid #9998}
button:disabled{opacity:.5}li{margin:7px 0}small{opacity:.8}a{color:inherit}
</style></head><body><main><h1>AVE Reader · V4.8 身份认证诊断</h1>
<p>第一项仅发送全零测试令牌，不会使用你的私人令牌；第二项由你在手机上自行输入完整 learner 令牌。</p>
<button id="transport">① 检查 HTTP 请求头转发（无需令牌）</button>
<label for="token">② 完整 learner 令牌（64个小写十六进制字符）</label>
<input id="token" type="password" maxlength="64" autocomplete="off" spellcheck="false">
<button id="login">验证 learner 登录（只读）</button>
<p id="status" role="status">尚未测试。</p>
<ol id="results" aria-live="polite"></ol>
<button id="copy" disabled>复制匿名诊断摘要</button>
<p><small>不会保存令牌到本地存储、URL 或 GitHub。复制诊断摘要不会包含令牌。</small></p>
<p><a href="/reader-v48.php">返回 V4.8 阅读器</a></p></main>
<script nonce="<?=htmlspecialchars($nonce,ENT_QUOTES,'UTF-8')?>">
'use strict';
const $=x=>document.getElementById(x),out=[];
function add(name,code){out.push(name+'='+code);const li=document.createElement('li');li.textContent=name+'：'+code;$('results').appendChild(li);$('copy').disabled=false;}
async function req(path,token){
 const hdr={'Content-Type':'application/json','Authorization':'Bearer '+(token||'0'.repeat(64)),'X-Ave-Reader-Authorization':'Bearer '+(token||'0'.repeat(64))};
 const r=await fetch(path,{method:'POST',headers:hdr,body:JSON.stringify({op:'whoami',data:{}}),
   cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(16000)});
 const type=(r.headers.get('content-type')||'').toLowerCase();
 if(!type.includes('json'))return {code:'NON_JSON_HTTP_'+r.status};
 let body;try{body=await r.json()}catch{return {code:'INVALID_JSON_HTTP_'+r.status}}
 return {code:'HTTP_'+r.status,data:body};
}
$('transport').onclick=async()=>{
 const button=$('transport');button.disabled=true;
 try{const r=await req('/reader-auth-probe-v48.php',null);
   if(r.code!=='HTTP_200'||r.data?.probe!=='header-v48'){add('HEADER_PROBE',r.code);return;}
   add('STANDARD_HEADER',r.data.authorization_forwarded?'FORWARDED':'MISSING');
   add('REDIRECT_HEADER',r.data.redirected_authorization_forwarded?'FORWARDED':'MISSING');
   add('CUSTOM_HEADER',r.data.custom_header_forwarded?'FORWARDED':'MISSING');
   $('status').textContent=r.data.custom_header_forwarded||r.data.authorization_forwarded||r.data.redirected_authorization_forwarded?
    '至少一类认证请求头能抵达 PHP。':'三类请求头都未被确认，禁止尝试绕过主机验证。';
 }catch(e){add('HEADER_PROBE',e?.name==='TimeoutError'?'TIMEOUT':'FETCH_FAILED');}
 finally{button.disabled=false;}
};
$('login').onclick=async()=>{
 const input=$('token'),token=input.value.trim();input.value='';
 if(!/^[a-f0-9]{64}$/.test(token)){$('status').textContent='请粘贴完整64位 learner 令牌；你之前发在聊天中的短前缀不能登录。';return;}
 const button=$('login');button.disabled=true;
 try{const r=await req('/reader-api-v48.php',token);
   if(r.code==='HTTP_200'&&r.data?.ok===true&&r.data?.data?.role==='learner'){
     add('LEARNER_LOGIN','PASS');$('status').textContent='身份认证通过。可以返回阅读器查看学习状态。';
   }else if(r.code==='HTTP_401'&&r.data?.error==='AUTH_REQUIRED'){
     add('LEARNER_LOGIN','AUTH_REQUIRED');$('status').textContent='服务器已收到请求但没有识别当前令牌；需核对初始化时完整的 learner 凭据及主机配置。';
   }else{add('LEARNER_LOGIN',r.code+'_NOT_CONFIRMED');$('status').textContent='登录没有通过，请只提供诊断摘要，不要提供令牌。';}
 }catch(e){add('LEARNER_LOGIN',e?.name==='TimeoutError'?'TIMEOUT':'FETCH_FAILED');}
 finally{button.disabled=false;}
};
$('copy').onclick=()=>{const summary=out.join('\n');navigator.clipboard?.writeText(summary).then(()=>{$('status').textContent='已复制匿名诊断摘要。'},()=>{$('status').textContent='无法自动复制，请手动抄录结果。'});};
</script></body></html>
