<?php
declare(strict_types=1);
ini_set('display_errors','0');
if(!in_array($_SERVER['HTTPS']??'', ['on','1'],true)||strtolower($_SERVER['HTTP_HOST']??'')!=='practice-ave.claua.de'){http_response_code(403);exit;}
$nonce=base64_encode(random_bytes(18));
header('Cache-Control: no-store, private');
header('Pragma: no-cache');
header('X-Robots-Tag: noindex, nofollow');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; connect-src 'self'; script-src 'nonce-".$nonce."'; style-src 'nonce-".$nonce."'");
header('Content-Type: text/html; charset=utf-8');
?><!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>AVE 阅读器 · 登录和数据库自检</title>
<style nonce="<?=htmlspecialchars($nonce,ENT_QUOTES,'UTF-8')?>">
:root{color-scheme:light dark;font-family:system-ui,-apple-system,sans-serif}
body{max-width:650px;margin:auto;padding:28px 18px;line-height:1.65}
main{border:1px solid #8885;padding:22px;border-radius:18px}
h1{font-size:1.45rem}label{display:block;margin:12px 0 6px}input{width:100%;box-sizing:border-box;padding:12px;border:1px solid #9998;border-radius:8px;font:inherit}
button{margin:13px 0;padding:11px 17px;border:0;border-radius:10px;background:#2563eb;color:#fff;font:inherit}
button:disabled{opacity:.5}li{margin:8px 0}small{opacity:.8}
a{color:inherit;text-decoration:underline}
</style></head><body><main>
<h1>AVE 英语一 · 站内自检</h1>
<p>本页只读取账号和数据库状态，不交卷、不修改学习记录、不触发自动发卷。</p>
<label for="token">粘贴初始化后保存的 learner 令牌（64位十六进制）</label>
<input id="token" type="password" minlength="64" maxlength="64" autocomplete="off" spellcheck="false">
<button id="run" type="button">执行安全检查</button>
<p id="message" role="status">尚未检查。</p><ol id="results" aria-live="polite"></ol>
<p><small>令牌仅用于当前页面的请求，不写入浏览器本地存储或地址栏。不要截图或分享令牌。</small></p>
<p><a href="/reader-v44.php">返回阅读器</a></p>
</main>
<script nonce="<?=htmlspecialchars($nonce,ENT_QUOTES,'UTF-8')?>">
"use strict";
const $=s=>document.getElementById(s);
const out=$("results");
const add=(ok,msg)=>{const li=document.createElement("li");li.textContent=(ok?"✅ ":"❌ ")+msg;out.append(li);};
async function request(op,token){
  const headers={"Content-Type":"application/json"};
  if(token)headers.Authorization="Bearer "+token;
  const response=await fetch("/reader-api-v44.php",{method:"POST",headers,body:JSON.stringify({op,data:{}}),credentials:"omit",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(20000)});
  if(!(response.headers.get("content-type")||"").includes("application/json"))throw Error("主机没有返回 API JSON（可能是验证页面或连接异常）");
  const body=await response.json();
  return {status:response.status,body};
}
$("run").addEventListener("click",async()=>{
 const field=$("token"),btn=$("run"),value=field.value.trim();
 field.value="";out.replaceChildren();
 if(!/^[a-f0-9]{64}$/.test(value)){$("message").textContent="令牌格式不正确，应为64位小写十六进制。";return;}
 btn.disabled=true;$("message").textContent="正在只读核验…";
 try{
  const denied=await request("whoami",null);
  const anon=denied.status===401&&denied.body?.error==="AUTH_REQUIRED";
  add(anon,"未授权请求被拒绝");
  if(!anon)throw Error("未授权访问未通过安全检查");
  const identity=await request("whoami",value);
  const authenticated=identity.status===200&&identity.body?.ok===true&&identity.body?.data?.role==="learner";
  add(authenticated,"learner 身份认证");
  if(!authenticated)throw Error("身份认证失败；请确认使用 learner 令牌");
  const state=await request("status",value);
  const db=state.status===200&&state.body?.ok===true&&typeof state.body?.data?.history_verified==="boolean";
  add(db,"MySQL 数据库读取");
  if(!db)throw Error("数据库状态读取失败");
  const d=state.body.data,hold=!d.history_verified&&d.decision?.action==="HOLD"&&d.decision?.reason==="AUTHORITATIVE_HISTORY_UNVERIFIED";
  add(hold,hold?"历史记录尚未核验，正式发卷已锁定":"历史状态已变更，需要复核自动发卷门禁");
  const empty=d.inventory&&["L3","L4","L5"].every(k=>Number.isInteger(d.inventory[k])&&d.inventory[k]>=0);
  add(empty,"题库数量结构有效");
  $("message").textContent=anon&&authenticated&&db&&hold&&empty?"五项检查全部通过。可以继续准备历史数据核验。":"检查未全部通过，请保留显示的错误文字。";
 }catch(e){$("message").textContent="检查停止："+String(e?.message||"未知错误").slice(0,140);}
 finally{btn.disabled=false;}
});
</script></body></html>
