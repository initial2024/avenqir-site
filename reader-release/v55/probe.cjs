'use strict';
const dns=require('node:dns/promises');
const allowed=new Set(['ENOTFOUND','EAI_AGAIN','ECONNREFUSED','ECONNRESET','ETIMEDOUT','UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','CERT_HAS_EXPIRED','UNABLE_TO_VERIFY_LEAF_SIGNATURE','ERR_TLS_CERT_ALTNAME_INVALID','TimeoutError','AbortError']);
const code=e=>{const c=e?.cause?.code||e?.code||e?.name;return allowed.has(c)?c:'UNCLASSIFIED'};
(async()=>{
 try{const a=await dns.lookup('practice-ave.claua.de',{all:true});console.log('DNS_LOOKUP_PASS',a.length)}catch(e){console.log('DNS_LOOKUP_FAILED',code(e));return}
 try{
  const r=await fetch('https://practice-ave.claua.de/reader-api-v48.php',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"op":"whoami","data":{}}',redirect:'manual',signal:AbortSignal.timeout(18000)});
  console.log('ANONYMOUS_HTTP_STATUS',r.status);
  console.log('ANONYMOUS_JSON',/application\/json/i.test(r.headers.get('content-type')||'')?'YES':'NO');
  if(/application\/json/i.test(r.headers.get('content-type')||'')){const j=await r.json();console.log('UNAUTHENTICATED_DENIAL',r.status===401&&j.error==='AUTH_REQUIRED'?'PASS':'UNCONFIRMED')}
 }catch(e){console.log('HTTP_CONNECT_FAILED',code(e))}
})().catch(()=>{console.log('PROBE_UNAVAILABLE')});
