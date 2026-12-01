'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHmac}=require('node:crypto');
const root=__dirname,manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'),'utf8'));
const api='https://practice-ave.claua.de/reader-api-v48.php';
let cfg;try{cfg=JSON.parse(process.env.AVE_READER_CONFIG_JSON||'')}catch{throw Error('CONFIG_UNAVAILABLE')}
if(!/^[a-f0-9]{64}$/.test(cfg?.seed||'')||cfg.db_name!=='pfsa_43505241_reader')throw Error('CONFIG_INVALID');
const token=role=>createHmac('sha256',Buffer.from(cfg.seed,'hex')).update('ave-reader-v4:role:'+role).digest('hex');
async function call(role,op,data={}){
 const authorization='Bearer '+token(role);
 let r;
 try{r=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json','Authorization':authorization,'X-Ave-Reader-Authorization':authorization},body:JSON.stringify({op,data}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(18000)})}
 catch{throw Error('HOST_NETWORK_BLOCKED')}
 if(!(r.headers.get('content-type')||'').toLowerCase().includes('application/json'))throw Error('HOST_NON_JSON');
 let j;try{j=await r.json()}catch{throw Error('HOST_INVALID_JSON')}
 if(!r.ok||j.ok!==true)throw Error(['AUTH_REQUIRED','ROLE_DENIED','IMMUTABLE_ID_EXISTS','PACKET_NOT_FOUND','SERVICE_UNAVAILABLE'].includes(j.error)?j.error:'API_REJECTED');
 return j.data;
}
function canonical(x){if(Array.isArray(x))return x.map(canonical);if(x&&typeof x==='object')return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]));return x}
(async()=>{
 const author=await call('author','whoami');if(author?.role!=='author')throw Error('AUTHOR_ROLE_INVALID');
 console.log('AUTHOR_AUTH_PASS');
 const reader=await call('automation_read','whoami');if(reader?.role!=='automation_read')throw Error('READ_ROLE_INVALID');
 const status=await call('automation_read','status');
 if(typeof status?.history_verified!=='boolean'||!status?.decision||!status.inventory)throw Error('STATUS_INVALID');
 console.log('AUTOMATION_READ_AUTH_AND_STATUS_PASS'); // Never log individual learner state/history.
 const queue=await call('author','queue');
 if(!Array.isArray(queue?.items))throw Error('QUEUE_INVALID');
 const existing=new Set(queue.items.map(x=>x.id));
 let confirmed=0;
 for(const entry of manifest.packets){
  if(!/^packets\/[A-Za-z0-9_-]{16,80}\.json$/.test(entry.path))throw Error('MANIFEST_INVALID');
  const p=JSON.parse(fs.readFileSync(path.join(root,entry.path),'utf8'));
  if(p.id!==entry.id)throw Error('MANIFEST_ID_MISMATCH');
  if(!existing.has(p.id)){
   try{const receipt=await call('author','import',{packet:p});if(receipt?.id!==p.id||receipt?.status!=='candidate')throw Error('IMPORT_RECEIPT_INVALID')}
   catch(e){if(e.message!=='IMMUTABLE_ID_EXISTS')throw e}
  }
  const item=await call('author','inspect',{id:p.id});
  if(JSON.stringify(canonical(item.packet))!==JSON.stringify(canonical(p)))throw Error('IMMUTABLE_CONTENT_CONFLICT');
  if(!['candidate','approved'].includes(item.status))throw Error('PACKET_NOT_AVAILABLE');
  console.log('HOST_PACKET_READBACK_PASS '+p.id);confirmed++;
 }
 console.log('HOST_CANDIDATE_READBACK_COUNT '+confirmed);
 // No review, publish, issue, history mutation, or other role writes.
})().catch(e=>{console.error('IMPORT_STOPPED '+String(e.message).replace(/[^A-Z0-9_]/g,'').slice(0,80));process.exitCode=1});
