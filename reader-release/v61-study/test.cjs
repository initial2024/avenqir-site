'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const a=require('./reader-adapter-v61-study.js');
const status={history_verified:false,level:'L4',inventory:{L3:0,L4:0,L5:0},latest:null,decision:{action:'HOLD',reason:'AUTHORITATIVE_HISTORY_UNVERIFIED'}};
assert.match(a.describeStatus(status,'2026-12-01').reason,/历史学习记录尚未核验/);
assert.equal(a.describeStatus(status,'2026-12-01').canOpen,false);
const verified={...status,history_verified:true,inventory:{L3:1,L4:2,L5:0},decision:{action:'HOLD',reason:'NO_APPROVED_MATCH'}};
assert.equal(a.describeStatus(verified,'2026-12-01').stock,3);
assert.match(a.describeStatus(verified,'2026-12-01').reason,/审校/);
const issued={...verified,latest:{id:'formal-test-packet-0001',state:'issued',issued_date:'2026-12-01'},decision:{action:'CONTINUE',reason:'UNFINISHED_EXISTING'}};
assert.equal(a.describeStatus(issued,'2026-12-01').issuedToday,true);
assert.equal(a.describeStatus(issued,'2026-12-02').issuedToday,false);
assert.equal(a.describeStatus(issued,'2026-12-02').canOpen,true);
assert.throws(()=>a.describeStatus({...status,history_verified:null},'2026-12-01'));
assert.throws(()=>a.describeStatus({...status,inventory:{L3:0,L4:-1,L5:0}},'2026-12-01'));
const html=fs.readFileSync(path.join(__dirname,'reader-learn-v61.php'),'utf8'),js=fs.readFileSync(path.join(__dirname,'reader-adapter-v61-study.js'),'utf8');
assert.ok(!/ave-candidate|practice-v50-bank|今日自主练习|async function candidate/.test(html+js));
assert.ok(js.includes("ave-unified-v52:official:"));
assert.ok(js.includes("service('whoami')"));assert.ok(js.includes("formalRequest({action:'claim'})"));assert.ok(js.includes("response.status"));assert.ok(js.includes("service('submit'"));
assert.ok(!/service\('(issue|import|review_complete)'/.test(js));
assert.ok(js.includes("script.src='/reader-legacy-v54.js'"));
console.log('V61_PRIVATE_ONLY_STATUS_GATE_PASS');

const css=fs.readFileSync(path.join(__dirname,'../v54/reader-layout-v54.css'),'utf8');assert.ok(css.includes('--ave-size:21px'));assert.ok(css.includes('orientation:landscape'));assert.ok(css.includes('visibility:hidden'));assert.ok(js.includes('installFontControls'));console.log('V61_RESPONSIVE_STATIC_PASS');

assert.ok(js.includes('/reader-bank-sync-v55.php'));assert.ok(js.includes('await syncDeployedBank()'));assert.ok(!js.includes("service('import'"));console.log('V61_LEARNER_FIXED_SYNC_PASS');

assert.ok(js.includes('/reader-review-sync-v56.php'));assert.ok(js.includes('/reader-history-archive-v56.php'));assert.ok(!js.includes("service('issue'"));console.log('V61_SCOPED_UI_PASS');

assert.ok(js.includes('resumePasskey()'));assert.ok(js.includes("sessionCall('complete',{grant})"));assert.ok(js.includes('history.replaceState'));assert.ok(js.includes('sessionCall(\'logout\')'));assert.ok(html.includes('/reader-sso-v61.php?start=1'));console.log('V61_CLIENT_SESSION_PASS');

assert.ok(js.includes('ave-authenticated-session'));assert.ok(html.includes('https://avenqir.bg5.net/passkey.php'));assert.ok(js.includes("if(sso)await sessionCall('logout')"));console.log('V61_EXISTING_SESSION_AND_TOKEN_FALLBACK_PASS');

assert.ok(js.includes('/reader-formal-v61.php'));assert.ok(html.includes('ave-baseline-consent'));console.log('V61_FORMAL_UI_PASS');

assert.equal(a.validPracticeDate('2026-02-30','2026-12-03'),false);
assert.equal(a.validPracticeDate('2026-12-04','2026-12-03'),false);
assert.equal(a.validPracticeDate('2026-11-30','2026-12-03'),true);
assert.deepEqual(a.recentPracticeDates('2027-01-02',4),['2027-01-02','2027-01-01','2026-12-31','2026-12-30']);
assert.equal(a.earliestPractice('2026-11-30','2026-12-03'),'2026-12-02T15:59:59.000Z');
assert.equal(a.earliestPractice('','2026-12-03'),null);
assert.ok(html.includes('id="ave-date-preset"'));
assert.ok(html.includes('id="ave-baseline-apply" type="button" disabled'));
assert.ok(html.includes('reader-home-v61-mobile.css'));
assert.ok(js.includes("consent:'new-formal-baseline-preserve-legacy-v1'"));
assert.ok(!js.includes("localStorage.setItem('ave-baseline"));
console.log('V61_MOBILE_DATE_CONSENT_AND_EXISTING_API_PASS');

assert.ok(js.includes('/reader-review-sync-v61-r2.php'));assert.ok(js.includes('await syncSecondReviewedPacket()'));assert.ok(html.includes('ave-review-sync-r2'));console.log('V61_R2_UI_PASS');

assert.ok(js.includes('/reader-study-v61.php'));assert.ok(js.includes('await syncStudy(p)'));assert.ok(js.includes('review_submit'));assert.ok(js.includes('studyRevision'));assert.ok(!js.includes("service('review_complete'"));console.log('V61_STUDY_UI_PASS');
