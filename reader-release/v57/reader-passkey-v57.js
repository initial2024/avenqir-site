'use strict';
(()=>{
 const $=id=>document.getElementById(id), status=$('status'),a=$('prepare'),b=$('verify');
 let prepared=null,until=0;
 const dec=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
 const enc=x=>btoa(String.fromCharCode(...new Uint8Array(x))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 async function call(action,data={}){
  const r=await fetch('/reader-passkey-v57.php',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':$('pk-panel').dataset.csrf},body:JSON.stringify({action,...data}),credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!/application\/json/i.test(r.headers.get('content-type')||''))throw Error('HOST_NON_JSON');
  const j=await r.json();if(!r.ok||j.ok!==true)throw Error(j.stage||'REQUEST');return j;
 }
 if(!window.isSecureContext||!window.PublicKeyCredential||!navigator.credentials){a.disabled=true;status.textContent='此浏览器不支持系统通行密钥，请使用系统浏览器或返回令牌登录。';return}
 a.onclick=async()=>{a.disabled=true;b.disabled=true;prepared=null;try{
  const j=await call('begin');const p=j.options.publicKey;p.challenge=dec(p.challenge);p.allowCredentials=p.allowCredentials.map(c=>({...c,id:dec(c.id)}));
  if(p.rpId!=='avenqir.bg5.net')throw Error('RP_INVALID');
  prepared={publicKey:p};until=Date.now()+90000;b.disabled=false;status.textContent='请在90秒内点击系统验证。';
 }catch(e){status.textContent='准备失败：'+String(e.message).slice(0,80)}finally{a.disabled=false}};
 b.onclick=async()=>{if(!prepared||Date.now()>=until){prepared=null;b.disabled=true;status.textContent='验证已过期，请重新准备。';return}const options=prepared;prepared=null;a.disabled=true;b.disabled=true;try{
  const c=await navigator.credentials.get(options);if(!c||c.type!=='public-key')throw Error('CREDENTIAL_INVALID');
  const r=c.response,body={id:enc(c.rawId),clientDataJSON:enc(r.clientDataJSON),authenticatorData:enc(r.authenticatorData),signature:enc(r.signature)};if(r.userHandle)body.userHandle=enc(r.userHandle);
  const j=await call('finish',body);if(!/^[A-Za-z0-9_-]+\.[a-f0-9]{64}$/.test(j.grant))throw Error('GRANT_INVALID');
  location.replace('https://practice-ave.claua.de/reader-learn-v57.php#ave-grant='+encodeURIComponent(j.grant));
 }catch(e){status.textContent='认证未完成：'+String(e.name==='NotAllowedError'?'已取消或超时':e.message).slice(0,90)+'；可重新准备或使用令牌。';a.disabled=false}};
})();
