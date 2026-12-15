'use strict';
(function(){
const clamp=(n,a,b)=>Math.max(a,Math.min(b,Number.isFinite(+n)?+n:a));
const iso=x=>typeof x==='string'&&!Number.isNaN(Date.parse(x))?x:null;
function blankProgress() {
  return {marks:[],qMarks:[],studyItems:[],answers:{},responses:{},confidence:{},startedAt:null,reading:{elapsedMs:0,runningSince:null},qTimers:{},paragraphMs:{},evidence:[],activeQuestion:1};
}
function questionKind(q){return q&&q.kind==="text"?"text":"choice"}
function normalizeProgress(input, old, questions, pCount) {
  input = input && typeof input === "object" ? input : {};
  old = old && typeof old === "object" ? old : blankProgress();
  questions = Array.isArray(questions) ? questions : [];
  const qCount=questions.length,out=blankProgress();
  out.startedAt = iso(old.startedAt) || iso(input.startedAt);

  const marks = Array.isArray(input.marks) ? input.marks : (Array.isArray(old.marks) ? old.marks : []);
  out.marks = marks.slice(0,300).filter(m =>
    m && Number.isInteger(m.p) && m.p>=0 && m.p<pCount &&
    Number.isInteger(m.s) && Number.isInteger(m.e) && m.s>=0 && m.e>m.s &&
    ["core","logic","prep","hard","center"].includes(m.k)
  ).map(m=>({p:m.p,s:m.s,e:m.e,k:m.k,t:Number.isFinite(+m.t)?+m.t:0}));

  const qMarks = Array.isArray(input.qMarks) ? input.qMarks : (Array.isArray(old.qMarks) ? old.qMarks : []);
  out.qMarks=qMarks.slice(0,400).filter(m=>{
    if(!m||!Number.isInteger(m.q)||m.q<1||m.q>qCount||!["prompt","A","B","C","D"].includes(m.field)||!["core","logic","prep","hard","center"].includes(m.k)||!Number.isInteger(m.s)||!Number.isInteger(m.e)||m.s<0||m.e<=m.s)return false;
    const q=questions[m.q-1]||{},text=m.field==="prompt"?(q.prompt||""):(q.options?.[m.field]||"");
    return m.e<=String(text).length;
  }).map(m=>({q:m.q,field:m.field,s:m.s,e:m.e,k:m.k,t:Number.isFinite(+m.t)?+m.t:0}));

  const study = Array.isArray(input.studyItems) ? input.studyItems : (Array.isArray(old.studyItems) ? old.studyItems : []);
  out.studyItems=study.slice(0,300).filter(m=>{
    if(!m||!["vocab","phrase"].includes(m.type)||!["passage","question"].includes(m.scope)||!Number.isInteger(m.s)||!Number.isInteger(m.e)||m.s<0||m.e<=m.s)return false;
    if(m.scope==="passage")return Number.isInteger(m.p)&&m.p>=0&&m.p<pCount&&m.e<=String(m.passageText||"").length?true:(Number.isInteger(m.p)&&m.p>=0&&m.p<pCount);
    if(!Number.isInteger(m.q)||m.q<1||m.q>qCount||!["prompt","A","B","C","D"].includes(m.field))return false;
    const q=questions[m.q-1]||{},text=m.field==="prompt"?(q.prompt||""):(q.options?.[m.field]||"");return m.e<=String(text).length;
  }).map(m=>m.scope==="passage"?({type:m.type,scope:"passage",p:m.p,s:m.s,e:m.e,group:typeof m.group==="string"?m.group.slice(0,64):"",t:Number.isFinite(+m.t)?+m.t:0}):({type:m.type,scope:"question",q:m.q,field:m.field,s:m.s,e:m.e,group:typeof m.group==="string"?m.group.slice(0,64):"",t:Number.isFinite(+m.t)?+m.t:0}));

  const ans = input.answers && typeof input.answers==="object" ? input.answers : (old.answers||{});
  for(const [k,v] of Object.entries(ans)){const n=+k;if(Number.isInteger(n)&&n>=1&&n<=qCount&&questionKind(questions[n-1])==="choice"&&["A","B","C","D"].includes(v))out.answers[k]=v}

  const rsp = input.responses && typeof input.responses==="object" ? input.responses : (old.responses||{});
  for(const [k,v] of Object.entries(rsp)){const n=+k;if(Number.isInteger(n)&&n>=1&&n<=qCount&&questionKind(questions[n-1])==="text"&&typeof v==="string")out.responses[k]=v.slice(0,12000)}

  const conf = input.confidence && typeof input.confidence==="object" ? input.confidence : (old.confidence||{});
  for(const [k,v] of Object.entries(conf)){const n=+k,c=+v;if(Number.isInteger(n)&&n>=1&&n<=qCount&&[1,2,3].includes(c))out.confidence[k]=c}

  const rd = input.reading && typeof input.reading==="object" ? input.reading : (old.reading||{});
  out.reading={elapsedMs:clamp(rd.elapsedMs,0,43200000),runningSince:iso(rd.runningSince)};

  const qt = input.qTimers && typeof input.qTimers==="object" ? input.qTimers : (old.qTimers||{});
  for(const [k,t] of Object.entries(qt)){
    const n=+k;if(!Number.isInteger(n)||n<1||n>qCount||!t||typeof t!=="object")continue;
    out.qTimers[k]={startedAt:iso(t.startedAt),elapsedMs:clamp(t.elapsedMs,0,21600000),runningSince:iso(t.runningSince),
      firstCompleteMs:t.firstCompleteMs==null?null:clamp(t.firstCompleteMs,0,21600000),completedAt:iso(t.completedAt),
      revisionCount:Math.floor(clamp(t.revisionCount,0,100))};
  }

  const pm = input.paragraphMs && typeof input.paragraphMs==="object" ? input.paragraphMs : (old.paragraphMs||{});
  for(const [k,v] of Object.entries(pm)){const p=+k;if(Number.isInteger(p)&&p>=0&&p<pCount)out.paragraphMs[k]=clamp(v,0,43200000)}

  const ev = Array.isArray(input.evidence) ? input.evidence : (Array.isArray(old.evidence)?old.evidence:[]);
  out.evidence = ev.slice(0,120).filter(e =>
    e && Number.isInteger(e.q) && e.q>=1 && e.q<=qCount &&
    ["general","A","B","C","D"].includes(e.target) &&
    Number.isInteger(e.p) && e.p>=0 && e.p<pCount &&
    Number.isInteger(e.s) && Number.isInteger(e.e) && e.s>=0 && e.e>e.s
  ).map(e=>({q:e.q,target:e.target,p:e.p,s:e.s,e:e.e,group:typeof e.group==="string"?e.group.slice(0,64):"",t:Number.isFinite(+e.t)?+e.t:0}));

  out.activeQuestion=Math.floor(clamp(input.activeQuestion??old.activeQuestion??1,1,Math.max(1,qCount)));
  return out;
}

function dwellDiagnostics(progress,pCount){
  const rows=[];for(let p=0;p<pCount;p++)rows.push({paragraph:p+1,ms:Number(progress.paragraphMs?.[String(p)]||0)});
  const nz=rows.map(r=>r.ms).filter(Boolean).sort((a,b)=>a-b),median=nz.length?nz[Math.floor(nz.length/2)]:0,threshold=Math.max(45000,median*1.5);
  const hard=new Set((progress.marks||[]).filter(m=>m.k==="hard").map(m=>m.p+1));
  return rows.sort((a,b)=>b.ms-a.ms).slice(0,3).map(r=>({...r,highDwell:r.ms>=threshold&&r.ms>=45000,hardMarked:hard.has(r.paragraph),
    priority:r.ms>=threshold&&r.ms>=45000&&hard.has(r.paragraph)?"high":r.ms>=threshold&&r.ms>=45000?"candidate":hard.has(r.paragraph)?"manual":"normal"}));
}

function signalRanges(text,specs){
  text=String(text||"");const low=text.toLowerCase(),out=[];
  for(const spec of specs){
    const term=spec[0].toLowerCase(),category=spec[1];let from=0;
    while(true){const i=low.indexOf(term,from);if(i<0)break;
      const before=i===0?" ":low[i-1],after=i+term.length>=low.length?" ":low[i+term.length];
      const needsBoundary=/^[a-z]/.test(term)&&/[a-z]$/.test(term);
      if(!needsBoundary||(!/[a-z]/.test(before)&&!/[a-z]/.test(after)))out.push({term:text.slice(i,i+term.length),norm:term,category,s:i,e:i+term.length});
      from=i+Math.max(1,term.length);
    }
  }
  return out.sort((x,y)=>x.s-y.s||x.e-y.e);
}
function markCounts(marks){
  const c={core:0,logic:0,hard:0,total:0};for(const m of marks||[]){if(c[m.k]!=null)c[m.k]++;c.total++}return c;
}
function signalDiagnostics(text,marks,specs){
  return signalRanges(text,specs).map(sig=>{
    const hits=(marks||[]).filter(m=>Math.max(m.s,sig.s)<Math.min(m.e,sig.e));
    return {term:sig.term,category:sig.category,marked:hits.length>0,markKinds:[...new Set(hits.map(h=>h.k))]};
  });
}
function questionAttention(q,index,progress,correct,user){
  const qn=index+1,all=(progress.qMarks||[]).filter(m=>m.q===qn);
  const promptMarks=all.filter(m=>m.field==="prompt"),fields={};
  for(const f of ["A","B","C","D"])fields[f]=all.filter(m=>m.field===f);
  const promptSpecs=[
    ["not","negation"],["except","negation"],["least","negation"],
    ["most likely","scope"],["mainly","scope"],["primarily","scope"],["best","scope"],["most","scope"],
    ["infer","reasoning"],["inferred","reasoning"],["imply","reasoning"],["implied","reasoning"],["suggest","reasoning"],["suggested","reasoning"],
    ["attitude","task"],["purpose","task"],["function","task"],["closest in meaning","task"],["according to","task"]
  ];
  const optionSpecs=[
    ["always","absolute"],["never","absolute"],["completely","absolute"],["entirely","absolute"],["solely","absolute"],
    ["only","absolute"],["all","absolute"],["none","absolute"],["must","absolute"],["impossible","absolute"],["incapable","absolute"],
    ["generally","scope"],["mainly","scope"],["substantially","scope"]
  ];
  const promptSignals=signalDiagnostics(q.prompt||"",promptMarks,promptSpecs);
  const optionSignals={};
  for(const f of ["A","B","C","D"])optionSignals[f]=signalDiagnostics(q.options?.[f]||"",fields[f],optionSpecs);
  const missedPromptSignals=promptSignals.filter(x=>!x.marked);
  const selectedMarks=fields[user]||[],correctMarks=fields[correct]||[];
  const hardPrompt=promptMarks.some(m=>m.k==="hard");
  const hardOptions=["A","B","C","D"].filter(f=>fields[f].some(m=>m.k==="hard"));
  const highInvestmentWrong=!!(user&&correct&&user!==correct&&selectedMarks.some(m=>m.k==="core"||m.k==="logic"));
  const unmarkedAbsoluteInSelected=(optionSignals[user]||[]).filter(x=>x.category==="absolute"&&!x.marked);
  return {
    prompt:markCounts(promptMarks),
    options:Object.fromEntries(["A","B","C","D"].map(f=>[f,markCounts(fields[f])])),
    promptSignals,
    missedPromptSignals,
    optionSignals,
    selectedOption:user||"",
    selectedOptionMarks:markCounts(selectedMarks),
    correctOptionMarks:markCounts(correctMarks),
    hardPrompt,hardOptions,highInvestmentWrong,unmarkedAbsoluteInSelected
  };
}
function studyReviewFor(x){
  const items=x.progress?.studyItems||[],questions=Array.isArray(x.questions)?x.questions:[],passage=Array.isArray(x.passage)?x.passage:[],seen=new Set(),out=[];
  for(const m of items){
    const gid=m.group||[m.type,m.scope,m.p??"",m.q??"",m.field??"",m.s,m.e].join(":");
    if(seen.has(gid))continue;seen.add(gid);
    if(m.scope==="question"){
      const q=questions[(m.q||1)-1]||{},text=m.field==="prompt"?(q.prompt||""):(q.options?.[m.field]||"");
      out.push({type:m.type,location:"Q"+m.q+" "+(m.field==="prompt"?"题干":m.field+"项"),text:String(text).slice(m.s,m.e)});
      continue;
    }
    const segs=items.filter(z=>(z.group||"")===gid&&z.scope==="passage").sort((a,b)=>a.p-b.p||a.s-b.s);
    if(segs.length){
      const text=segs.map(z=>String(passage[z.p]||"").slice(z.s,z.e)).join(segs.length>1?" … ":"");
      out.push({type:m.type,location:segs.length>1?("P"+(segs[0].p+1)+"–P"+(segs[segs.length-1].p+1)):("P"+(m.p+1)),text});
    }
  }
  return out.slice(0,100);
}
function resultFor(x){
  const sol=x.solution||{},questions=Array.isArray(x.questions)?x.questions:[],objective=questions.map((q,i)=>({q,i})).filter(z=>questionKind(z.q)==="choice"&&sol.answers?.[String(z.i+1)]);
  const attentionSummary={promptSignals:0,promptSignalsMarked:0,missedCueQuestions:[],highInvestmentWrong:[],hardPromptQuestions:[],hardOptionQuestions:[]};
  const analysis=questions.map((q,i)=>{
    const n=String(i+1),e=(sol.explanations||{})[n]||{},kind=questionKind(q),correct=kind==="choice"?(sol.answers||{})[n]||"":"",user=kind==="choice"?(x.progress?.answers?.[n]||""):(x.progress?.responses?.[n]||"");
    const ev=(x.progress?.evidence||[]).filter(v=>v.q===i+1),expected=Array.isArray(e.paragraphs)?e.paragraphs.filter(Number.isInteger):[];
    const choice=x.progress?.answers?.[n]||"",userParas=[...new Set(ev.filter(v=>v.target==="general"||v.target===choice).map(v=>v.p+1))],t=x.progress?.qTimers?.[n]||{};
    const attention=kind==="choice"?questionAttention(q,i,x.progress||blankProgress(),correct,user):null;
    if(attention){
      attentionSummary.promptSignals+=attention.promptSignals.length;
      attentionSummary.promptSignalsMarked+=attention.promptSignals.filter(z=>z.marked).length;
      if(attention.missedPromptSignals.length)attentionSummary.missedCueQuestions.push(i+1);
      if(attention.highInvestmentWrong)attentionSummary.highInvestmentWrong.push(i+1);
      if(attention.hardPrompt)attentionSummary.hardPromptQuestions.push(i+1);
      if(attention.hardOptions.length)attentionSummary.hardOptionQuestions.push(i+1);
    }
    return {kind,questionType:q.questionType||"",difficultyLevel:q.difficultyLevel??null,difficultyReason:q.difficultyReason||"",correct,user,confidence:x.progress?.confidence?.[n]||null,evidence:e.evidence||"",evidenceZh:e.evidenceZh||"",why:e.why||"",wrong:e.wrong||{},skill:e.skill||"",referenceAnswer:e.referenceAnswer||"",optionEvidence:e.optionEvidence&&typeof e.optionEvidence==="object"?e.optionEvidence:{},rubric:Array.isArray(e.rubric)?e.rubric:[],
      expectedParagraphs:expected,userEvidenceParagraphs:userParas,evidenceHit:expected.length?userParas.some(p=>expected.includes(p)):null,firstAnswerMs:t.firstCompleteMs??null,revisions:t.revisionCount||0,attention};
  });
  const objectiveScore=objective.reduce((z,o)=>z+(x.progress?.answers?.[String(o.i+1)]===sol.answers?.[String(o.i+1)]),0);
  return {score:objectiveScore,objectiveTotal:objective.length,completedAt:x.completedAt,expiresAt:x.expiresAt,reviewedAt:x.reviewedAt||null,analysis,vocab:sol.vocab||[],phrases:sol.phrases||[],highFrequencyWords:sol.highFrequencyWords||[],sentencePatterns:sol.sentencePatterns||[],memoryRecommendations:sol.memoryRecommendations||[],sentences:sol.sentences||[],recap:sol.recap||"",
    diagnostics:{readingMs:x.progress?.reading?.elapsedMs||0,paragraphTop:dwellDiagnostics(x.progress||blankProgress(),(x.passage||[]).length),questionAttention:attentionSummary},studyReview:studyReviewFor(x)};
}

const LETTERS=['A','B','C','D'];
function layout(article){
 if(typeof article!=='string'||!article.trim()||article.length>20000)throw Error('文章格式错误');
 const parts=[],re=/\r?\n[ \t]*\r?\n/g;let at=0,m;
 while((m=re.exec(article))){if(m.index>at)parts.push({text:article.slice(at,m.index),offset:at});at=m.index+m[0].length;}
 if(at<article.length)parts.push({text:article.slice(at),offset:at});
 return parts;
}
function localSpan(article,parts,span){
 if(!span||!Number.isInteger(span.start)||!Number.isInteger(span.end)||span.start<0||span.end<=span.start)return null;
 const chars=Array.from(article);if(span.end>chars.length||chars.slice(span.start,span.end).join('')!==span.quote)return null;
 const s=chars.slice(0,span.start).join('').length,e=chars.slice(0,span.end).join('').length;
 const p=parts.findIndex(x=>s>=x.offset&&e<=x.offset+x.text.length);
 return p<0?null:{p,s:s-parts[p].offset,e:e-parts[p].offset};
}
function globalSpan(article,parts,m){
 const p=parts[m?.p];if(!p||!Number.isInteger(m.s)||!Number.isInteger(m.e)||m.s<0||m.e<=m.s||m.e>p.text.length)return null;
 const quote=p.text.slice(m.s,m.e),start=Array.from(article.slice(0,p.offset+m.s)).length,end=start+Array.from(quote).length;
 return end-start<=1000?{start,end,quote}:null;
}
function readPacket(packet,completed){
 if(!packet||typeof packet.id!=='string'||!/^[A-Za-z0-9_-]{16,80}$/.test(packet.id)||packet.exam!=='english_1'||packet.kind!=='reading'||!['L3','L4','L5'].includes(packet.difficulty)||!Array.isArray(packet.questions)||packet.questions.length!==5)throw Error('题包结构错误');
 const parts=layout(packet.article),questions=packet.questions.map((q,i)=>{
  if(q.id!==i+1||typeof q.stem!=='string'||!LETTERS.every(k=>typeof q.options?.[k]==='string'))throw Error('题目结构错误');
  const out={kind:'choice',questionType:q.type,prompt:q.stem,options:Object.fromEntries(LETTERS.map(k=>[k,q.options[k]])),difficultyLevel:Number(packet.difficulty[1])};
  const v=localSpan(packet.article,parts,q.wordTarget);if(v)out.wordTarget=v;
  if(completed){if(typeof q.promptZh==='string')out.promptZh=q.promptZh;if(q.optionsZh&&typeof q.optionsZh==='object')out.optionsZh=Object.fromEntries(LETTERS.map(k=>[k,String(q.optionsZh[k]||'')]));}
  return out;
 });
 const translations=parts.map(()=>[]);
 if(completed&&Array.isArray(packet.sentences))for(const sentence of packet.sentences){const loc=localSpan(packet.article,parts,sentence);if(loc&&typeof sentence.zh==='string')translations[loc.p].push(sentence.zh);}
 return {id:packet.id,title:String(packet.title||'英语一阅读'),exerciseType:'reading',source:{media:String(packet.source?.publisher||'训练材料'),date:String(packet.source?.date||'')},passage:parts.map(p=>p.text),questions,sentenceTranslations:completed?translations:[],wordCount:(packet.article.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)||[]).length,difficulty:'English I '+packet.difficulty,difficultyLevel:Number(packet.difficulty[1]),completedAt:null};
}
function solutionFor(packet){
 const parts=layout(packet.article),answers={},explanations={};
 for(const q of packet.questions){
  if(!LETTERS.includes(q.answer)||!LETTERS.every(k=>typeof q.analysis?.[k]==='string')||!localSpan(packet.article,parts,q.evidence))throw Error('正式解析结构错误');
  answers[q.id]=q.answer;
  const loc=localSpan(packet.article,parts,q.evidence);
  const matching=(packet.sentences||[]).find(s=>s.quote===q.evidence.quote&&s.start===q.evidence.start&&s.end===q.evidence.end);
  const opt={};for(const k of LETTERS){const raw=q.optionEvidence?.[k];if(raw&&localSpan(packet.article,parts,raw))opt[k]={evidence:raw.quote};}
  explanations[q.id]={evidence:q.evidence.quote,evidenceZh:matching?.zh||'',why:q.analysis[q.answer],wrong:Object.fromEntries(LETTERS.filter(k=>k!==q.answer).map(k=>[k,q.analysis[k]])),paragraphs:[loc.p+1],optionEvidence:opt};
 }
 return {answers,explanations,vocab:(packet.vocabulary||[]).map(v=>String(v.word)+' — '+String(v.zh)),phrases:Array.isArray(packet.phrases)?packet.phrases:[],highFrequencyWords:[],sentencePatterns:[],memoryRecommendations:[],recap:''};
}
function normalized(p,packet){
 const x=readPacket(packet,false),n=normalizeProgress(p,blankProgress(),x.questions,x.passage.length);
 n.marks=n.marks.filter(m=>m.e<=x.passage[m.p].length);
 n.evidence=n.evidence.filter(m=>m.e<=x.passage[m.p].length);
 n.studyItems=n.studyItems.filter(m=>m.scope!=='passage'||m.e<=x.passage[m.p].length);
 n.reading.runningSince=null;for(const t of Object.values(n.qTimers))t.runningSince=null;
 return n;
}
function serverMarks(packet,p){
 const parts=layout(packet.article),out={};
 for(let q=1;q<=5;q++){
  const selected=p.answers[q],rows=p.evidence.filter(m=>m.q===q&&(m.target==='general'||m.target===selected));
  rows.sort((a,b)=>Number(b.target===selected)-Number(a.target===selected)||a.p-b.p||a.s-b.s);
  for(const m of rows){const s=globalSpan(packet.article,parts,m);if(s){out[q]=s;break;}}
 }return out;
}
function mappedResult(packet,p,completed,reviewed){
 const x=readPacket(packet,true);x.solution=solutionFor(packet);x.progress=p;x.completedAt=completed||true;x.reviewedAt=reviewed||null;x.expiresAt=null;
 const result=resultFor(x);
 for(const a of result.analysis)if(!a.userEvidenceParagraphs.length)a.evidenceHit=null;
 return result;
}
function describeStatus(status,today){
 if(typeof status?.history_verified!=='boolean'||!['L3','L4','L5'].includes(status.level)||!status.inventory||!status.decision)throw Error('主机状态结构异常');
 const d=status.decision,latest=status.latest, counts=status.inventory;
 const n=['L3','L4','L5'].reduce((s,k)=>{if(!Number.isInteger(counts[k])||counts[k]<0)throw Error('库存结构异常');return s+counts[k];},0);
 const names={AUTHORITATIVE_HISTORY_UNVERIFIED:'历史学习记录尚未核验，正式发卷锁定。',UNFINISHED_EXISTING:'有未完成的正式练习，先完成作答或复盘。',ALREADY_ISSUED_TODAY:'今天已发过正式试卷。',LOW_SCORE:'需先完成低分专项纠错。',NO_APPROVED_MATCH:'当前难度没有通过独立审校的待发题包。',HISTORY_INVALID:'历史记录异常，暂停发卷。',SCORE_INVALID:'历史成绩异常，暂停发卷。',CONFIG_INVALID:'主机发卷配置异常。',DATE_INVALID:'服务器日期异常。',HOLD_COOLDOWN:'未达到发卷间隔。',HOLD_QUOTA:'已达到滚动周期训练上限。'};
 const reason=!status.history_verified?names.AUTHORITATIVE_HISTORY_UNVERIFIED:d.action==='ISSUE_PROPOSAL'?'已存在合格候选，但尚未取得正式发卷回执。':(names[d.reason]||'正式发卷状态：'+String(d.action||'UNKNOWN')+' / '+String(d.reason||'未返回原因'));
 if(latest!==null&&latest!==undefined&&(!latest.id||!['issued','submitted','reviewed'].includes(latest.state)||typeof latest.issued_date!=='string'))throw Error('正式卷状态异常');
 return {reason,stock:n,latest:latest||null,issuedToday:!!latest&&latest.issued_date===today,level:status.level,canOpen:!!latest};
}
function validPracticeDate(value,today){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value>today)return false;
 const ms=Date.parse(value+'T00:00:00Z');
 return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===value;
}
function recentPracticeDates(today,n=14){
 if(!validPracticeDate(today,today))return [];
 const ms=Date.parse(today+'T00:00:00Z');
 return Array.from({length:n},(_,i)=>new Date(ms-i*86400000).toISOString().slice(0,10));
}
function earliestPractice(value,today){
 if(!validPracticeDate(value,today))return null;
 return new Date(Date.parse(value+'T23:59:59+08:00')+172800000).toISOString();
}
if(typeof module!=='undefined'&&module.exports){module.exports={layout,localSpan,globalSpan,readPacket,normalized,serverMarks,mappedResult,describeStatus,validPracticeDate,recentPracticeDates,earliestPractice};return;}
const $=id=>document.getElementById(id);
let token='',sso=false,rememberedDevice=false,packet=null,legacy=null,officialState='',completed=null,reviewed=null,pending=false,chain=Promise.resolve(),mounted=false,latest=null,studyRevision=0,cloudPending=false,reviewSubmission=null,officialRecord=null;
// Preserve V5.2 official drafts only; never read public or candidate keys.
const key=()=> 'ave-unified-v52:official:'+packet.id;
function stored(){try{return JSON.parse(localStorage.getItem(key())||'null')}catch{return null}}
function saveLocal(p){
 try{localStorage.setItem(key(),JSON.stringify({progress:p,completed,reviewed,pending,cloudPending,studyRevision}));return true;}catch{throw Error('完整勾画本机保存失败，请勿关闭页面');}
}
async function sessionCall(action,fields={}){
 const r=await fetch('/reader-sso-v61.php',{method:'POST',headers:{'Content-Type':'application/json','X-Ave-Reader-Session':'v57'},body:JSON.stringify({action,...fields}),credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!(r.headers.get('content-type')||'').toLowerCase().includes('application/json'))throw Error('HOST_NON_JSON');
 const j=await r.json();if(!r.ok||j.ok!==true){if(j.error==='SESSION_EXPIRED')sso=false;throw Error(j.error||'SESSION_REJECTED')}return j.data;
}
async function deviceRequest(action,value='',days=null){
 const headers={'Content-Type':'application/json','X-Ave-Reader-Session':'v61-device'};
 if(value){headers.Authorization='Bearer '+value;headers['X-Ave-Reader-Authorization']=headers.Authorization;}
 const r=await fetch('/reader-device-v61.php',{method:'POST',headers,body:JSON.stringify(action==='enable'?{action,days}:{action}),credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(18000)});
 if(!/application\/json/i.test(r.headers.get('content-type')||''))throw Error('DEVICE_UNAVAILABLE');
 const j=await r.json();if(!r.ok||j.ok!==true)throw Error(j.error||'DEVICE_UNAVAILABLE');return j.data;
}
async function sessionResponse(action,fields={}){
 const data=await sessionCall(action,fields);
 return new Response(JSON.stringify({ok:true,data}),{status:200,headers:{'Content-Type':'application/json'}});
}
async function service(op,data={}){
 if(sso)return sessionCall('api',{op,data});
 if(!token)throw Error('AUTH_REQUIRED');
 const header='Bearer '+token;
 const r=await fetch('/reader-api-v48.php',{method:'POST',headers:{'Content-Type':'application/json','Authorization':header,'X-Ave-Reader-Authorization':header},body:JSON.stringify({op,data}),credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!(r.headers.get('content-type')||'').toLowerCase().includes('application/json'))throw Error('主机没有返回 JSON（HTTP '+r.status+'）');
 const d=await r.json();if(!r.ok||d.ok!==true)throw Error(d.error||'HTTP '+r.status);return d.data;
}
async function studyRequest(fields){
 const headers={'Content-Type':'application/json','X-Ave-Reader-Session':'v61'};
 if(!sso){headers.Authorization='Bearer '+token;headers['X-Ave-Reader-Authorization']=headers.Authorization;}
 const r=await fetch('/reader-study-v61-closeout.php',{method:'POST',headers,body:JSON.stringify({id:packet.id,...fields}),credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!/application\/json/i.test(r.headers.get('content-type')||''))throw Error('HOST_NON_JSON');
 const j=await r.json();if(!r.ok||j.ok!==true)throw Error(j.error||'STUDY_SYNC_FAILED');return j.data;
}
async function syncStudy(p){
 const {answers,responses,...progress}=p;
 cloudPending=true;saveLocal(p);
 const d=await studyRequest({action:'save',revision:studyRevision,progress,answers:officialState==='issued'?answers:{},marks:officialState==='issued'?serverMarks(packet,p):{}});
 if(d?.saved!==true||d.revision!==studyRevision+1)throw Error('STUDY_RECEIPT_INVALID');
 studyRevision=d.revision;cloudPending=false;pending=false;saveLocal(p);
}
function reviewPanel(){
 if(!completed||!packet||$('ave-written-review'))return;
 const record=officialRecord,done=record.state==='reviewed';
 const wrong=packet.questions.filter(q=>record.answers[q.id]!==q.answer);
 const low=done&&record.score<=2,closed=record.remediation_completed===true;
 const make=(parent,tag,text,cls)=>{
  const el=document.createElement(tag);if(text!==undefined)el.textContent=text;
  if(cls)el.className=cls;parent.append(el);return el;
 };
 const review=document.createElement('section');review.id='ave-written-review';review.className='gate-card';
 $('analysis').after(review);
 const link=document.createElement('button');link.type='button';link.className='btn';
 link.textContent=low&&!closed?'去完成错题订正':done?'查看复盘反馈':'填写正式复盘材料';
 link.onclick=()=>($(low?'ave-remediation':'ave-written-review')||review).scrollIntoView({block:'start'});
 $('submitState').after(link);
 function field(parent,id,label,value,readonly){
  make(parent,'label',label).htmlFor=id;
  const f=make(parent,'textarea');f.id=id;f.rows=3;f.maxLength=600;f.readOnly=readonly;
  f.style.cssText='width:100%;box-sizing:border-box;font:inherit;color:inherit;background:var(--card,#fff);border:1px solid var(--line,#888);padding:8px;border-radius:8px;margin:4px 0 12px';
  f.value=value||'';return f;
 }
 function bind(parent,action,prior,controls,collect){
  let revision=prior?.revision??(prior?1:0);
  const isFix=action==='remediation_submit';
  const button=make(parent,'button',isFix?'提交错题订正':'提交复盘材料','btn primary');button.type='button';
  const note=make(parent,'p',prior?'已提交，等待独立评估。':'尚未提交。');note.setAttribute('role','status');
  const messages={EVIDENCE_REVISION_CONFLICT:'其他页面已更新材料。请先复制本页文字，再重新打开试卷核对。',CORRECTION_CHOICE_MISMATCH:'订正选项仍有误。请回到原题对照解析后再提交。',REVIEW_NOT_PENDING:'复盘状态已变，请重新打开试卷。',REMEDIATION_NOT_PENDING:'订正状态已变，请重新打开试卷。'};
  button.onclick=async()=>{
   for(const f of controls){
    if(f.tagName==='SELECT'?!f.value:Array.from(f.value.trim()).length<8){
     note.textContent=f.tagName==='SELECT'?'请逐题选择订正选项。':'每题至少写 8 个字，说明依据、判断或错因。';f.focus();return;
    }
   }
   button.disabled=true;for(const f of controls)f.disabled=true;
   try{
    const d=await studyRequest({action,revision,...collect()});
    if(d?.submitted!==true||d.assessment!=='pending'||!Number.isInteger(d.revision)||d.revision<1)throw Error('REVIEW_RECEIPT_INVALID');
    revision=d.revision;
    note.textContent=(isFix?'错题订正':'复盘材料')+'已保存至主机，等待独立评估。';
   }catch(e){note.textContent=messages[e.message]||('提交未确认：'+String(e.message).slice(0,100));}
   finally{button.disabled=false;for(const f of controls)f.disabled=false;}
  };
 }
 make(review,'h3','正式复盘材料');
 make(review,'p',done?'评估员已记录复盘。'+(record.review_quality_passed?'复盘质量达标。':'复盘质量未达标。'):'每题写出依据与判断，错题补充错因和修正思路。提交不等于通过独立评估。');
 if(done&&record.review_reason)make(review,'p','评估反馈：'+record.review_reason);
 const fields=[];
 const host=done?make(review,'details'):review;if(done)make(host,'summary','查看已交复盘材料');
 for(const q of packet.questions){
  const n=q.id,bad=record.answers[n]!==q.answer;
  fields.push(field(host,'ave-review-note-'+n,'第 '+n+' 题 · '+(bad?'错题：依据、错因及修正思路':'依据与判断'),reviewSubmission?.notes?.[n],done));
 }
 if(!done)bind(review,'review_submit',reviewSubmission,fields,()=>({notes:Object.fromEntries(fields.map((f,i)=>[i+1,f.value.trim()]))}));
 if(!low)return;
 const section=document.createElement('section');section.id='ave-remediation';section.className='gate-card';review.before(section);
 make(section,'h3','低分专项订正 · '+wrong.length+' 道错题');
 make(section,'p',closed?'评估员已确认订正，原成绩保持不变。':'对照已公开的解析，重选并解释错误。这里不是盲测，不改变原分；独立评估员确认前不会解除低分限制。');
 if(closed&&record.remediation_reason)make(section,'p','订正反馈：'+record.remediation_reason);
 const prior=record.learner_remediation_submission;
 if(closed&&!prior)return;
 const rows=[],controls=[];
 for(const q of wrong){
  const n=q.id,prev=prior?.items?.[n];const box=make(section,'div');
  make(box,'h4','第 '+n+' 题 · 原选 '+record.answers[n]);
  make(box,'p',q.stem);
  for(const k of LETTERS)make(box,'div',k+'. '+q.options[k]);
  const detail=make(box,'details');make(detail,'summary','对照原文依据和解析');
  make(detail,'p',q.evidence.quote);make(detail,'p',q.analysis[q.answer]);make(detail,'p',q.analysis[record.answers[n]]);
  make(box,'label','订正选项 ').htmlFor='ave-fix-choice-'+n;
  const sel=make(box,'select');sel.id='ave-fix-choice-'+n;sel.disabled=closed;
  sel.style.cssText='min-height:42px;font:inherit;margin:8px 0';
  sel.add(new Option('请选择',''));for(const v of LETTERS)sel.add(new Option(v,v));
  sel.value=prev?.choice||'';make(box,'br');
  const reason=field(box,'ave-fix-reason-'+n,'原文依据、错因与改法',prev?.reason,closed);
  controls.push(sel,reason);rows.push({n,sel,reason});
 }
 if(!closed)bind(section,'remediation_submit',prior,controls,()=>({items:Object.fromEntries(rows.map(r=>[r.n,{choice:r.sel.value,reason:r.reason.value.trim()}]))}));
}
function mergeRecordMarks(p,marks){
 const parts=layout(packet.article);
 for(const [q,m] of Object.entries(marks||{})){const loc=localSpan(packet.article,parts,m);if(loc&&!p.evidence.some(e=>e.q===+q&&e.p===loc.p&&e.s===loc.s&&e.e===loc.e))p.evidence.push({...loc,q:+q,target:'general',t:0});}
 return p;
}
function prepare(p,full){
 legacy=readPacket(packet,full);legacy.progress=p;legacy.completedAt=completed;legacy.expiresAt=null;
 if(full){const result=mappedResult(packet,p,completed,reviewed);legacy.result=result;}
}
function hydrateResult(data,p){
 if(!data?.packet||data.packet.id!==packet.id||!data.record||!['submitted','reviewed'].includes(data.record.state))throw Error('主机交卷结果未确认');
 officialRecord=data.record;reviewSubmission=data.record.learner_review_submission||null;
 packet=data.packet;officialState=data.record.state;completed=data.record.completedAt||data.record.completed_at||true;
 if(data.record.state==='reviewed'&&!reviewed)reviewed=data.record.reviewedAt||data.record.reviewed_at||true;
 p=normalized(p,packet);p.answers=data.record.answers||{};mergeRecordMarks(p,data.record.evidence_marks);
 const result=mappedResult(packet,p,completed,reviewed);
 if(!Number.isInteger(data.record.score)||result.score!==data.record.score)throw Error('主机评分与解析不一致');
 const fresh=readPacket(packet,true);Object.assign(legacy||{},fresh,{progress:p,completedAt:completed,expiresAt:null,result});if(!legacy)legacy={...fresh,progress:p,completedAt:completed,expiresAt:null,result};pending=false;saveLocal(p);return result;
}
async function writeOfficial(p){
 if(officialState!=='issued')throw Error('正式试卷已交卷');
 await syncStudy(p);
}
function request(path,options={}){
 if((!token&&!sso)||!packet||!legacy)return Promise.reject(Error('AUTH_REQUIRED'));
 if(path==='/api/ave-current')return Promise.resolve({exercise:legacy,...(legacy.result?{result:legacy.result}:{})});
 const action=String(path).match(/^\/api\/ave-current\/(save|annotations|submit|reviewed)$/)?.[1];if(!action||options.method!=='POST')return Promise.reject(Error('不支持的阅读操作'));
 let input;try{input=JSON.parse(options.body||'{}')}catch{return Promise.reject(Error('请求格式错误'))}
 const op=async()=>{
  let p=normalized(action==='annotations'?{...legacy.progress,...input}:input.progress||legacy.progress,packet);
  if(action==='reviewed'){
   if(!completed)throw Error('必须先交卷');
   reviewed=new Date().toISOString();await syncStudy(p);reviewPanel();return {reviewedAt:reviewed};
  }
  if(action==='annotations'){
   if(!completed)throw Error('尚未交卷');
   p.answers={...legacy.progress.answers};legacy.progress=p;await syncStudy(p);return {saved:true};
  }
  if(completed)throw Error('试卷已交卷，不允许更改答案');
  // Original UI owns its in-memory progress; normalize a detached snapshot for persistence.
  pending=true;saveLocal(p);
  if(action==='save'){await writeOfficial(p);return {saved:true}}
  if(Object.keys(p.answers).length!==5||![1,2,3,4,5].every(n=>LETTERS.includes(p.answers[n])))throw Error('请完成五道题');
  await writeOfficial(p);
  const receipt=await service('submit',{id:packet.id,answers:p.answers});
  if(receipt?.submitted!==true)throw Error('主机未确认交卷');
  officialState='submitted';const result=await service('result',{id:packet.id});const out=hydrateResult(result,p);reviewPanel();return out;
 };
 const next=chain.then(op);chain=next.catch(()=>{});return next;
}
window.AvePort={request};
function installFontControls(){
 const sizes=[18,20,21,23,25,27],key='ave-private-reading-font-v54';
 let value=21;try{const s=Number(localStorage.getItem(key));if(sizes.includes(s))value=s;}catch{}
 function apply(){document.documentElement.dataset.aveSize=String(value);for(const base of ['ave-font','ave-qfont']){$(base+'-value').textContent=String(value);$(base+'-down').disabled=value===sizes[0];$(base+'-up').disabled=value===sizes[sizes.length-1];}try{localStorage.setItem(key,String(value));}catch{}}
 for(const base of ['ave-font','ave-qfont']){$(base+'-down').onclick=()=>{value=sizes[Math.max(0,sizes.indexOf(value)-1)];apply()};$(base+'-up').onclick=()=>{value=sizes[Math.min(sizes.length-1,sizes.indexOf(value)+1)];apply()};}
 apply();
}
function mount(){
 if(mounted)throw Error('阅读工作区已打开');mounted=true;
 const workspace=$('ave-workspace'),note=document.createElement('details');note.id='ave-mode-note';
 const summary=document.createElement('summary');summary.textContent='私人正式训练 · 保存说明';const explanation=document.createElement('p');explanation.textContent='答案、勾画、信心、计时和收藏同步至私人主机。复盘材料提交后由评估员验收；若出现同步冲突，请保留本机草稿并重新打开。';note.append(summary,explanation);
 workspace.append(note,$('ave-legacy-template').content.cloneNode(true));
 $('ave-home').hidden=true;workspace.hidden=false;installFontControls();reviewPanel();
 const back=document.getElementById('ave-return');if(back)back.addEventListener('click',e=>{if(!confirm('返回概览？请先确认页面显示已保存，正式登录会话将结束。'))e.preventDefault()});
 const script=document.createElement('script');script.src='/reader-legacy-v54.js';script.onerror=()=>{note.textContent='原版阅读组件加载失败，请返回概览重新打开。'};document.body.append(script);
}
function todayShanghai(){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
 const get=k=>parts.find(x=>x.type===k)?.value;
 return get('year')+'-'+get('month')+'-'+get('day');
}
async function syncDeployedBank(){
 const note=$('ave-bank-sync');note.textContent='正在核对部署题库…';
 const auth='Bearer '+token;
 try{
  const r=sso?await sessionResponse('bank'):await fetch('/reader-bank-sync-v55.php',{method:'POST',headers:{'Content-Type':'application/json','Authorization':auth,'X-Ave-Reader-Authorization':auth},body:JSON.stringify({op:'sync_deployed_candidates'}),credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!(r.headers.get('content-type')||'').toLowerCase().includes('application/json'))throw Error('HOST_NON_JSON');
  const j=await r.json(),d=j.data;
  if(!r.ok||j.ok!==true)throw Error(j.error||'SYNC_REJECTED');
  if(d?.batch!=='20261201-bank-five-v1'||d.confirmed!==5||!Number.isInteger(d.imported)||d.imported<0||d.imported>5||d.status!=='candidate_inventory_only')throw Error('SYNC_RECEIPT_INVALID');
  note.textContent='主机已确认 5 套候选题（本次新增 '+d.imported+' 套），待独立审校；不等于正式发卷。';
 }catch(e){note.textContent='候选库存同步未确认：'+String(e.message).slice(0,100)+'。不影响已有正式练习。';}
}
async function syncReviewedPacket(){
 const note=$('ave-review-sync');note.textContent='正在核对审校题包…';
 try{
  const auth='Bearer '+token,r=sso?await sessionResponse('review'):await fetch('/reader-review-sync-v56.php',{method:'POST',headers:{'Content-Type':'application/json','Authorization':auth,'X-Ave-Reader-Authorization':auth},body:JSON.stringify({op:'sync_reviewed_packet'}),credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!(r.headers.get('content-type')||'').toLowerCase().includes('application/json'))throw Error('HOST_NON_JSON');
  const j=await r.json(),d=j.data;if(!r.ok||j.ok!==true||d?.batch!=='20261201-literacy-revision-02'||d.approved!==1||![0,1].includes(d.newly_published))throw Error(j.error||'REVIEW_RECEIPT_INVALID');
  note.textContent='主机已确认 1 套三模型独立审校合格题包（新增 '+d.newly_published+' 套）。正式发卷仍由历史与调度门禁决定。';
 }catch(e){note.textContent='审校题包同步未确认：'+String(e.message).slice(0,100);}
}
async function syncSecondReviewedPacket(){
 const note=$('ave-review-sync-r2');note.textContent='正在核对新增审校题包…';
 try{
  const headers={'Content-Type':'application/json','X-Ave-Reader-Session':'v61'};
  if(!sso){headers.Authorization='Bearer '+token;headers['X-Ave-Reader-Authorization']=headers.Authorization;}
  const r=await fetch('/reader-review-sync-v61-r2.php',{method:'POST',headers,body:JSON.stringify({action:'sync_second_review'}),credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!/application\/json/i.test(r.headers.get('content-type')||''))throw Error('HOST_NON_JSON');
  const j=await r.json(),d=j.data;
  if(!r.ok||j.ok!==true||d?.batch!=='20261203-biodiversity-reviewed-01'||d.approved!==1||![0,1].includes(d.newly_published))throw Error(j.error||'REVIEW_RECEIPT_INVALID');
  note.textContent='另一套独立审校题包已获主机批准（新增 '+d.newly_published+' 套）。未使用库存以主机学情为准。';
 }catch(e){note.textContent='新增题包同步未确认：'+String(e.message).slice(0,100);}
}
async function uploadLegacyArchive(){
 const input=$('ave-archive-file'),b=$('ave-archive-upload'),note=$('ave-archive-status'),file=input.files?.[0];
 if(!file||(!token&&!sso)){note.textContent='请先登录并选择归档文件。';return}
 if(file.size>120000){note.textContent='归档过大。';return}
 if(!confirm('保存旧统计到私人 MySQL？不删除旧站，不覆盖正式历史。'))return;
 b.disabled=true;
 try{
  const archive=JSON.parse(await file.text()),auth='Bearer '+token,r=sso?await sessionResponse('archive',{archive}):await fetch('/reader-history-archive-v56.php',{method:'POST',headers:{'Content-Type':'application/json','Authorization':auth,'X-Ave-Reader-Authorization':auth},body:JSON.stringify({op:'archive_legacy_stats',archive}),credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!(r.headers.get('content-type')||'').toLowerCase().includes('application/json'))throw Error('HOST_NON_JSON');
  const j=await r.json(),d=j.data;if(!r.ok||j.ok!==true||d?.stored!==true||d.scope!=='legacy_statistics_only')throw Error(j.error||'ARCHIVE_RECEIPT_INVALID');
  note.textContent='归档成功：'+d.stat_records+' 条统计、'+d.snapshot_metadata+' 条试卷元数据；未改变历史核验。';input.value='';
 }catch(e){note.textContent='归档未确认：'+String(e.message).slice(0,100);}
 finally{b.disabled=false;}
}
async function formalRequest(fields){
 const headers={'Content-Type':'application/json','X-Ave-Reader-Session':'v61'};
 if(!sso){headers.Authorization='Bearer '+token;headers['X-Ave-Reader-Authorization']=headers.Authorization;}
 const r=await fetch('/reader-formal-v61.php',{method:'POST',headers,body:JSON.stringify(fields),credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!(r.headers.get('content-type')||'').toLowerCase().includes('application/json'))throw Error('HOST_NON_JSON');
 const j=await r.json();if(!r.ok||j.ok!==true)throw Error(j.error||'FORMAL_REJECTED');return j.data;
}
function updateBaselineControls(){
 const date=$('ave-last-practice'),preset=$('ave-date-preset'),today=todayShanghai();
 date.max=today;
 if(preset.dataset.today!==today){
  preset.replaceChildren(new Option('请选择真实日期',''));
  for(const day of recentPracticeDates(today))preset.add(new Option(day,day));
  preset.dataset.today=today;
 }
 preset.value=recentPracticeDates(today).includes(date.value)?date.value:'';
 const earliest=earliestPractice(date.value,today),ok=!!earliest;
 $('ave-date-preview').textContent=ok?'按日期计算，最早可发卷：'+new Date(earliest).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})+'（北京时间）。最终以服务器为准。':'请选择最近一次实际阅读日期。';
 $('ave-baseline-apply').disabled=!ok||!$('ave-baseline-consent').checked;
}
async function confirmBaseline(){
 const b=$('ave-baseline-apply'),date=$('ave-last-practice').value,note=$('ave-formal-receipt');
 if(!$('ave-baseline-consent').checked||!validPracticeDate(date,todayShanghai())){note.textContent='请确认基线并选择最近阅读日期。';return}
 // Explicit checkbox plus user click is the required baseline consent.
 b.disabled=true;
 try{await formalRequest({action:'baseline',consent:'new-formal-baseline-preserve-legacy-v1',last_practice_date:date});await refresh();}
 catch(e){note.textContent='基线未确认：'+String(e.message).slice(0,100);}
 finally{updateBaselineControls();}
}
async function refresh(){
 const b=$('ave-refresh'),open=$('ave-open');b.disabled=true;open.disabled=true;latest=null;
 $('ave-status').textContent='正在读取主机正式学情…';
 try{
  const response=await formalRequest({action:'claim'}),raw=response.status,d=raw.decision;
  const data=describeStatus(raw,todayShanghai());
  $('ave-baseline').hidden=raw.history_verified;
  if(!raw.history_verified)updateBaselineControls();
  const note=$('ave-formal-receipt');
  note.textContent=response.receipt?.action==='ISSUED'?'服务器已正式发卷，可以打开试卷。':d.next_eligible_at?'最早允许下一次发卷：'+new Date(d.next_eligible_at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})+'（北京时间）':raw.history_verified?'正式发卷由主机调度决定。':'需要一次性确认新主机基线。';
  latest=data.latest;$('ave-decision').textContent=(data.issuedToday?'今日已有正式卷。':'当前未确认今日新卷。')+' '+data.reason;
  $('ave-stock').textContent='正式难度 '+data.level+'；审校合格未使用库存 '+data.stock+' 套。';
  $('ave-latest').textContent=latest?'最近正式卷：'+latest.issued_date+' · '+({issued:'未交卷',submitted:'已交卷，待正式复盘',reviewed:'正式复盘已完成'}[latest.state])+(Number.isInteger(latest.score)?' · '+latest.score+'/5':''):'主机未返回正式试卷。';
  const low=latest?.state==='reviewed'&&Number.isInteger(latest.score)&&latest.score<=2&&!latest.remediation_completed;
  if(low)$('ave-latest').textContent+=' · 待完成专项订正或等待评估员确认';
  open.disabled=!data.canOpen;open.textContent=low?'打开错题订正与复盘':latest?.state==='issued'?'继续正式试卷':latest?'查看最近正式卷与复盘':'暂无正式试卷';
  $('ave-status').textContent='状态已由 AVE 主机确认。';
  if(response.receipt?.action==='ISSUED')open.focus();
 }catch(e){$('ave-status').textContent='学情读取失败：'+String(e.message).slice(0,200);$('ave-decision').textContent='未知，禁止推断今日发卷情况。';$('ave-latest').textContent='';$('ave-stock').textContent='';}
 finally{b.disabled=false}
}
async function enterDashboard(){
 $('ave-login').hidden=true;$('ave-passkey-entry').hidden=true;$('ave-dashboard').hidden=false;
 $('ave-login-method').textContent=rememberedDevice?'已使用本浏览器记住的学习者身份。':sso?'已使用阅读器现有会话（不代表本页完成了新的 Passkey 验证）。':'已使用学习者令牌登录。';
 await syncDeployedBank();await syncReviewedPacket();await syncSecondReviewedPacket();await refresh();
}
async function resumePasskey(){
 const prefix='#ave-grant=',fragment=location.hash;
 try{
  if(fragment.startsWith(prefix)){
   history.replaceState(null,'',location.pathname+location.search);
   const grant=decodeURIComponent(fragment.slice(prefix.length));
   await sessionCall('complete',{grant});
  }
  if(!fragment.startsWith(prefix)){
   try{
    const device=await deviceRequest('resume');
    if(device?.remembered===true&&device?.mode==='learner_device'){
     sso=true;const who=await service('whoami');
     if(who?.id!=='reader-learner'||who.role!=='learner')throw Error('ROLE_DENIED');
     rememberedDevice=true;await enterDashboard();return;
    }
   }catch(_){sso=false;rememberedDevice=false;}
  }
  const session=await sessionCall('session');
  if(session?.authenticated!==true)return;
  if(session.method!=='ave-authenticated-session')throw Error('SESSION_METHOD_INVALID');
  sso=true;const who=await service('whoami');
  if(who?.id!=='reader-learner'||who.role!=='learner')throw Error('ROLE_DENIED');
  await enterDashboard();
 }catch(e){sso=false;if(fragment.startsWith(prefix))$('ave-status').textContent='AVE 授权登录未完成：'+String(e.message).slice(0,100)+'；请重新认证或使用备用令牌。'}
}
async function login(event){
 event.preventDefault();const b=$('ave-login-btn');b.disabled=true;
 sso=false;rememberedDevice=false;token=$('ave-token').value.trim();$('ave-token').value='';$('ave-status').textContent='正在核对主机身份…';
 try{
  if(!/^[a-f0-9]{64}$/.test(token))throw Error('令牌格式错误');
  const who=await service('whoami');if(who?.role!=='learner'||who.id!=='reader-learner')throw Error('ROLE_DENIED');
  let rememberFailed=false;
  if($('ave-remember-device').checked){
   try{
    const days=Number($('ave-remember-days').value);
    const device=await deviceRequest('enable',token,days);
    if(device?.remembered!==true||device?.mode!=='learner_device'||!Number.isInteger(device.expires_at))throw Error('RECEIPT');
    sso=true;rememberedDevice=true;token='';
   }catch(_){rememberFailed=true;}
  }
  await enterDashboard();
  if(rememberFailed)$('ave-login-method').textContent+=' 本次登录有效，但记住此浏览器未成功。';
 }catch(e){token='';$('ave-status').textContent=String(e.message).slice(0,250);}
 finally{b.disabled=false}
}
async function openOfficial(){
 const b=$('ave-open');if((!token&&!sso)||!latest||mounted)return;b.disabled=true;$('ave-refresh').disabled=true;
 $('ave-status').textContent='正在读取正式试卷…';
 try{
  officialState=latest.state;
  const data=await service(officialState==='issued'?'exercise':'result',{id:latest.id});
  if(!data?.packet||data.packet.id!==latest.id)throw Error('正式试卷快照不可用');
  packet=data.packet;readPacket(packet,officialState!=='issued');
  const saved=stored();const cloud=await studyRequest({action:'get'});
  if(!Number.isInteger(cloud?.revision)||cloud.revision<0)throw Error('STUDY_RECEIPT_INVALID');
  studyRevision=cloud.revision;cloudPending=false;reviewSubmission=cloud.review_submission;
  let p=normalized(saved?.progress,packet);reviewed=saved?.reviewed||null;completed=null;
  if(cloud.progress){
   const localUnsaved=saved?.cloudPending===true||saved?.pending===true;
   const chooseLocal=localUnsaved&&confirm('本机有未同步学习记录。保留本机记录并以当前主机版本为基础继续？取消则采用主机已保存记录。');
   if(!chooseLocal){p=normalized(cloud.progress,packet);if(saved)saved.pending=false;}
   else cloudPending=true;
  }
  if(officialState==='issued'){
   const serverAnswers=data.progress||{};
   if(saved?.pending===true&&JSON.stringify(p.answers)!==JSON.stringify(serverAnswers)&&confirm('发现本机未同步的正式草稿。是否恢复该草稿？取消则使用主机记录。')){pending=true;}
   else{p.answers=serverAnswers;pending=false;}
   mergeRecordMarks(p,data.evidence_marks);prepare(p,false);
  }else{prepare(p,false);hydrateResult(data,p);}
  mount();
 }catch(e){$('ave-status').textContent='正式试卷读取失败：'+String(e.message).slice(0,250);packet=null;legacy=null;}
 finally{b.disabled=false;$('ave-refresh').disabled=false;}
}
$('ave-last-practice').addEventListener('change',updateBaselineControls);$('ave-date-preset').addEventListener('change',()=>{$('ave-last-practice').value=$('ave-date-preset').value;updateBaselineControls();});$('ave-baseline-consent').addEventListener('change',updateBaselineControls);$('ave-baseline-apply').addEventListener('click',confirmBaseline);$('ave-archive-upload').addEventListener('click',uploadLegacyArchive);$('ave-remember-device').checked=false;$('ave-remember-days').value='7';$('ave-remember-days').disabled=true;$('ave-remember-device').addEventListener('change',()=>{$('ave-remember-days').disabled=!$('ave-remember-device').checked});$('ave-login').addEventListener('submit',login);$('ave-refresh').addEventListener('click',refresh);$('ave-open').addEventListener('click',openOfficial);$('ave-logout').addEventListener('click',async()=>{const b=$('ave-logout');b.disabled=true;try{const receipt=await deviceRequest('forget');if(receipt?.forgotten!==true)throw Error('DEVICE_REVOCATION_NOT_CONFIRMED');if(sso)await sessionCall('logout');token='';sso=false;rememberedDevice=false;latest=null;location.reload()}catch(e){$('ave-status').textContent='退出未确认：'+String(e.message).slice(0,100);b.disabled=false}});resumePasskey();
})();