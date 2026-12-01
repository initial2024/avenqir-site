'use strict';
const assert=require('node:assert/strict'),{importBatch}=require('./reader-bank-admin-v2.js');
(async()=>{
 const packets=[{id:'fixture-one',article:'Example 1'},{id:'fixture-two',article:'Example 2'}],store=new Map(),calls=[];
 const call=async(op,d={})=>{calls.push(op);if(op==='whoami')return {role:'author'};if(op==='queue')return {items:[...store.keys()].map(id=>({id}))};if(op==='import'){store.set(d.packet.id,d.packet);return {id:d.packet.id,status:'candidate'}}if(op==='inspect')return {packet:store.get(d.id),status:'candidate'};throw Error('Forbidden operation')};
 assert.equal(await importBatch(packets,call,()=>{}),2);assert.equal(calls.filter(x=>x==='import').length,2);
 assert.equal(await importBatch(packets,call,()=>{}),2);assert.equal(calls.filter(x=>x==='import').length,2);
 await assert.rejects(importBatch([{id:'fixture-one',article:'changed'}],call,()=>{}),/IMMUTABLE_CONTENT_CONFLICT/);
 await assert.rejects(importBatch(packets,async()=>({role:'learner'}),()=>{}),/AUTHOR_ROLE_REQUIRED/);
 assert.ok(!calls.some(x=>['publish','issue','review'].includes(x)));
 console.log('BANK_ADMIN_AUTH_IDEMPOTENCY_PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
