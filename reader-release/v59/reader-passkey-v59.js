'use strict';
(()=>{
 const $=id=>document.getElementById(id),status=$('status'),a=$('prepare'),b=$('verify'),route=$('route');
 let bridge=null,nativeAvailable=false,webAvailable=false;
 const useNative=()=>nativeAvailable&&(!webAvailable||route.value==='native');
 let prepared=null,until=0,pending=null,busy=false;
 const dec=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
 const enc=x=>btoa(String.fromCharCode(...new Uint8Array(x))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 function controls(){a.disabled=busy||!(webAvailable||nativeAvailable);b.disabled=busy||!prepared||Date.now()>=until;route.disabled=busy;}
 const onNativeMessage=event=>{
  let msg;try{msg=JSON.parse(event.data)}catch{return}
  if(!pending||msg.id!==pending.id)return;
  const p=pending;pending=null;clearTimeout(p.timer);
  if(msg.ok===true&&msg.credential)p.resolve(msg.credential);
  else{const code=typeof msg.code==='string'&&/^(CANCELLED|UNAVAILABLE|NO_CREDENTIAL|PROVIDER|INVALID|BUSY|TIMEOUT|OTHER)$/.test(msg.code)?msg.code:'OTHER';p.reject(Error('NATIVE_'+code))}
 };
 const nativeCall=publicKey=>new Promise((resolve,reject)=>{
  if(pending){reject(Error('NATIVE_BUSY'));return}
  const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
  const timer=setTimeout(()=>{if(pending?.id===id){pending=null;reject(Error('NATIVE_TIMEOUT'))}},110000);
  pending={id,resolve,reject,timer};
  try{bridge.postMessage(JSON.stringify({id,operation:'get',options:publicKey}))}catch{clearTimeout(timer);pending=null;reject(Error('NATIVE_OTHER'))}
 });
 async function credential(raw,native){
  if(native){
   status.textContent='正在调用 Orbit 原生系统凭证…';
   const c=await nativeCall(raw.publicKey);
   if(c?.type!=='public-key'||typeof c.rawId!=='string'||!c.response)throw Error('NATIVE_INVALID');
   const r=c.response;if(!['clientDataJSON','authenticatorData','signature'].every(k=>typeof r[k]==='string'&&r[k].length>0))throw Error('NATIVE_INVALID');
   const out={id:c.rawId,clientDataJSON:r.clientDataJSON,authenticatorData:r.authenticatorData,signature:r.signature};if(r.userHandle)out.userHandle=r.userHandle;return out;
  }
  status.textContent='正在调用标准 WebAuthn…';
  const p=raw.publicKey,options={publicKey:{...p,challenge:dec(p.challenge),allowCredentials:p.allowCredentials.map(c=>({...c,id:dec(c.id)}))}};
  const c=await navigator.credentials.get(options);if(!c||c.type!=='public-key')throw Error('CREDENTIAL_INVALID');
  const r=c.response,out={id:enc(c.rawId),clientDataJSON:enc(r.clientDataJSON),authenticatorData:enc(r.authenticatorData),signature:enc(r.signature)};if(r.userHandle)out.userHandle=enc(r.userHandle);return out;
 }
 async function call(action,data={}){
  const r=await fetch('/passkey.php?reader_sso=v59',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':$('pk-panel').dataset.csrf},body:JSON.stringify({action,...data}),credentials:'same-origin',cache:'no-store',redirect:'error',...(typeof globalThis.AbortSignal?.timeout==='function'?{signal:AbortSignal.timeout(20000)}:{})});
  if(!/application\/json/i.test(r.headers.get('content-type')||''))throw Error('HOST_NON_JSON');
  const j=await r.json();if(!r.ok||j.ok!==true)throw Error(j.stage||'REQUEST');return j;
 }
 function detect(announce=true){
  if(busy)return;
  const secure=window.isSecureContext===true, candidate=window.OrbitAvenqirPasskey;
  nativeAvailable=secure&&!!candidate&&typeof candidate.postMessage==='function';
  webAvailable=secure&&!!window.PublicKeyCredential&&typeof navigator.credentials?.get==='function';
  if(nativeAvailable){bridge=candidate;bridge.onmessage=onNativeMessage;}else bridge=null;
  $('route-label').hidden=!(nativeAvailable&&webAvailable);
  $('capabilities').textContent='认证入口：原 AVE /passkey.php · 安全环境：'+(secure?'是':'否')+' · 标准 WebAuthn：'+(webAvailable?'可用':'不可用')+' · Orbit 原生桥接：'+(nativeAvailable?'可用':'不可用');
  if(announce&&!prepared)status.textContent=nativeAvailable||webAvailable?(useNative()?'使用 Orbit 原生凭证通道。':'使用标准 WebAuthn 凭证通道。'):'尚未检测到凭证通道。可重新检测；如果仍不可用，请检查原 AVE 是否在同一浏览器进程内完成了系统认证。';
  controls();
 }
 $('recheck').onclick=()=>detect(true);
 detect(true);
 // Some embedded browser bridges arrive after DOM readiness.
 if(!nativeAvailable&&!webAvailable){
  let attempts=0;const timer=setInterval(()=>{detect(true);if(nativeAvailable||webAvailable||++attempts>=12)clearInterval(timer)},250);
 }

 route.onchange=()=>{prepared=null;controls();status.textContent='通道已切换，请重新准备验证。'};
 a.onclick=async()=>{if(busy)return;detect(false);if(!(nativeAvailable||webAvailable))return;busy=true;prepared=null;controls();try{
  const j=await call('begin'),p=j.options?.publicKey;
  if(p?.rpId!=='avenqir.bg5.net'||p.userVerification!=='required'||typeof p.challenge!=='string'||!Array.isArray(p.allowCredentials)||p.allowCredentials.length===0)throw Error('OPTIONS_INVALID');
  prepared={raw:j.options,native:useNative()};until=Date.now()+90000;
  status.textContent='请在90秒内点击系统验证（'+(prepared.native?'Orbit 原生':'标准 WebAuthn')+'）。';
 }catch(e){status.textContent='准备失败：'+String(e.message).slice(0,80)}finally{busy=false;controls()}};
 b.onclick=async()=>{if(busy)return;if(!prepared||Date.now()>=until){prepared=null;controls();status.textContent='验证已过期，请重新准备。';return}
  const p=prepared;prepared=null;busy=true;controls();try{
   const body=await credential(p.raw,p.native);
   const j=await call('finish',body);if(typeof j.grant!=='string'||!/^[A-Za-z0-9_-]+\.[a-f0-9]{64}$/.test(j.grant))throw Error('GRANT_INVALID');
   location.replace('https://practice-ave.claua.de/reader-learn-v59.php#ave-grant='+encodeURIComponent(j.grant));
  }catch(e){status.textContent='认证未完成：'+String(e.name==='NotAllowedError'?'SYSTEM_NOT_ALLOWED':e.message).slice(0,90)+'；请重新准备，或切换可用通道。';}finally{busy=false;controls()}
 };
})();
