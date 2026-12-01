#!/usr/bin/env node
'use strict';
/* Zero-network learner smoke: simulated DOM, synthetic role token, deterministic API. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','reader-learn-v49.js'),'utf8');
const html=fs.readFileSync(path.join(__dirname,'..','reader-learn-v49.php'),'utf8');
class Element {
 constructor(tag='div'){this.tagName=tag;this.children=[];this.listeners={};this.style={};this.value='';this.textContent='';this.hidden=false;this.disabled=false;this.checked=false;this.attributes={};}
 append(...children){this.children.push(...children);}
 replaceChildren(...children){this.children=[...children];}
 setAttribute(k,v){this.attributes[k]=String(v);}
 addEventListener(type,fn){this.listeners[type]=fn;}
}
const elements=new Map();
const document={
 getElementById(id){if(!elements.has(id))elements.set(id,new Element());return elements.get(id);},
 createElement(tag){return new Element(tag);}
};
const $=document.getElementById.bind(document);
const TEST_TOKEN='a'.repeat(64);
const calls=[];let status={
 history_verified:false,level:'L4',inventory:{L3:0,L4:0,L5:0},latest:null,
 decision:{action:'HOLD',reason:'AUTHORITATIVE_HISTORY_UNVERIFIED',level:'L4'}
};
const packet={
 id:'fixture-english-reading-2026',title:'A test article',article:'A simulated article whose text never contains an answer key.',
 difficulty:'L4',questions:Array.from({length:5},(_,i)=>({id:i+1,type:'inference',stem:'Question '+(i+1),
 options:{A:'Option A',B:'Option B',C:'Option C',D:'Option D'}}))
};
const resultPacket={...packet,questions:packet.questions.map(q=>({...q,answer:'A',analysis:{A:'Right',B:'Wrong',C:'Wrong',D:'Wrong'},evidence:{quote:'A short quote'}})),sentences:[],vocabulary:[]};
let submitted=false;
async function fetchMock(url,options){
 assert.equal(url,'/reader-api-v48.php','requests must stay on reader host');
 assert.equal(options.credentials,'same-origin');
 const hdr=options.headers;
 assert.equal(hdr.Authorization,'Bearer '+TEST_TOKEN);
 assert.equal(hdr['X-Ave-Reader-Authorization'],'Bearer '+TEST_TOKEN);
 const {op,data}=JSON.parse(options.body);
 calls.push({op,data});
 let payload;
 switch(op){
 case 'whoami':payload={id:'reader-learner',role:'learner'};break;
 case 'status':payload=status;break;
 case 'exercise':assert.equal(data.id,packet.id);payload={packet,state:'issued',progress:{},evidence_marks:{}};break;
 case 'save':assert.equal(data.id,packet.id);assert.ok(Object.keys(data.answers).length<=5);payload={saved:true};break;
 case 'evidence_save':payload={saved:true,count:Object.keys(data.marks||{}).length};break;
 case 'submit':assert.equal(data.id,packet.id);assert.equal(Object.keys(data.answers).length,5);submitted=true;
   status={...status,latest:{...status.latest,state:'submitted',score:5}};payload={submitted:true,id:packet.id,score:5};break;
 case 'result':assert.equal(submitted,true,'no answer key until submitted');payload={packet:resultPacket,record:{state:'submitted',score:5,answers:{1:'A',2:'A',3:'A',4:'A',5:'A'}}};break;
 default:throw Error('Unexpected API operation '+op);
 }
 return {ok:true,status:200,headers:{get:()=> 'application/json; charset=utf-8'},json:async()=>({ok:true,data:payload})};
}
const ctx={document,window:{scrollTo(){},addEventListener(){}},fetch:fetchMock,confirm:()=>true,
 setTimeout,clearTimeout,AbortSignal,console};
vm.runInNewContext(src,ctx,{timeout:3000,filename:'reader-learn-v49.js'});
async function run(){
 assert.ok(html.includes('reader-learn-v49.js'));
 assert.equal($('gate').hidden,false);
 $('token').value=TEST_TOKEN;
 await $('login-form').listeners.submit({preventDefault(){}});
 assert.equal($('token').value,'','token input must be cleared');
 assert.equal($('dashboard').hidden,false);
 assert.equal($('decision-title').textContent,'历史学情待核验');
 assert.equal($('latest-action').disabled,true);
 assert.ok(!calls.some(x=>x.op==='issue'),'page must not auto-issue');
 console.log('PASS_LEARNER_LOGIN_AND_HISTORY_HOLD');
 status={...status,history_verified:true,latest:{id:packet.id,state:'issued',difficulty:'L4',issued_date:'2026-12-01'},decision:{action:'CONTINUE',id:packet.id,level:'L4'}};
 await $('refresh').listeners.click();
 assert.equal($('latest-action').disabled,false);
 await $('latest-action').listeners.click();
 assert.equal($('workout').hidden,false);
 assert.equal($('question-list').children.length,5);
 assert.ok(!calls.some(x=>x.op==='result'),'must not prefetch answer keys before submission');
 console.log('PASS_EXISTING_ISSUE_LOAD_WITHOUT_ANSWER_LEAK');
 for(const section of $('question-list').children){
   const choice=section.children.find(x=>x.tagName==='label'&&x.children[0]?.tagName==='input');
   assert.ok(choice,'radio input exists');choice.children[0].checked=true;choice.children[0].listeners.change();
 }
 assert.equal($('answered-count').textContent,'5/5');
 assert.equal($('submit').disabled,false);
 await $('submit').listeners.click();
 assert.ok(calls.some(x=>x.op==='save'),'answers must be persisted');
 assert.ok(calls.some(x=>x.op==='submit'),'submitted only after saving');
 assert.ok(calls.some(x=>x.op==='result'),'explanations must be fetched after submission');
 assert.equal($('review').hidden,false);
 assert.equal($('score').textContent,'5/5');
 assert.equal($('review-list').children.length,5);
 assert.ok(!calls.some(x=>x.op==='issue'||x.op==='import'),'learner cannot issue or import');
 console.log('PASS_SAVE_SUBMIT_AND_RESULT');
 console.log('V49_LEARNER_E2E_FIXTURE_PASS');
}
run().catch(e=>{console.error('V49_FIXTURE_FAILED',e.message);process.exitCode=1});
