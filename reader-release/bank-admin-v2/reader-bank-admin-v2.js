'use strict';
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
async function importBatch(packets,call,onStatus){
 const auth=await call('whoami');if(auth?.role!=='author')throw Error('AUTHOR_ROLE_REQUIRED');
 const queue=await call('queue');if(!Array.isArray(queue?.items))throw Error('QUEUE_INVALID');
 const ids=new Set(queue.items.map(x=>x.id));let done=0;
 for(const p of packets){
  if(!ids.has(p.id)){
   try{const r=await call('import',{packet:p});if(r?.id!==p.id||r?.status!=='candidate')throw Error('IMPORT_RECEIPT_INVALID')}
   catch(e){if(e.message!=='IMMUTABLE_ID_EXISTS')throw e}
  }
  const r=await call('inspect',{id:p.id});
  if(!equal(r?.packet,p))throw Error('IMMUTABLE_CONTENT_CONFLICT');
  if(!['candidate','approved'].includes(r.status))throw Error('PACKET_NOT_AVAILABLE');
  onStatus(p.id,r.status);done++;
 }
 return done;
}
if(typeof module!=='undefined'&&module.exports)module.exports={importBatch};
else{
 const $=id=>document.getElementById(id);let token='',packets=[],busy=false;
 function show(t){$('status').textContent=t}
 async function api(op,data={}){
  if(!token)throw Error('AUTH_REQUIRED');
  const auth='Bearer '+token;
  const r=await fetch('/reader-api-v48.php',{method:'POST',headers:{'Content-Type':'application/json','Authorization':auth,'X-Ave-Reader-Authorization':auth},body:JSON.stringify({op,data}),credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!(r.headers.get('content-type')||'').toLowerCase().includes('application/json'))throw Error('HOST_NON_JSON');
  const j=await r.json();if(!r.ok||j.ok!==true)throw Error(j.error||'API_REJECTED');return j.data;
 }
 $('login').addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;busy=true;$('login-btn').disabled=true;token=$('token').value.trim();$('token').value='';$('panel').hidden=true;
  try{
   if(!/^[a-f0-9]{64}$/.test(token))throw Error('AUTH_REQUIRED');
   const who=await api('whoami');if(who?.role!=='author')throw Error('AUTHOR_ROLE_REQUIRED');
   const r=await fetch('/reader-bank-batch-v2.json',{credentials:'same-origin',cache:'no-store',redirect:'error'});if(!r.ok||!(r.headers.get('content-type')||'').includes('json'))throw Error('BANK_UNAVAILABLE');
   const b=await r.json();if(!Array.isArray(b.packets)||b.packets.length<1||b.packets.length>100||new Set(b.packets.map(p=>p.id)).size!==b.packets.length)throw Error('BANK_INVALID');packets=b.packets;
   $('items').replaceChildren(...packets.map(p=>{const li=document.createElement('li');li.id='packet-'+p.id;li.textContent=p.source.date+' · '+p.title+' · '+p.difficulty+' · 待核对';return li}));
   $('panel').hidden=false;$('import').disabled=false;$('login').hidden=true;show('作者身份验证成功。');
  }catch(e){token='';show('停止：'+String(e.message).slice(0,100));}
  finally{busy=false;$('login-btn').disabled=false;}
 });
 $('import').onclick=async()=>{
  if(busy||!token||!confirm('仅导入待审题包；不发卷、不批准。确认执行？'))return;
  busy=true;$('import').disabled=true;$('logout').disabled=true;$('receipt').textContent='正在导入及回读…';
  try{const count=await importBatch(packets,api,(id,status)=>{$('packet-'+id).textContent=packets.find(p=>p.id===id).title+' · '+(status==='approved'?'已批准库存（主机返回）':'待审库存')+' · 内容回读一致'});
   $('receipt').textContent='主机确认 '+count+' 套题包。待审题不计入正式可发库存。';}
  catch(e){$('receipt').textContent='已停止：'+String(e.message).slice(0,100)+'。已确认条目保留，重试会核对原内容而非覆盖。';}
  finally{busy=false;$('import').disabled=false;$('logout').disabled=false;}
 };
 $('logout').onclick=()=>{token='';packets=[];location.reload()};
}
