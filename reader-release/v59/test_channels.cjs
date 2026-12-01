'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{webcrypto}=require('node:crypto');
const script=fs.readFileSync(__dirname+'/reader-passkey-v59.js','utf8');
const options={publicKey:{rpId:'avenqir.bg5.net',userVerification:'required',challenge:'AQID',allowCredentials:[{id:'BAUG',type:'public-key'}]}};
const fakeGrant='YWJj.'+'a'.repeat(64);
async function setup({web=false,native=false,secure=true,fail=false,wrongRp=false}={}){
 const els=Object.fromEntries(['status','prepare','verify','route','route-label','capabilities','pk-panel','recheck'].map(id=>[id,{disabled:false,hidden:false,textContent:'',value:'web',dataset:{csrf:'fixture'}}]));
 let calls=[],nCalls=0,wCalls=0,redirect='',captured=null;
 const bridge=native?{postMessage(raw){nCalls++;const msg=JSON.parse(raw);captured=msg;assert.equal(msg.operation,'get');assert.equal(msg.options.challenge,'AQID');assert.equal(msg.options.rpId,'avenqir.bg5.net');bridge.onmessage({data:JSON.stringify({id:'wrong',ok:true,credential:{}})});bridge.onmessage({data:JSON.stringify(fail?{id:msg.id,ok:false,code:'CANCELLED'}:{id:msg.id,ok:true,credential:{type:'public-key',rawId:'BAUG',response:{clientDataJSON:'YQ',authenticatorData:'Yg',signature:'Yw',userHandle:'ZA'}}})})}}:undefined;
 const window={isSecureContext:secure,OrbitAvenqirPasskey:bridge,PublicKeyCredential:web?function(){}:undefined};
 const navigator=web?{credentials:{async get(o){wCalls++;assert.equal(o.publicKey.rpId,'avenqir.bg5.net');assert.equal(o.publicKey.challenge[0],1);return {type:'public-key',rawId:Uint8Array.of(4,5,6),response:{clientDataJSON:Uint8Array.of(97),authenticatorData:Uint8Array.of(98),signature:Uint8Array.of(99)}}}}}:{};
 vm.runInNewContext(script,{window,navigator,document:{getElementById:id=>els[id]},crypto:webcrypto,atob,btoa,Uint8Array,Date,AbortSignal,setTimeout,clearTimeout,setInterval:()=>1,clearInterval:()=>{},location:{replace:url=>{redirect=url}},fetch:async(url,req)=>{assert.equal(url,'/passkey.php?reader_sso=v59');const d=JSON.parse(req.body);calls.push(d);return {ok:true,headers:{get:()=> 'application/json'},json:async()=>d.action==='begin'?{ok:true,options:wrongRp?{publicKey:{...options.publicKey,rpId:'evil.invalid'}}:options}:{ok:true,grant:fakeGrant}}}});
 return {els,window,stats:()=>({calls,nCalls,wCalls,redirect,captured})};
}
(async()=>{
 let x=await setup({native:true});assert.equal(x.els.prepare.disabled,false);assert.match(x.els.status.textContent,/Orbit/);await x.els.prepare.onclick();await x.els.verify.onclick();let s=x.stats();assert.equal(s.nCalls,1);assert.equal(s.wCalls,0);assert.equal(s.calls[1].signature,'Yw');assert.match(s.redirect,/reader-learn-v59\.php#ave-grant=/);
 x=await setup({web:true});await x.els.prepare.onclick();await x.els.verify.onclick();assert.equal(x.stats().wCalls,1);assert.equal(x.stats().nCalls,0);
 x=await setup({web:true,native:true});assert.equal(x.els['route-label'].hidden,false);await x.els.prepare.onclick();x.els.route.value='native';x.els.route.onchange();assert.equal(x.els.verify.disabled,true);await x.els.prepare.onclick();await x.els.verify.onclick();assert.equal(x.stats().nCalls,1);assert.equal(x.stats().wCalls,0);
 x=await setup({native:true,fail:true});await x.els.prepare.onclick();await x.els.verify.onclick();assert.equal(x.stats().calls.length,1);assert.equal(x.stats().redirect,'');assert.match(x.els.status.textContent,/NATIVE_CANCELLED/);
 x=await setup({native:true,wrongRp:true});await x.els.prepare.onclick();assert.equal(x.els.verify.disabled,true);assert.equal(x.stats().nCalls,0);
 for(const opts of [{},{native:true,web:true,secure:false}]){x=await setup(opts);assert.equal(x.els.prepare.disabled,true);assert.equal(x.els.verify.disabled,true);assert.equal(x.stats().calls.length,0)}
 x=await setup();assert.equal(x.els.prepare.disabled,true);
 x.window.OrbitAvenqirPasskey={postMessage(){}};
 x.els.recheck.onclick();assert.equal(x.els.prepare.disabled,false);assert.match(x.els.capabilities.textContent,/原生桥接：可用/);
 console.log('V59_NATIVE_ONLY_WEB_ONLY_DUAL_CANCEL_WRONG_RP_UNSUPPORTED_PASS');
 console.log('V59_LATE_BRIDGE_REDETECTION_PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
