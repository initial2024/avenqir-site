'use strict';
/* V4.9 learner-only browser client. No permanent token storage or answer/key leakage. */
const $=id=>document.getElementById(id);
const dom=(tag,className,text)=>{const e=document.createElement(tag);if(className)e.className=className;if(text!==undefined&&text!==null)e.textContent=String(text);return e;};
let token='',logged=false,latest=null,active=null,answers={},marks={},selected=null;
let saving=Promise.resolve(),autosaveTimer=null,version=0,savedVersion=0,markVersion=0,savedMarkVersion=0,loading=false;
function notice(message){const target=$('saved-message');if(target)target.textContent=message;}
function show(page){for(const id of ['gate','dashboard','workout','review'])$(id).hidden=id!==page;window.scrollTo({top:0,behavior:'instant'});}
function errorMessage(e){const value=String(e?.message||'未知错误');const known={
 AUTH_REQUIRED:'身份验证失败：请重新粘贴完整的 learner 令牌。',
 ROLE_DENIED:'当前角色不是 learner，不能用于学习。',
 ISSUE_NOT_FOUND:'当前题包尚未获得正式发卷记录。',
 LEGACY_SNAPSHOT_UNAVAILABLE:'该历史题包没有完整的原始试卷快照，暂时不能读取。',
 SUBMISSION_REQUIRED:'该试卷尚未交卷，不能查看解析。',
 FIVE_ANSWERS_REQUIRED:'必须完成五道题后才能交卷。',
 NOT_OPEN:'该试卷已经交卷，不能继续修改。',
 SERVICE_UNAVAILABLE:'后端暂时无法使用，请检查 AVE 主机或数据库。'
};return known[value]||value.slice(0,150);}
async function api(op,data={},authorization=token){
 if(!authorization)throw Error('AUTH_REQUIRED');
 const header='Bearer '+authorization;
 let response;
 try{
   response=await fetch('/reader-api-v48.php',{method:'POST',
      headers:{'Content-Type':'application/json','Authorization':header,'X-Ave-Reader-Authorization':header},
      body:JSON.stringify({op,data}),credentials:'same-origin',redirect:'error',cache:'no-store',
      signal:AbortSignal.timeout(20000)});
 }catch(e){throw Error(e?.name==='TimeoutError'?'连接超时，请检查主机网络。':'请求未完成，可能是网络或主机验证问题。');}
 const type=(response.headers.get('content-type')||'').toLowerCase();
 if(!type.includes('application/json'))throw Error('主机没有返回 JSON（HTTP '+response.status+'）。请使用 V4.8 诊断页检查。');
 let reply;
 try{reply=await response.json();}catch{throw Error('主机返回的 JSON 无法解析，请检查 PHP 运行状态。');}
 if(!response.ok||reply?.ok!==true)throw Error(reply?.error||'API_HTTP_'+response.status);
 return reply.data;
}
function blankWorkspace(){
 latest=null;active=null;answers={};marks={};selected=null;version=0;savedVersion=0;markVersion=0;savedMarkVersion=0;clearTimeout(autosaveTimer);
 $('question-list').replaceChildren();$('review-list').replaceChildren();$('article-text').replaceChildren();
}
function clearSession(){
 clearTimeout(autosaveTimer);blankWorkspace();token='';logged=false;
 $('token').value='';$('gate').hidden=false;$('login-message').textContent='会话已清除。';show('gate');
}
async function login(event){
 event.preventDefault();if(loading)return;
 const typed=$('token').value.trim();$('token').value='';
 if(!/^[a-f0-9]{64}$/.test(typed)){$('login-message').textContent='令牌必须是完整的64位小写十六进制字符串。';return;}
 loading=true;$('login-btn').disabled=true;$('login-message').textContent='正在验证身份…';
 token=typed;
 try{
   const who=await api('whoami');
   if(who?.role!=='learner'||who?.id!=='reader-learner')throw Error('ROLE_DENIED');
   logged=true;show('dashboard');await refreshStatus();
 }catch(e){
   if(!logged){token='';$('login-message').textContent=errorMessage(e);}
   else{show('dashboard');$('decision-title').textContent='学习状态暂时无法读取';$('decision-message').textContent=errorMessage(e);}
 }finally{loading=false;$('login-btn').disabled=false;}
}
function describeDecision(d,verified){
 if(!verified)return {title:'历史学情待核验',message:'新主机已启用，但历史成绩尚未完成可信迁移。正式发卷保持锁定，不会用空数据冒充训练记录。',icon:'🔒'};
 if(!d)return {title:'排程状态未知',message:'没有收到发卷策略结果，禁止自动发卷。',icon:'◌'};
 const map={
  HOLD:['暂不能发放新卷','当前没有满足条件的正式题包，或当天已发过试卷。'],
  CONTINUE:['继续完成当前试卷','系统发现一套已经发放但尚未交卷的试卷。'],
  REVIEW:['等待错题复盘','已交卷的阅读需要复盘验收后再决定难度。'],
  REMEDIATE:['需要完成纠错训练','低分或未完成纠错；不应直接跳到下一套试卷。'],
  ISSUE_PROPOSAL:['已有符合条件的候选试卷','发卷候选已生成，但仍需经授权的发卷服务执行。'],
  ALREADY_ISSUED:['今天已经发过试卷','请完成当天的正式训练，不重复发卷。']
 };
 const entry=map[d.action]||['发卷策略未确认','暂时不能发放新卷，请查看原始策略代码。'];
 return {title:entry[0],message:entry[1],icon:'📖'};
}
async function refreshStatus(){
 if(!logged)return;
 $('refresh').disabled=true;$('decision-title').textContent='正在读取学情…';
 try{
  const data=await api('status');
  if(!data||typeof data.history_verified!=='boolean'||!['L3','L4','L5'].includes(data.level))throw Error('服务器学习状态结构异常。');
  latest=data.latest&&typeof data.latest.id==='string'?data.latest:null;
  $('level').textContent=data.level;
  const inv=data.inventory||{};const total=['L3','L4','L5'].reduce((acc,k)=>acc+(Number.isInteger(inv[k])&&inv[k]>=0?inv[k]:0),0);
  $('available').textContent=String(total);
  const d=describeDecision(data.decision,data.history_verified);
  $('gate-icon').textContent=d.icon;$('decision-title').textContent=d.title;
  $('decision-message').textContent=d.message;
  $('decision-code').hidden=!!data.history_verified;
  $('decision-code').textContent=data.history_verified?'':'门禁代码：'+String(data.decision?.reason||'HISTORY_UNVERIFIED');
  if(!latest){
    $('latest-state').textContent='尚无记录';
    $('latest-description').textContent='当前数据库没有可继续的已发试卷。等待权威历史核验和题包审校完成后再开始正式训练。';
    $('latest-action').textContent='暂无可继续的试卷';$('latest-action').disabled=true;
  }else{
    const state=latest.state;
    $('latest-state').textContent=state==='issued'?'未交卷':state==='submitted'?'待复盘':state==='reviewed'?'已复盘':'状态未知';
    const parts=['档位 '+String(latest.difficulty||data.level)];
    if(latest.issued_date)parts.push('发放日期 '+latest.issued_date);
    if(Number.isInteger(latest.score))parts.push('成绩 '+latest.score+'/5');
    $('latest-description').textContent=parts.join(' · ');
    const valid=['issued','submitted','reviewed'].includes(state);
    $('latest-action').disabled=!valid;
    $('latest-action').textContent=state==='issued'?'继续阅读并作答':valid?'查看已交试卷解析':'暂不可读取';
  }
 }catch(e){$('decision-title').textContent='读取失败';$('decision-message').textContent=errorMessage(e);$('available').textContent='—';}
 finally{$('refresh').disabled=false;}
}
function updateProgress(){
 const filled=Object.values(answers).filter(c=>['A','B','C','D'].includes(c)).length;
 $('answered-count').textContent=filled+'/5';
 $('progress-fill').style.width=(filled/5*100)+'%';
 $('submit').disabled=filled!==5||!active||active.state!=='issued';
}
function queue(task){
 const result=saving.then(task);
 saving=result.catch(()=>{});
 return result;
}
async function persistDraft(silent){
 if(!active||active.state!=='issued')return;
 const id=active.packet.id,at=version,mt=markVersion,draft={...answers},evidence={...marks};
 if(at===savedVersion&&mt===savedMarkVersion){if(!silent)notice('已保存');return;}
 if(!silent)notice('保存中…');
 try{
  await queue(async()=>{
   if(at!==savedVersion)await api('save',{id,answers:draft});
   if(mt!==savedMarkVersion)await api('evidence_save',{id,marks:evidence});
   savedVersion=Math.max(savedVersion,at);savedMarkVersion=Math.max(savedMarkVersion,mt);
  });
  if(version===at&&markVersion===mt)notice('已自动保存 ✓');
  else{notice('有新修改待保存');scheduleAutosave();}
 }catch(e){notice('保存失败：'+errorMessage(e));if(!silent)throw e;}
}
function scheduleAutosave(){
 if(!active||active.state!=='issued')return;
 notice('有修改，稍后自动保存…');
 clearTimeout(autosaveTimer);
 autosaveTimer=setTimeout(()=>{persistDraft(true).catch(()=>{});},1300);
}
function captureSelection(){
 const article=$('article-text'),selection=window.getSelection();
 if(!selection||selection.isCollapsed||!article.contains(selection.anchorNode)||!article.contains(selection.focusNode))return;
 try{
  const range=selection.getRangeAt(0),before=document.createRange();
  before.selectNodeContents(article);before.setEnd(range.startContainer,range.startOffset);
  const start=Array.from(before.toString()).length,length=Array.from(range.toString()).length;
  if(length>=1&&length<=1000)selected={start,end:start+length,quote:range.toString()};
 }catch{/* selection is optional and never blocks answers */}
}
function questionCard(q){
 const id=String(q.id),section=dom('section','question-card');section.setAttribute('data-q',id);
 const label=dom('p','question-top','QUESTION '+id+' · '+String(q.type||'READING'));section.append(label,dom('h3','',q.stem));
 const opts=q.options||{};
 for(const c of ['A','B','C','D']){
  const line=dom('label','choice'),radio=dom('input');
  radio.type='radio';radio.name='q-'+id;radio.value=c;radio.checked=answers[id]===c;
  radio.addEventListener('change',()=>{if(!radio.checked)return;answers[id]=c;version++;updateProgress();scheduleAutosave();});
  line.append(radio,dom('span','choice-key',c),dom('span','choice-copy',opts[c]||''));
  section.append(line);
 }
 const mark=dom('div','mark-panel'),button=dom('button','','📍 关联选中原文');
 button.type='button';const state=dom('div','mark-note',marks[id]?.quote?'已标注：'+marks[id].quote:'可选：先在上方原文中长按选择句子。');
 button.onclick=()=>{
  if(!selected){state.textContent='请先在文章中长按选取相关证据，再点击这里。';return;}
  marks[id]={...selected};markVersion++;state.textContent='已标注：'+selected.quote;
  scheduleAutosave();
 };
 mark.append(button,state);section.append(mark);
 return section;
}
async function openLatest(){
 if(!latest?.id)return;
 $('latest-action').disabled=true;
 try{
  if(latest.state==='issued'){
   const p=await api('exercise',{id:latest.id});
   if(!p?.packet||!Array.isArray(p.packet.questions)||p.packet.questions.length!==5||typeof p.packet.article!=='string')throw Error('服务器试卷结构异常');
   active={...p,packet:p.packet};answers={...(p.progress||{})};marks={...(p.evidence_marks||{})};selected=null;version=0;savedVersion=0;markVersion=0;savedMarkVersion=0;
   $('passage-title').textContent=p.packet.title||'阅读材料';
   $('passage-meta').textContent=String(p.packet.difficulty||'ENGLISH I')+' · 五道四选一阅读题 · 交卷后查看解析';
   $('workout-level').textContent=p.packet.difficulty||'ENGLISH I';
   $('article-text').textContent=p.packet.article;
   $('question-list').replaceChildren(...p.packet.questions.map(questionCard));
   updateProgress();notice('原有作答进度已从服务器读取');
   show('workout');
  }else{
   await openResult(latest.id);
  }
 }catch(e){$('decision-message').textContent='读取试卷失败：'+errorMessage(e);}
 finally{$('latest-action').disabled=false;}
}
function reviewCard(q,record){
 const id=String(q.id),mine=record.answers?.[id]||'—',right=q.answer,correct=mine===right;
 const section=dom('section','question-card review-card '+(correct?'good':'bad'));
 section.append(dom('p','result-status',correct?'✓ 答对了 · QUESTION '+id:'✕ 需要复盘 · QUESTION '+id),dom('h3','',q.stem));
 section.append(dom('p','result-answer','你的答案：'+mine+'　·　正确答案：'+right));
 const quote=q.evidence?.quote;if(quote)section.append(dom('blockquote','evidence',quote));
 for(const c of ['A','B','C','D']){
  const text=(q.options?.[c]||'')+' — '+(q.analysis?.[c]||'');
  section.append(dom('p','analysis',c+'. '+text));
 }
 return section;
}
async function openResult(id){
 const data=await api('result',{id});
 if(!data?.packet||!Array.isArray(data.packet.questions)||!data.record||data.record.state==='issued')throw Error('试卷解析尚未开放');
 $('score').textContent=String(data.record.score)+'/5';
 $('review-note').textContent='解析、正确答案和证据来自服务器中已交卷的正式快照。';
 $('review-list').replaceChildren(...data.packet.questions.map(q=>reviewCard(q,data.record)));
 const translations=$('translation-list');translations.replaceChildren();
 for(const item of data.packet.sentences||[]){
  const p=dom('div','translation-row');p.append(dom('div','',item.quote||''),dom('em','',item.zh||''));translations.append(p);
 }
 if((data.packet.vocabulary||[]).length){
  translations.append(dom('h3','','核心词汇'));
  for(const item of data.packet.vocabulary)translations.append(dom('p','translation-row',String(item.word||'')+' · '+String(item.zh||'')));
 }
 show('review');
}
async function submitPaper(){
 if(!active||Object.values(answers).filter(x=>['A','B','C','D'].includes(x)).length!==5){notice('请先完成五道题。');return;}
 if(!confirm('确认交卷？交卷后无法修改，答案与解析将在正式交卷后开放。'))return;
 const button=$('submit');button.disabled=true;clearTimeout(autosaveTimer);
 try{
  await persistDraft(false);
  if(version!==savedVersion||markVersion!==savedMarkVersion)throw Error('答案或证据尚未保存成功，禁止交卷');
  const id=active.packet.id;
  const submitAnswers={...answers};
  const receipt=await queue(()=>api('submit',{id,answers:submitAnswers}));
  if(!receipt?.submitted)throw Error('服务器未确认交卷');
  await refreshStatus();
  await openResult(id);
 }catch(e){notice('交卷未确认：'+errorMessage(e));button.disabled=false;}
}
async function leaveWorkout(){
 clearTimeout(autosaveTimer);
 if(active&&active.state==='issued'&&(version!==savedVersion||markVersion!==savedMarkVersion)){
  try{await persistDraft(false);}catch{}
  if(version!==savedVersion||markVersion!==savedMarkVersion){
   if(!confirm('当前进度尚未保存成功，确认离开吗？'))return;
  }
 }
 active=null;show('dashboard');await refreshStatus();
}
async function logout(){
 if(active?.state==='issued'&&(version!==savedVersion||markVersion!==savedMarkVersion)){
  try{await persistDraft(false);}catch{}
  if(version!==savedVersion||markVersion!==savedMarkVersion){
   if(!confirm('存在未保存的答案，仍要退出吗？'))return;
  }
 }
 clearSession();
}
$('login-form').addEventListener('submit',login);
$('reveal').addEventListener('click',()=>{$('token').type=$('token').type==='password'?'text':'password';$('reveal').textContent=$('token').type==='text'?'隐藏':'显示';});
$('logout').addEventListener('click',logout);
$('refresh').addEventListener('click',refreshStatus);
$('latest-action').addEventListener('click',openLatest);
$('back-study').addEventListener('click',leaveWorkout);
$('back-review').addEventListener('click',()=>{show('dashboard');refreshStatus();});
$('save-draft').addEventListener('click',()=>{clearTimeout(autosaveTimer);persistDraft(false).catch(()=>{});});
$('submit').addEventListener('click',submitPaper);
$('article-text').addEventListener('pointerup',captureSelection);
$('article-text').addEventListener('keyup',captureSelection);
$('article-text').addEventListener('touchend',captureSelection,{passive:true});
window.addEventListener('pagehide',()=>{clearTimeout(autosaveTimer);});
show('gate');
