'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const a=require('./reader-adapter-v52.js'),p=JSON.parse(fs.readFileSync(path.join(__dirname,'../v50/reader-practice-v50-bank.json'),'utf8'));
const blind=a.readPacket(p,false);assert.equal(blind.questions.length,5);assert.equal(blind.sentenceTranslations.length,0);for(const q of blind.questions){assert.ok(!Object.hasOwn(q,'answer'));assert.ok(!Object.hasOwn(q,'analysis'));}
const parts=a.layout(p.article);
for(const q of p.questions){const loc=a.localSpan(p.article,parts,q.evidence);assert.ok(loc);assert.deepEqual(a.globalSpan(p.article,parts,loc),q.evidence);}
const answer=Object.fromEntries(p.questions.map(q=>[q.id,q.answer])),progress=a.normalized({answers:answer,confidence:{1:3},evidence:[{...a.localSpan(p.article,parts,p.questions[0].evidence),q:1,target:'general'}]},p);
const result=a.mappedResult(p,progress,true,null);assert.equal(result.score,5);assert.equal(result.analysis[0].evidenceHit,true);assert.equal(result.analysis[1].evidenceHit,null);
assert.deepEqual(a.serverMarks(p,progress)[1],p.questions[0].evidence);
const restored=a.fromV50(p,{answers:answer,marks:[{...p.questions[0].evidence,kind:'vocab'}],evidence:{1:p.questions[0].evidence}});assert.equal(restored.studyItems.length,1);assert.equal(restored.evidence.length,1);assert.equal(Object.keys(restored.answers).length,5);
const mixed='One 😀 word.\n\nNext paragraph.';const c=a.layout(mixed),span={start:13,end:17,quote:'Next'};assert.equal(a.globalSpan(mixed,c,a.localSpan(mixed,c,span)).quote,'Next');
const ui=fs.readFileSync(path.join(__dirname,'reader-legacy-v52.js'),'utf8');for(const feature of ['layeredToken','renderPanel','questionAttention','studyRangeClick','autoPenApply','connectMarkerGroups','reviewRangesFor','dragFloat','qTimer','renderResult','markReviewDone','AvePort.request'])assert.ok(ui.includes(feature)||fs.readFileSync(path.join(__dirname,'reader-adapter-v52.js'),'utf8').includes(feature),feature);
assert.ok(!ui.includes('document.cookie'));assert.ok(!ui.includes('fetch('));console.log('V52_PORT_MAPPING_AND_LEGACY_FEATURES_PASS');
