
(function(){
function themeCookie(){return ""}function setTheme(mode){if(!["light","eye","dark"].includes(mode))mode="eye";document.documentElement.dataset.theme=mode;try{localStorage.setItem("kaoyanReaderTheme",mode)}catch(e){}document.querySelectorAll("[data-theme]").forEach(function(b){b.classList.toggle("on",b.dataset.theme===mode);b.setAttribute("aria-pressed",b.dataset.theme===mode?"true":"false")})}try{document.documentElement.dataset.theme=localStorage.getItem("kaoyanReaderTheme")||"eye"}catch(e){document.documentElement.dataset.theme="eye"}
const ID="ave-current",Q=function(s){return document.querySelector(s)},E=function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
async function api(path,options){return window.AvePort.request(path,options||{})}
function aveOverlay(){return !matchMedia('(min-width:821px), (orientation:landscape) and (min-width:600px)').matches}
function fmt(ms){ms=Math.max(0,Math.round(ms||0));var s=Math.floor(ms/1000),m=Math.floor(s/60);return m+":"+String(s%60).padStart(2,"0")}
var reviewFocus=null;var X,P,currentQ=1,markMode="core",pendingSel=null,evMode=null,evStart=null,evTarget="general",studyRangeMode=null,studyStart=null,lastPara=0,saveTimer=null,dirty=false,lastRegion="article",lastTick=Date.now(),hiddenResume={reading:false,q:null},lastWriteAt=0;
function qTimer(n){return P.qTimers[String(n)]||null}function runningMs(t){return(t?t.elapsedMs||0:0)+(t&&t.runningSince?Math.max(0,Date.now()-Date.parse(t.runningSince)):0)}function readingMs(){return(P.reading.elapsedMs||0)+(P.reading.runningSince?Math.max(0,Date.now()-Date.parse(P.reading.runningSince)):0)}
function pauseReading(){if(P.reading.runningSince){P.reading.elapsedMs=readingMs();P.reading.runningSince=null;dirty=true}}function pauseQ(n){var t=qTimer(n);if(t&&t.runningSince){t.elapsedMs=runningMs(t);t.runningSince=null;dirty=true}}
function pauseOthers(except){Object.keys(P.qTimers).forEach(function(k){if(+k!==except)pauseQ(+k)})}
function beginReading(){if(P.reading.runningSince)pauseReading();else P.reading.runningSince=new Date().toISOString();dirty=true;renderReadingButton();scheduleSave()}
function startQuestion(n){pauseOthers(n);currentQ=n;P.activeQuestion=n;var t=qTimer(n);if(!t)P.qTimers[String(n)]={startedAt:new Date().toISOString(),elapsedMs:0,runningSince:new Date().toISOString(),firstCompleteMs:null,completedAt:null,revisionCount:0};else if(t.firstCompleteMs==null&&!t.runningSince)t.runningSince=new Date().toISOString();dirty=true;renderPanel();renderArticle();scheduleSave()}
function clientKind(q){return q&&q.kind==="text"?"text":"choice"}
function completeIfReady(n){var k=String(n),q=X.questions[n-1]||{},t=qTimer(n);if(clientKind(q)!=="choice"||!t||t.firstCompleteMs!=null||!P.answers[k]||!P.confidence[k])return;t.elapsedMs=runningMs(t);t.runningSince=null;t.firstCompleteMs=t.elapsedMs;t.completedAt=new Date().toISOString();dirty=true}
function answer(n,a){var k=String(n),t=qTimer(n),old=P.answers[k];if(t&&t.firstCompleteMs!=null&&old&&old!==a)t.revisionCount=(t.revisionCount||0)+1;P.answers[k]=a;completeIfReady(n);dirty=true;renderPanel();scheduleSave()}
function responseText(n,v){P.responses[String(n)]=String(v||"").slice(0,12000);dirty=true;scheduleSave()}
function finishTextQuestion(n){var k=String(n),t=qTimer(n);if(!t)return;if(!String(P.responses[k]||"").trim()){Q("#submitState").textContent="请先填写本题答案。";return}if(!P.confidence[k]){Q("#submitState").textContent="请选择本题确定度。";return}if(t.firstCompleteMs==null){t.elapsedMs=runningMs(t);t.runningSince=null;t.firstCompleteMs=t.elapsedMs;t.completedAt=new Date().toISOString();dirty=true;renderPanel();scheduleSave()}}
function confidence(n,c){P.confidence[String(n)]=c;if(clientKind(X.questions[n-1]||{})==="choice")completeIfReady(n);dirty=true;renderPanel();scheduleSave()}
function layeredToken(text,marks,ets,studies,term,focused){
 var palette={core:"var(--mark-core)",logic:"var(--mark-logic)",hard:"var(--mark-hard)",prep:"#f2c59a"};
 var label={core:"核心",logic:"逻辑",hard:"没懂",prep:"介词"};
 var colors=["core","logic","hard","prep"].filter(function(k){return marks.some(function(m){return m.k===k})});
 var center=marks.some(function(m){return m.k==="center"});var vocab=studies.some(function(m){return m.type==="vocab"}),phrase=studies.some(function(m){return m.type==="phrase"});
 var cl=["layeredToken"],names=colors.map(function(k){return label[k]});
 if(colors.length===1)cl.push(colors[0]);
 if(colors.includes("prep"))cl.push("prep");
 if(vocab)names.push("词汇");
 if(phrase)names.push("短语");
 if(ets.length)names.push("证据");if(center)names.push("中心句");
 var grad="";
 if(colors.length>1){var step=100/colors.length,sections=[];colors.forEach(function(k,j){sections.push(palette[k]+" "+(step*j).toFixed(3)+"% "+(step*(j+1)).toFixed(3)+"%")});grad=' style="background:linear-gradient(to bottom,'+sections.join(",")+')"'}
 return '<span class="'+cl.join(" ")+'"'+grad+
 (colors.includes("prep")?' data-prep="1"':"")+
 (vocab?' data-vocab="1"':"")+
 (phrase?' data-phrase="1"':"")+
 (center?' data-center="1"':"")+(ets.length?' data-evidence="1"':"")+(term?' data-vocab-term="1"':"")+(focused?' data-review-focus="1"':"")+
 (names.length?' title="'+EA("已标记："+names.join("、"))+'"':"")+
 '>'+E(text)+'</span>'
}
function segmentHtml(text,p){
 var marks=(P.marks||[]).filter(function(m){return m.p===p}),
 evs=(P.evidence||[]).filter(function(e){return e.q===currentQ&&e.p===p}),
 studies=(P.studyItems||[]).filter(function(m){return m.scope==="passage"&&m.p===p}),
 bounds=[0,text.length];
 marks.concat(evs,studies).forEach(function(r){bounds.push(Math.max(0,Math.min(text.length,r.s)),Math.max(0,Math.min(text.length,r.e)))});
 bounds=[...new Set(bounds)].sort(function(a,b){return a-b});var out="";
 for(var i=0;i+1<bounds.length;i++){var a=bounds[i],b=bounds[i+1];if(b<=a)continue;
 var active=marks.filter(function(m){return m.s<=a&&m.e>=b}),
 targets=evs.filter(function(e){return e.s<=a&&e.e>=b}).map(function(e){return e.target}),
 shown=studies.filter(function(x){return x.s<=a&&x.e>=b});
 out+=layeredToken(text.slice(a,b),active,targets,shown)}
 return out
}
function sentenceRanges(text){text=String(text||"");var out=[];try{if(typeof Intl!=="undefined"&&Intl.Segmenter){var sg=new Intl.Segmenter("en",{granularity:"sentence"});for(var x of sg.segment(text))out.push({s:x.index,e:x.index+x.segment.length})}}catch(e){}if(!out.length){var re=/[^.!?]+(?:[.!?]+["'”’)]*)?(?:\s+|$)/g,m;while((m=re.exec(text)))out.push({s:m.index,e:m.index+m[0].length});if(!out.length&&text)out=[{s:0,e:text.length}]}if(out.length&&out[out.length-1].e<text.length)out.push({s:out[out.length-1].e,e:text.length});return out}
function EA(t){return E(t).replace(/"/g,"&quot;").replace(/'/g,"&#39;")}

/* V4_REVIEW_NAV_20261020 */
function vocabLocator(n){
 var q=(X.questions||[])[n-1]||{},type=String(q.questionType||"").toLowerCase(),prompt=String(q.prompt||"");
 if(!/vocab|word.mean/.test(type)&&!/the word [“"'‘]/i.test(prompt))return null;
 var meta=q.wordTarget||q.vocabTarget;
 if(meta&&Number.isInteger(meta.p)&&Number.isInteger(meta.s)&&Number.isInteger(meta.e)&&X.passage[meta.p]&&meta.e>meta.s&&meta.e<=X.passage[meta.p].length)return{p:meta.p,s:meta.s,e:meta.e};
 var found=prompt.match(/(?:word|phrase)s+[“"'‘]([A-Za-z][A-Za-z'-]*)[”"'’]/i);
 if(!found)return null;var word=found[1],loc=prompt.match(/paragraphs+(d+)/i),p0=loc?Number(loc[1])-1:null,occ=[];
 (X.passage||[]).forEach(function(raw,p){if(p0!==null&&p!==p0)return;var re=new RegExp("\b"+word+"\b","gi"),m;while((m=re.exec(raw)))occ.push({p:p,s:m.index,e:m.index+m[0].length})});
 return occ.length===1?occ[0]:null
}
function reviewRangesFor(p){
 if(!X.result||!reviewFocus||reviewFocus.q!==currentQ)return [];
 var a=(X.result.analysis||[])[currentQ-1];if(!a)return[];
 var target=reviewFocus.target,mine=(P.evidence||[]).filter(function(x){return x.q===currentQ&&x.p===p&&(target==="mine"||x.target===target)}).map(function(x){return{s:x.s,e:x.e}});
 if(target==="mine")return mine;
 var meta=a.optionEvidence&&a.optionEvidence[target],hint=typeof meta==="string"?meta:meta&&meta.evidence;
 var text=String(hint||a.evidence||""),raw=String(X.passage[p]||""),at=text?raw.indexOf(text):-1;
 return at<0?mine:mine.concat([{s:at,e:at+text.length}])
}
function jumpMarkedText(selector){
 var target=Q(selector);if(target)target.scrollIntoView({behavior:"smooth",block:"center"});
 else Q("#saveState").textContent="无可精确定位的原文片段；请参考文字解析"
}

function segmentRangeHtml(text,p,from,to){
 var term=vocabLocator(currentQ),focused=reviewRangesFor(p);
 var marks=(P.marks||[]).filter(function(m){return m.p===p}),
 evs=(P.evidence||[]).filter(function(e){return e.q===currentQ&&e.p===p}),
 studies=(P.studyItems||[]).filter(function(m){return m.scope==="passage"&&m.p===p}),
 bounds=[from,to];
 marks.concat(evs,studies,focused,term&&term.p===p?[term]:[]).forEach(function(r){if(Math.max(from,r.s)<Math.min(to,r.e))bounds.push(Math.max(from,r.s),Math.min(to,r.e))});
 bounds=[...new Set(bounds)].sort(function(a,b){return a-b});var out="";
 for(var i=0;i+1<bounds.length;i++){var a=bounds[i],b=bounds[i+1];if(b<=a)continue;
 var active=marks.filter(function(m){return m.s<=a&&m.e>=b}),
 targets=evs.filter(function(e){return e.s<=a&&e.e>=b}).map(function(e){return e.target}),
 shown=studies.filter(function(x){return x.s<=a&&x.e>=b});
 out+=layeredToken(text.slice(a,b),active,targets,shown,!!term&&term.p===p&&term.s<=a&&term.e>=b,focused.some(function(r){return r.s<=a&&r.e>=b}))}
 return out
}
function translationOn(){try{return localStorage.getItem("kaoyanReaderTranslationAidV1")==="1"}catch(e){return false}}
function syncTranslationToggle(){var b=Q("#translationToggle"),bodyAvailable=Array.isArray(X&&X.sentenceTranslations)&&X.sentenceTranslations.some(function(a){return Array.isArray(a)&&a.some(Boolean)}),qAvailable=Array.isArray(X&&X.questions)&&X.questions.some(function(q){return !!q.promptZh||!!(q.optionsZh&&Object.values(q.optionsZh).some(Boolean))}),available=bodyAvailable||qAvailable;if(!b)return;b.hidden=!available;if(available){var on=translationOn();b.textContent="翻译辅助："+(on?"开":"关");b.classList.toggle("primary",on)}}

function renderArticle(){var on=translationOn(),trs=Array.isArray(X.sentenceTranslations)?X.sentenceTranslations:[];Q("#article").classList.toggle("translationOff",!on);Q("#article").innerHTML=X.passage.map(function(p,i){var rs=sentenceRanges(p),zh=Array.isArray(trs[i])?trs[i]:[];return '<p data-p="'+i+'"><span class="pno">['+(i+1)+']</span><span class="ptext" data-ptext="'+i+'">'+rs.map(function(r,si){var z=String(zh[si]||"");return '<span class="sentenceWrap'+(z?"":" noTranslation")+'" data-tr="'+EA(z)+'"><span class="sentenceEnglish">'+segmentRangeHtml(p,i,r.s,r.e)+'</span>'+(z?'<button class="sentenceTranslateBtn" type="button" aria-label="查看或收起本句翻译"></button>':"")+'</span>'}).join("")+"</span></p>"}).join("");syncTranslationToggle()}
function evList(n){
 var list=(P.evidence||[]).filter(e=>e.q===n);
 if(!list.length)return'<div class="small">尚未标记证据。</div>';
 var groups=[],source=String,close=function(a,b){
  if(a.target!==b.target)return false;
  if(a.group&&b.group&&a.group===b.group)return true;
  if(a.p!==b.p)return false;
  if(a.s<=b.e&&b.s<=a.e)return true;
  var raw=String(X.passage[a.p]||""),gap=Math.max(a.s,b.s)-Math.min(a.e,b.e),start=Math.min(a.e,b.e),end=Math.max(a.s,b.s);
  return gap<=3&&!raw.slice(start,end).trim()
 };
 list.forEach(function(row,i){
  var entry={row:row,index:i},matches=groups.filter(g=>g.some(z=>close(z.row,row)));
  if(!matches.length){groups.push([entry]);return}
  matches[0].push(entry);
  matches.slice(1).forEach(g=>{matches[0].push(...g);groups.splice(groups.indexOf(g),1)})
 });
 return'<div class="evidence-list">'+groups.map(function(g){
  var first=g[0].row,compact=[];
  g.map(z=>z.row).sort((a,b)=>a.p-b.p||a.s-b.s).forEach(function(e){
   var last=compact[compact.length-1],raw=String(X.passage[e.p]||"");
   if(last&&last.p===e.p&&(e.s<=last.e||(e.s-last.e<=3&&!raw.slice(last.e,e.s).trim())))last.e=Math.max(last.e,e.e);
   else compact.push({p:e.p,s:e.s,e:e.e})
  });
  var preview=compact.map(e=>'P'+(e.p+1)+' '+X.passage[e.p].slice(e.s,Math.min(e.e,e.s+110))).join(' / ');
  var title=E(first.target==="general"?"整题":first.target)+' · '+compact.length+'连续段 · '+E(preview.slice(0,145))+(preview.length>145?'…':'');
  return'<details class="joined-evidence"><summary>'+title+'</summary>'+
   g.map(function(z){var e=z.row,t=X.passage[e.p].slice(e.s,Math.min(e.e,e.s+120));return'<div class="evidence-item"><span>P'+(e.p+1)+' · '+E(t)+(e.e-e.s>120?'…':'')+'</span><button class="btn" data-del-e="'+z.index+'" type="button">删此段</button></div>'}).join('')+'</details>'
 }).join('')+'</div>'
}
function renderTabs(){Q("#tabs").innerHTML=X.questions.map(function(q,i){var n=i+1,t=qTimer(n),done=t&&t.firstCompleteMs!=null;return'<button class="tab '+(currentQ===n?"on":"")+'" data-qtab="'+n+'" type="button">Q'+n+(done?" ✓":"")+"</button>"}).join("");Q("#qToggle").textContent="题目 Q"+currentQ}
function qTextHtml(text,field){
 text=String(text||"");
 var marks=(P.qMarks||[]).filter(function(m){return m.q===currentQ&&m.field===field}),
 studies=(P.studyItems||[]).filter(function(m){return m.scope==="question"&&m.q===currentQ&&m.field===field}),
 bounds=[0,text.length];
 marks.concat(studies).forEach(function(r){bounds.push(Math.max(0,Math.min(text.length,r.s)),Math.max(0,Math.min(text.length,r.e)))});
 bounds=[...new Set(bounds)].sort(function(a,b){return a-b});
 var out="";for(var i=0;i+1<bounds.length;i++){var a=bounds[i],b=bounds[i+1];if(b<=a)continue;
 var active=marks.filter(function(m){return m.s<=a&&m.e>=b}),
 shown=studies.filter(function(x){return x.s<=a&&x.e>=b});
 out+=layeredToken(text.slice(a,b),active,[],shown)}
 return out
}
function promptHtml(q){
 var t='<span class="qtext" data-qfield="prompt">'+qTextHtml(q.prompt||"","prompt")+'</span>',zh=String(q.promptZh||"");
 return '<span class="qPromptBilingual">'+t+(zh?'<button class="qTranslateBtn qPromptTranslate" type="button" data-qtranslate aria-label="题干翻译">译</button><span class="qTranslateText" hidden>'+E(zh)+'</span>':"")+'</span>'
}
function choiceHtml(q,k,active){
 var rev=X.result&&X.result.analysis&&X.result.analysis[currentQ-1];
 return ["A","B","C","D"].map(function(a){
  var text=String(q.options&&q.options[a]||""),raw='<b>'+a+'.</b> <span class="qtext" data-qfield="'+a+'">'+qTextHtml(text,a)+'</span>';
  var cls='opt '+(P.answers[k]===a?"on ":"")+(rev&&rev.correct===a?"reviewCorrect ":"")+(rev&&P.answers[k]===a&&rev.correct!==a?"reviewWrong ":"");
  var choice=active?'<button class="'+cls.trim()+'" type="button" data-answer="'+a+'"'+(rev?' disabled':'')+'>'+raw+'</button>':'<div class="opt previewOpt">'+raw+'</div>';
  var zh=String(q.optionsZh&&q.optionsZh[a]||"");
  return '<div class="qOptWrap">'+choice+(zh?'<button class="qTranslateBtn" type="button" data-qtranslate aria-label="'+a+'选项翻译">译</button><div class="qTranslateText" hidden><b>'+a+'.</b> '+E(zh)+'</div>':"")+'</div>'
 }).join("")
}
function oldInlineReviewUnused(d,n){
 var a=Array.isArray(d&&d.analysis)?d.analysis[n-1]:null;if(!a)return "";
 var isText=a.kind==="text",ok=a.user===a.correct,wrong=Object.entries(a.wrong||{}).map(kv=>'<li><b>'+E(kv[0])+'：</b>'+E(kv[1])+'</li>').join("");
 return '<section class="inlineAnswer" aria-label="Q'+n+'逐题答案"><div class="inlineAnswerTitle"><b>Q'+n+' · '+(isText?"文本题":ok?"✓ 正确":"✕ 错误")+'</b><span>'+(isText?'已提交':'你的 '+E(a.user||"未答")+' · 正确 '+E(a.correct||"—"))+'</span></div>'+
 (isText?'<p><b>参考答案：</b>'+E(a.referenceAnswer||"暂缺")+'</p>':'<p>'+E(reviewDiagnosis(a))+'</p>')+
 (a.evidence?'<p><b>原文依据：</b>'+E(a.evidence)+'</p>':"")+(a.evidenceZh?'<p><b>依据翻译：</b>'+E(a.evidenceZh)+'</p>':"")+
 (a.why?'<p><b>解析：</b>'+E(a.why)+'</p>':"")+(wrong?'<details><summary>逐项排除依据</summary><ul>'+wrong+'</ul></details>':"")+(a.skill?'<p><b>方法：</b>'+E(a.skill)+'</p>':"")+'</section>'
}
function inlineReviewHtml(d,n){
 var a=Array.isArray(d&&d.analysis)?d.analysis[n-1]:null;if(!a)return "";
 var isText=a.kind==="text",ok=a.user===a.correct,wrong=Object.entries(a.wrong||{}).map(kv=>'<li><b>'+E(kv[0])+'：</b>'+E(kv[1])+'</li>').join("");
 var selected=reviewFocus&&reviewFocus.q===n?reviewFocus.target:"standard";
 var nav=isText?"":'<div class="reviewNav"><b>原文依据联动</b><div class="reviewNavBtns">'+["standard","A","B","C","D","mine"].map(function(k){return'<button type="button" data-review-ref="'+k+'" class="btn '+(selected===k?'refActive':'')+'">'+({standard:"标准依据",mine:"我的全部",A:"A项",B:"B项",C:"C项",D:"D项"}[k])+'</button>'}).join("")+'</div>'+
 '<p class="small">'+(selected==="mine"?"蓝框：我为本题记录的全部选项依据（不修改原记录）。":selected==="standard"?"蓝框：标准解析引用的原文片段。":a.optionEvidence&&a.optionEvidence[selected]?"蓝框：此选项对应的核验片段，可与其他选项共用；结合排除理由判断。":"蓝框：本题共用的对照依据；不代表该选项正确。排除原因见下方。")+'</p><button class="btn" data-review-jump type="button">跳转原文定位</button>'+(selected!=='standard'&&selected!=='mine'?'<button class="btn" data-review-pen type="button">继续标本选项依据</button>':'')+'</div>';
 return '<section class="inlineAnswer" aria-label="Q'+n+'逐题答案"><div class="inlineAnswerTitle"><b>Q'+n+' · '+(isText?"文本题":ok?"✓ 正确":"✕ 错误")+'</b><span>'+(isText?'已提交':'你的 '+E(a.user||"未答")+' · 正确 '+E(a.correct||"—"))+'</span></div>'+
 nav+(isText?'<p><b>参考答案：</b>'+E(a.referenceAnswer||"暂缺")+'</p>':'<p>'+E(reviewDiagnosis(a))+'</p>')+
 (a.evidence?'<p><b>原文依据：</b>'+E(a.evidence)+'</p>':"")+(a.evidenceZh?'<p><b>依据翻译：</b>'+E(a.evidenceZh)+'</p>':"")+
 (a.why?'<p><b>解析：</b>'+E(a.why)+'</p>':"")+(wrong?'<details><summary>逐项排除依据</summary><ul>'+wrong+'</ul></details>':"")+(a.skill?'<p><b>方法：</b>'+E(a.skill)+'</p>':"")+'</section>'
}
function personalSavedReviewHtml(){
 var records=Array.isArray(P.studyItems)?P.studyItems:[],groups=new Map(),all=[];
 records.forEach(function(m,i){if(!m||!["vocab","phrase"].includes(m.type))return;
  var group=m.group?"group:"+m.type+":"+m.group:"item:"+i;
  if(!groups.has(group))groups.set(group,[]);groups.get(group).push(m)
 });
 var dedup=new Set();
 groups.forEach(function(group){
  var m=group[0],type=m.type==="vocab"?"生词摘录":"短语／句子摘录",pieces=group.map(function(x){
   var text="",loc="";
   if(x.scope==="question"){
    var n=Number(x.q),q=X.questions[n-1]||{},whole=x.field==="prompt"?q.prompt||"":q.options&&q.options[x.field]||"";
    text=String(whole).slice(x.s,x.e);loc="Q"+n+" "+(x.field==="prompt"?"题干":x.field+"项")
   }else{
    var n=Number(x.p),whole=String(X.passage[n]||"");text=whole.slice(x.s,x.e);loc="P"+(n+1)
   }
   return {text:text.trim(),location:loc}
  }).filter(x=>x.text);
  if(!pieces.length)return;
  var text=pieces.map(x=>x.text).join(" … "),loc=pieces.map(x=>x.location).filter((x,i,a)=>a.indexOf(x)===i).join("、");
  var key=type+":"+loc+":"+text;if(dedup.has(key))return;dedup.add(key);all.push({type:type,text:text,location:loc})
 });
 return all.length?'<section class="attentionBox"><b>你自行保存的词汇、短语与句子（非证据）</b><p class="small">按实际勾画保存；与系统推荐的高价值短语独立，不包含题目证据。</p><ul>'+all.slice(0,100).map(x=>'<li><b>'+E(x.type)+'</b> · '+E(x.location)+' · '+E(x.text)+'</li>').join("")+'</ul></section>':
 '<p class="status">本篇尚无自行保存的生词、短语或句子摘录；系统推荐积累仍在下方。</p>'
}

function personalMarkedReviewHtml(){
 var xs=[],seen=new Set(),paras=Array.isArray(X.passage)?X.passage:[];
 (P.marks||[]).filter(m=>m&&m.k==="hard"&&Number.isInteger(m.p)&&m.p>=0&&m.p<paras.length).forEach(function(m){
  var raw=String(paras[m.p]||""),start=Math.max(0,Math.min(raw.length,m.s||0)),end=Math.max(start,Math.min(raw.length,m.e||0)),text=raw.slice(start,end).trim(),key=m.p+":"+start+":"+end;
  if(!text||seen.has(key))return;seen.add(key);xs.push({location:"P"+(m.p+1),text:text})
 });
 return xs.length?'<div class="attentionBox"><b>你自己标记的原文疑难</b><p class="small">红笔“没懂”及自存词汇、短语/句子分别复盘；不把题目证据作为疑难摘录。</p><ul>'+xs.slice(0,70).map(x=>'<li><b>红标 · '+E(x.location)+'</b> · '+E(x.text)+'</li>').join("")+'</ul></div>':""
}

function renderPanel(){renderTabs();var n=currentQ,q=X.questions[n-1]||{},kind=clientKind(q),t=qTimer(n),k=String(n),h="",trOn=translationOn();if(!t){h='<div class="divider"></div><div class="qhead"><h3>Q'+n+(q.difficultyLevel?' <span class="qdiff">难度 '+E(q.difficultyLevel)+'/5</span>':"")+'</h3><span class="status">预览模式 · 不计时</span></div><p><b>'+promptHtml(q)+'</b></p>';if(kind==="choice")h+='<div class="opts">'+choiceHtml(q,k,false)+'</div>';if(X.result)h+=inlineReviewHtml(X.result,currentQ);else h+='<div class="status">本题为文本作答题。可先阅读题干，正式开始后再输入答案。</div>';h+='<p class="status">可以先浏览题干'+(kind==="choice"?"和选项":"")+'，再回到文章阅读。需要正式作答时点击下方按钮，才开始记录本题首答用时。</p><button class="btn primary" id="startQ" type="button">开始本题计时并作答</button>';}else{var done=t.firstCompleteMs!=null;h='<div class="divider"></div><div class="qhead"><h3>Q'+n+(q.difficultyLevel?' <span class="qdiff">难度 '+E(q.difficultyLevel)+'/5</span>':"")+'</h3><span class="timer">'+(done?"首答 ":"本题 ")+'<b id="qtime">'+fmt(done?t.firstCompleteMs:runningMs(t))+"</b>"+(done?" · 修改 "+(t.revisionCount||0)+" 次":"")+"</span></div><p><b>"+promptHtml(q)+'</b></p>';if(kind==="choice"){h+='<div class="opts">'+choiceHtml(q,k,true)+'</div>';if(X.result)h+=inlineReviewHtml(X.result,currentQ);}else{h+='<textarea id="textResponse" class="textResponse" '+(done?"readonly":"")+' placeholder="在这里输入你的答案…">'+E(P.responses[k]||"")+'</textarea>';}h+='<div class="confrow">'+[1,2,3].map(function(c){return'<button class="conf '+(+P.confidence[k]===c?"on":"")+'" data-conf="'+c+'" type="button">'+["① 猜测","② 一般","③ 确信"][c-1]+'</button>'}).join("")+"</div>";if(kind==="text"&&!done)h+='<button class="btn primary" id="finishText" type="button" style="margin-top:10px">完成本题首答</button>';if(!done)h+='<button class="btn" id="pauseQBtn" type="button">'+(t.runningSince?"暂停本题计时":"继续本题计时")+'</button>';if(kind==="choice"){h+='<div class="divider"></div><b>判断依据</b><div class="targetrow">'+["general","A","B","C","D"].map(function(v){return'<button class="target '+(evTarget===v?"on":"")+'" data-target="'+v+'" type="button">'+(v==="general"?"整题":v)+"</button>"}).join("")+'</div><button class="btn" id="markEvidence" type="button" style="margin-top:9px">标证据：点正文起点→终点</button>'+(X.result?'<details class="reviewEvidence"><summary>查看我原先勾画的题目证据</summary>'+evList(n)+'</details>':evList(n))}if((P.qMarks||[]).some(function(m){return m.q===n}))h+='<button class="btn" id="clearQMarks" type="button" style="margin-top:9px">清除本题题干/选项勾画</button>';}if(vocabLocator(n))h='<button class="btn" id="jumpVocab" type="button">定位词义题原文目标词</button>'+h;Q("#question").innerHTML=h;Q("#question").classList.toggle("reviewMode",!!X.result);Q("#question").classList.toggle("translationOff",!trOn);Q("#prevQ").disabled=n===1;Q("#nextQ").disabled=n===(X.questions||[]).length;bindPanel()}
function bindPanel(){document.querySelectorAll("[data-qtranslate]").forEach(function(x){x.onclick=function(e){e.preventDefault();e.stopPropagation();var t=x.parentElement&&x.parentElement.querySelector(".qTranslateText");if(!t)return;var op=t.hidden;t.hidden=!op;x.textContent=op?"收":"译"}});var b=Q("#startQ");if(b)b.onclick=function(){startQuestion(currentQ)};b=Q("#resumeQ");if(b)b.onclick=function(){startQuestion(currentQ)};b=Q("#pauseQBtn");if(b)b.onclick=function(){var t=qTimer(currentQ);if(!t||t.firstCompleteMs!=null)return;if(t.runningSince){pauseQ(currentQ);renderPanel();scheduleSave()}else startQuestion(currentQ)};b=Q("#finishText");if(b)b.onclick=function(){finishTextQuestion(currentQ)};var ta=Q("#textResponse");if(ta)ta.addEventListener("input",function(){responseText(currentQ,ta.value)});document.querySelectorAll("[data-answer]").forEach(function(x){x.onclick=function(){if(X.result)return;if(fixedPen){Q("#saveState").textContent="画笔激活中：取消画笔才能作答";return}var sel=getSelection();if(sel&&!sel.isCollapsed&&sel.toString().trim())return;answer(currentQ,x.dataset.answer)}});document.querySelectorAll("[data-conf]").forEach(function(x){x.onclick=function(){if(X.result)return;confidence(currentQ,+x.dataset.conf)}});document.querySelectorAll("[data-target]").forEach(function(x){x.onclick=function(){evTarget=x.dataset.target;if(evMode){evMode.target=evTarget;evStart=null}renderPanel()}});b=Q("#markEvidence");if(b)b.onclick=function(){armPen("evidence");evTarget=evTarget||"general";Q("#side").classList.remove("open")};b=Q("#clearQMarks");if(b)b.onclick=function(){if(confirm("清除Q"+currentQ+"的题干和选项勾画？")){P.qMarks=(P.qMarks||[]).filter(function(m){return m.q!==currentQ});dirty=true;renderPanel();scheduleSave()}};document.querySelectorAll("[data-del-e]").forEach(function(x){x.onclick=function(){var vis=(P.evidence||[]).map(function(e,i){return{e:e,i:i}}).filter(function(z){return z.e.q===currentQ}),it=vis[+x.dataset.delE];if(!it)return;P.evidence.splice(it.i,1);dirty=true;renderPanel();renderArticle();scheduleSave()}});document.querySelectorAll("[data-qtab]").forEach(function(x){x.onclick=function(){switchQ(+x.dataset.qtab)}});document.querySelectorAll("[data-review-ref]").forEach(function(b){b.onclick=function(){reviewFocus={q:currentQ,target:b.dataset.reviewRef};renderArticle();renderPanel()}});var jump=Q("[data-review-jump]");if(jump)jump.onclick=function(){jumpMarkedText('.layeredToken[data-review-focus="1"]')};var word=Q("#jumpVocab");if(word)word.onclick=function(){jumpMarkedText('.layeredToken[data-vocab-term="1"]')};var rp=Q("[data-review-pen]");if(rp)rp.onclick=function(){var selected=reviewFocus&&reviewFocus.target;if(!["A","B","C","D"].includes(selected))return;evTarget=selected;armPen("evidence");Q("#saveState").textContent="Q"+currentQ+" · "+selected+"项证据笔已激活；点击正文起点→终点"}}
function switchQ(n){n=Math.max(1,Math.min(X.questions.length,n));if(currentQ!==n){var t=qTimer(currentQ);if(t&&t.firstCompleteMs==null)pauseQ(currentQ)}currentQ=n;P.activeQuestion=n;evTarget="general";reviewFocus=X.result?{q:n,target:"standard"}:null;dirty=true;renderPanel();renderArticle();scheduleSave();Q("#side").scrollTop=0}
function beginEvidence(){if(!qTimer(currentQ))return;if(studyRangeMode)cancelStudyRange();evMode={q:currentQ,target:evTarget};evStart=null;Q("#evtext").textContent="Q"+currentQ+" · "+(evTarget==="general"?"整题":evTarget+"项")+"证据：点击正文起点";Q("#evbar").classList.add("show");Q("#side").classList.remove("open")}
function cancelEvidence(){evMode=null;evStart=null;Q("#evbar").classList.remove("show")}
function caretAt(x,y){if(document.caretPositionFromPoint){var p=document.caretPositionFromPoint(x,y);return p?{node:p.offsetNode,offset:p.offset}:null}if(document.caretRangeFromPoint){var r=document.caretRangeFromPoint(x,y);return r?{node:r.startContainer,offset:r.startOffset}:null}return null}
function charOffset(p,node,offset){try{var r=document.createRange();r.setStart(p,0);r.setEnd(node,offset);return r.toString().length}catch(e){return null}}function wordChar(c){return !!c&&/[A-Za-z0-9À-ɏ'’_-]/.test(c)}function snapStart(text,n){text=String(text||"");n=Math.max(0,Math.min(text.length,n));while(n>0&&n<text.length&&wordChar(text[n-1])&&wordChar(text[n]))n--;return n}function snapEnd(text,n){text=String(text||"");n=Math.max(0,Math.min(text.length,n));while(n>0&&n<text.length&&wordChar(text[n-1])&&wordChar(text[n]))n++;return n}function snapSel(sel){var text=selectionSource(sel);return Object.assign({},sel,{s:snapStart(text,sel.s),e:snapEnd(text,sel.e)})}
function evClick(e){if(!evMode)return;var txt=e.target.closest&&e.target.closest("[data-ptext]");if(!txt)return;var c=caretAt(e.clientX,e.clientY);if(!c)return;var o=charOffset(txt,c.node,c.offset);if(o==null)return;var pt={p:+txt.dataset.ptext,o:o};if(!evStart){evStart=pt;Q("#evtext").textContent="Q"+evMode.q+" · 已选起点 P"+(pt.p+1)+"，现在点击终点";return}var a=evStart,b=pt;if(a.p>b.p||(a.p===b.p&&a.o>b.o)){var z=a;a=b;b=z}var rs=[],g="e_"+Date.now().toString(36)+"_"+Math.random().toString(36).slice(2,8),now=Date.now();for(var p=a.p;p<=b.p;p++){var raw=String(X.passage[p]||""),s=p===a.p?snapStart(raw,a.o):0,e2=p===b.p?snapEnd(raw,b.o):raw.length;if(e2>s)rs.push({q:evMode.q,target:evMode.target,p:p,s:s,e:e2,group:g,t:now})}rs.slice(0,20).forEach(function(part){appendUnified(P.evidence,part,"evidence")});if(P.evidence.length>120)P.evidence=P.evidence.slice(-120);dirty=true;cancelEvidence();renderArticle();renderPanel();scheduleSave()}
function hideMarkDock(){Q("#markDock").classList.remove("show")}function showMarkDock(r){var d=Q("#markDock");d.classList.add("show");if(aveOverlay())return;if(!r){d.style.left="12px";d.style.bottom="12px";d.style.top="auto";d.style.right="auto";return}var x=r.left+r.width/2,y=r.top-10,w=d.offsetWidth||520,h=d.offsetHeight||50,left=Math.max(8,Math.min(innerWidth-w-8,x-w/2)),top=y-h;if(top<8)top=Math.min(innerHeight-h-8,r.bottom+10);d.style.left=left+"px";d.style.top=top+"px";d.style.right="auto";d.style.bottom="auto"}function captureSel(){var sel=getSelection();if(!sel||sel.rangeCount===0||sel.isCollapsed)return;var r=sel.getRangeAt(0),sc=r.startContainer.parentElement||r.startContainer,ec=r.endContainer.parentElement||r.endContainer;var sp=sc.closest&&sc.closest("[data-ptext]"),ep=ec.closest&&ec.closest("[data-ptext]");if(sp&&sp===ep){var a=charOffset(sp,r.startContainer,r.startOffset),b=charOffset(sp,r.endContainer,r.endOffset);if(a!=null&&b!=null&&a!==b){pendingSel=snapSel({scope:"passage",p:+sp.dataset.ptext,s:Math.min(a,b),e:Math.max(a,b)});void 0;return}}var sq=sc.closest&&sc.closest("[data-qfield]"),eq=ec.closest&&ec.closest("[data-qfield]");if(sq&&sq===eq&&Q("#question").contains(sq)){var qa=charOffset(sq,r.startContainer,r.startOffset),qb=charOffset(sq,r.endContainer,r.endOffset);if(qa!=null&&qb!=null&&qa!==qb){pendingSel=snapSel({scope:"question",q:currentQ,field:sq.dataset.qfield,s:Math.min(qa,qb),e:Math.max(qa,qb)});void 0}}}

/* V4_UNION_20261020 */
function appendUnified(rows,part,mode){
 if(!part||!(part.e>part.s))return null;
 var incoming=Object.assign({},part),matches=[],groups=new Set(),changed=true;
 function same(a,b){
  if(mode==="evidence")return a.q===b.q&&a.target===b.target&&a.p===b.p;
  if(mode==="mark")return a.k===b.k&&a.p===b.p;
  if(mode==="qmark")return a.k===b.k&&a.q===b.q&&a.field===b.field;
  return a.type===b.type&&a.scope===b.scope&&(a.scope==="passage"?a.p===b.p:a.q===b.q&&a.field===b.field)
 }
 function near(a,b){
  if(a.s<=b.e&&b.s<=a.e)return true;
  if(mode==="vocab")return false;
  var q=X.questions[(a.q||1)-1]||{};
  var raw=mode==="qmark"||a.scope==="question"?String(a.field==="prompt"?q.prompt:q.options&&q.options[a.field]||""):String(X.passage[a.p]||"");
  var lo=Math.min(a.e,b.e),hi=Math.max(a.s,b.s);
  return hi-lo<=5&&!raw.slice(lo,hi).trim()
 }
 while(changed){changed=false;rows.forEach(function(x){if(matches.includes(x)||!same(x,incoming)||!near(x,incoming))return;matches.push(x);incoming.s=Math.min(incoming.s,x.s);incoming.e=Math.max(incoming.e,x.e);if(x.group)groups.add(x.group);changed=true})}
 if(matches.length&&matches[0].group)incoming.group=matches[0].group;
 if(incoming.group)groups.add(incoming.group);
 for(var i=rows.length-1;i>=0;i--)if(matches.includes(rows[i]))rows.splice(i,1);
 if((mode==="evidence"||mode==="phrase")&&groups.size){var chosen=incoming.group||[...groups][0];rows.forEach(function(x){if(x.group&&groups.has(x.group))x.group=chosen});incoming.group=chosen}
 incoming.t=Number(incoming.t)||Date.now();rows.push(incoming);return incoming
}

function normalizeExistingMarkDisplay(){
 /* Rebuild visible intervals without deleting original KV evidence/history. */
 var sets=[["marks","mark"],["qMarks","qmark"],["studyItems","phrase"],["evidence","evidence"]];
 sets.forEach(function(pair){var key=pair[0],rows=Array.isArray(P[key])?P[key]:[],out=[];
  rows.forEach(function(item){var mode=key==="studyItems"?(item.type==="vocab"?"vocab":"phrase"):pair[1];appendUnified(out,item,mode)});
  P[key]=out
 })
}

function applyMark(kind){
 if(!pendingSel)return;
 if(pendingSel.scope==="question"){
  P.qMarks=P.qMarks||[];
  appendUnified(P.qMarks,{q:pendingSel.q,field:pendingSel.field,s:pendingSel.s,e:pendingSel.e,k:kind,t:Date.now()},"qmark");
  pendingSel=null;if(getSelection())getSelection().removeAllRanges();hideMarkDock();dirty=true;renderPanel();scheduleSave();return
 }
 appendUnified(P.marks,{p:pendingSel.p,s:pendingSel.s,e:pendingSel.e,k:kind,t:Date.now()},"mark");
 pendingSel=null;if(getSelection())getSelection().removeAllRanges();hideMarkDock();dirty=true;renderArticle();scheduleSave()
}
function selectionSource(sel){if(!sel)return"";if(sel.scope==="passage")return String(X.passage[sel.p]||"");var q=X.questions[sel.q-1]||{};return sel.field==="prompt"?String(q.prompt||""):String(q.options&&q.options[sel.field]||"")}
function trimSelection(sel){var text=selectionSource(sel),s=sel.s,e=sel.e;while(s<e&&/s/.test(text[s]))s++;while(e>s&&/s/.test(text[e-1]))e--;return Object.assign({},sel,{s:s,e:e})}
function saveVocabSelection(){if(!pendingSel){Q("#saveState").textContent="先选中一个单词或词组";return}pendingSel=trimSelection(pendingSel);if(pendingSel.e<=pendingSel.s){Q("#saveState").textContent="没有有效文字";return}P.studyItems=P.studyItems||[];var now=Date.now(),g="v_"+now.toString(36)+"_"+Math.random().toString(36).slice(2,8),m={type:"vocab",scope:pendingSel.scope,s:pendingSel.s,e:pendingSel.e,group:g,t:now};if(pendingSel.scope==="passage")m.p=pendingSel.p;else{m.q=pendingSel.q;m.field=pendingSel.field}appendUnified(P.studyItems,m,"vocab");pendingSel=null;if(getSelection())getSelection().removeAllRanges();hideMarkDock();dirty=true;renderArticle();renderPanel();scheduleSave();Q("#saveState").textContent="已标记词汇"}
function beginPhraseRange(){if(evMode)cancelEvidence();pendingSel=null;if(getSelection())getSelection().removeAllRanges();hideMarkDock();studyRangeMode={type:"phrase"};studyStart=null;Q("#studytext").textContent="短语/句子：点击正文中的起点";Q("#studybar").classList.add("show");Q("#side").classList.remove("open")}
function cancelStudyRange(){studyRangeMode=null;studyStart=null;Q("#studybar").classList.remove("show")}
function studyRangeClick(e){if(!studyRangeMode)return false;var txt=e.target.closest&&e.target.closest("[data-ptext]");if(!txt)return true;var c=caretAt(e.clientX,e.clientY);if(!c)return true;var o=charOffset(txt,c.node,c.offset);if(o==null)return true;var pt={p:+txt.dataset.ptext,o:o};if(!studyStart){studyStart=pt;Q("#studytext").textContent="短语/句子：已选起点 P"+(pt.p+1)+"，现在点击终点";return true}var a=studyStart,b=pt;if(a.p>b.p||(a.p===b.p&&a.o>b.o)){var z=a;a=b;b=z}var now=Date.now(),g="p_"+now.toString(36)+"_"+Math.random().toString(36).slice(2,8),items=[];for(var p=a.p;p<=b.p;p++){var raw=String(X.passage[p]||""),ss=p===a.p?snapStart(raw,a.o):0,ee=p===b.p?snapEnd(raw,b.o):raw.length;if(ee>ss)items.push({type:"phrase",scope:"passage",p:p,s:ss,e:ee,group:g,t:now})}if(items.length){P.studyItems=P.studyItems||[];items.forEach(function(x){appendUnified(P.studyItems,x,"phrase")});dirty=true;renderArticle();scheduleSave();Q("#saveState").textContent="已标记短语/句子"}cancelStudyRange();return true}
function articleClick(e){var tb=e.target.closest&&e.target.closest(".sentenceTranslateBtn");if(tb){tb.closest(".sentenceWrap").classList.toggle("trOpen");e.preventDefault();e.stopPropagation();return}if(studyRangeMode){studyRangeClick(e);return}evClick(e)}

function rerenderAfterEdit(){dirty=true;renderArticle();renderPanel();scheduleSave()}
function undoLatestMark(){
  var candidates=[];
  [["marks",P.marks||[]],["qMarks",P.qMarks||[]],["studyItems",P.studyItems||[]],["evidence",P.evidence||[]]].forEach(function(pair){pair[1].forEach(function(x,i){if(+x.t>0)candidates.push({name:pair[0],i:i,t:+x.t,group:x.group||""})})});
  if(!candidates.length){Q("#saveState").textContent="暂无可撤销的最近标记";return}
  candidates.sort(function(a,b){return b.t-a.t});var c=candidates[0],arr=P[c.name]||[];
  if(c.group)P[c.name]=arr.filter(function(x){return x.group!==c.group});else arr.splice(c.i,1);
  hideMarkDock();rerenderAfterEdit();Q("#saveState").textContent="已撤销最近一次标记";
}
function showClearSheet(){hideMarkDock();Q("#clearSheet").classList.add("show")}
function hideClearSheet(){Q("#clearSheet").classList.remove("show")}
function clearScope(scope){
  if(scope==="cancel"){hideClearSheet();return}
  if(scope==="paragraph"){
    P.marks=(P.marks||[]).filter(function(m){return m.p!==lastPara});
    P.studyItems=(P.studyItems||[]).filter(function(m){return !(m.scope==="passage"&&m.p===lastPara)});
    P.evidence=(P.evidence||[]).filter(function(m){return m.p!==lastPara});
  }else if(scope==="question"){
    P.qMarks=(P.qMarks||[]).filter(function(m){return m.q!==currentQ});
    P.studyItems=(P.studyItems||[]).filter(function(m){return !(m.scope==="question"&&m.q===currentQ)});
    P.evidence=(P.evidence||[]).filter(function(m){return m.q!==currentQ});
  }else if(scope==="colors"){
    P.marks=[];P.qMarks=[];
  }else if(scope==="vocab"){
    P.studyItems=(P.studyItems||[]).filter(function(m){return m.type!=="vocab"});
  }else if(scope==="phrase"){
    P.studyItems=(P.studyItems||[]).filter(function(m){return m.type!=="phrase"});
  }else if(scope==="evidence"){
    P.evidence=[];
  }else if(scope==="all"){
    if(!confirm("清除全部学习标记？答案、确定度和计时不会删除。"))return;
    P.marks=[];P.qMarks=[];P.studyItems=[];P.evidence=[];
  }
  hideClearSheet();rerenderAfterEdit();Q("#saveState").textContent="已按范围清除";
}
function renderReadingButton(){Q("#readBtn").textContent=P.reading.runningSince?"暂停本篇计时":(P.reading.elapsedMs?"继续本篇计时":"开始本篇计时")}
function annotationSignature(){return JSON.stringify([P.marks||[],P.qMarks||[],P.studyItems||[],P.evidence||[]])}
var savedReviewSignature="";
function persist(){
 clearTimeout(saveTimer);saveTimer=null;
 if(!dirty)return Promise.resolve();
 var isReview=!!(X&&X.completedAt);
 if(isReview&&annotationSignature()===savedReviewSignature){dirty=false;return Promise.resolve()}
 var wait=Math.max(0,1100-(Date.now()-lastWriteAt));
 if(wait>0){saveTimer=setTimeout(persist,wait);return Promise.resolve()}
 dirty=false;lastWriteAt=Date.now();Q("#saveState").textContent="保存中…";
 var currentSignature=annotationSignature(),body=isReview?{marks:P.marks||[],qMarks:P.qMarks||[],studyItems:P.studyItems||[],evidence:P.evidence||[]}:{progress:P};
 return api("/api/"+ID+(isReview?"/annotations":"/save"),{method:"POST",body:JSON.stringify(body)}).then(function(){if(isReview)savedReviewSignature=currentSignature;Q("#saveState").textContent="已保存"}).catch(function(){dirty=true;Q("#saveState").textContent="保存失败";saveTimer=setTimeout(persist,5000)})
}

function scheduleSave(){clearTimeout(saveTimer);saveTimer=setTimeout(persist,1300)}setInterval(function(){if(dirty)persist()},20000)
function activeStudy(){return!!P.reading.runningSince||Object.values(P.qTimers).some(function(t){return t&&t.runningSince})}
function dwell(now){var dt=Math.min(2000,Math.max(0,now-lastTick));lastTick=now;if(document.hidden||!activeStudy()||lastRegion!=="article")return;if(aveOverlay()&&Q("#side").classList.contains("open"))return;var best=null,area=0;document.querySelectorAll("#article p[data-p]").forEach(function(p){var r=p.getBoundingClientRect(),pane=Q(".article").getBoundingClientRect(),h=Math.max(0,Math.min(innerHeight,pane.bottom,r.bottom)-Math.max(0,pane.top,r.top));if(h>area){area=h;best=p}});if(best&&area>30){var k=best.dataset.p;P.paragraphMs[k]=(P.paragraphMs[k]||0)+dt;dirty=true}}
function tick(){dwell(Date.now());Q("#readTime").textContent=fmt(readingMs());var qt=Q("#qtime"),t=qTimer(currentQ);if(qt&&t)qt.textContent=fmt(t.firstCompleteMs!=null?t.firstCompleteMs:runningMs(t));requestAnimationFrame(tick)}
function suspend(){hiddenResume.reading=!!P.reading.runningSince;hiddenResume.q=null;if(hiddenResume.reading)pauseReading();Object.entries(P.qTimers).some(function(kv){var t=kv[1];if(t&&t.runningSince){hiddenResume.q=+kv[0];pauseQ(+kv[0]);return true}return false});persist()}
function resume(){if(hiddenResume.reading)P.reading.runningSince=new Date().toISOString();hiddenResume={reading:false,q:null};dirty=true;var b=Q("#pauseQBtn");if(b)b.textContent="继续本题计时";scheduleSave()}
async function submit(){for(var n=1;n<=X.questions.length;n++){var k=String(n),t=qTimer(n),kind=clientKind(X.questions[n-1]||{}),done=kind==="text"?!!String(P.responses[k]||"").trim():!!P.answers[k];if(!t||t.firstCompleteMs==null||!done||!P.confidence[k]){Q("#submitState").textContent="Q"+n+"尚未完成首答（答案+确定度）。";switchQ(n);Q("#side").classList.add("open");return}}pauseReading();Object.keys(P.qTimers).forEach(function(k){pauseQ(+k)});clearTimeout(saveTimer);saveTimer=null;dirty=false;var submitWait=Math.max(0,1100-(Date.now()-lastWriteAt));if(submitWait)await new Promise(function(resolve){setTimeout(resolve,submitWait)});Q("#submitAll").disabled=true;Q("#submitState").textContent="提交中…";try{var d=await api("/api/"+ID+"/submit",{method:"POST",body:JSON.stringify({progress:P})});X.completedAt=d.completedAt;X.expiresAt=d.expiresAt;X.result=d;renderResult(d)}catch(e){Q("#submitAll").disabled=false;Q("#submitState").textContent=e.message}}
function attentionHtml(a){
  if(!a.attention)return"";
  var at=a.attention,parts=[],marked=at.promptSignals.filter(function(x){return x.marked}),missed=at.missedPromptSignals||[];
  if(at.promptSignals.length)parts.push('<p><b>题干限定词：</b>'+marked.length+'/'+at.promptSignals.length+' 个候选被勾画'+(missed.length?'；未标候选：<span class="warn">'+E(missed.map(function(x){return x.term}).join(" / "))+'</span>':"")+'</p>');
  if(at.highInvestmentWrong)parts.push('<p class="warn"><b>高投入干扰项候选：</b>你在最终错误选项 '+E(at.selectedOption)+' 上做过黄色/蓝色重点标记。这里只提示复盘，不直接判定为错误原因。</p>');
  if(at.unmarkedAbsoluteInSelected&&at.unmarkedAbsoluteInSelected.length)parts.push('<p><b>所选项中的绝对化表达候选：</b>'+E(at.unmarkedAbsoluteInSelected.map(function(x){return x.term}).join(" / "))+'（当时未勾画）</p>');
  if(at.hardPrompt||at.hardOptions.length)parts.push('<p><b>红标疑难：</b>'+(at.hardPrompt?"题干 ":"")+(at.hardOptions.length?"选项 "+E(at.hardOptions.join("/")):"")+'</p>');
  var optFocus=["A","B","C","D"].filter(function(k){return at.options[k]&&at.options[k].total}).map(function(k){return k+"("+at.options[k].total+")"}).join(" · ");
  if(optFocus)parts.push('<p><b>选项勾画分布：</b>'+E(optFocus)+'</p>');
  return parts.length?'<div class="attentionBox"><b>你的题面注意力</b>'+parts.join("")+'</div>':"";
}
function reviewDiagnosis(a){
  if(a.kind!=="choice")return"";
  var ok=a.user===a.correct;
  if(!ok&&a.evidenceHit===true&&a.questionType==="vocabulary")return "证据定位正确；重点复盘语境词义辨析，而不是重新找段落。";
  if(!ok&&a.evidenceHit===true)return "证据定位正确；错误更可能出在选项判断或范围辨析。";
  if(!ok&&a.evidenceHit===false)return "答案与证据定位都需要复盘，先重新确定原文依据。";
  if(ok&&a.confidence===1)return "低确信正确：不要按“已掌握”处理，快速复述一次依据。";
  if(ok&&a.confidence===3)return "高确信正确：抽查证据即可，无需重复精读。";
  return ok?"正确；核对一次证据后即可通过。":"重点复盘本题。";
}
async function markReviewDone(){
  var b=Q("#reviewDone");if(!b)return;b.disabled=true;b.textContent="记录中…";
  try{var d=await api("/api/"+ID+"/reviewed",{method:"POST",body:"{}"});X.result.reviewedAt=d.reviewedAt;b.textContent="✓ 本机复盘已记录";b.classList.add("done");Q("#reviewStatus").textContent="已记录本机复盘。正式复盘仍由主机评估员验收。"}
  catch(e){b.disabled=false;b.textContent="记录本机复盘";Q("#reviewStatus").textContent=e.message}
}
function renderResult(d){
  X.result=d;reviewFocus={q:currentQ,target:"standard"};if(!savedReviewSignature)savedReviewSignature=annotationSignature();Q("#submitAll").disabled=true;renderArticle();Q("#submitAll").textContent="已提交";
  var pct=d.objectiveTotal?Math.round(d.score*100/d.objectiveTotal):null;
  Q("#submitState").innerHTML='<div class="scoreCard"><div><b>'+d.score+'/'+d.objectiveTotal+'</b><span>正确题数</span></div><div><b>'+pct+'%</b><span>正确率</span></div></div><span class="status">正式成绩以主机为准；完整学习标记与诊断当前保存在本机。</span>';
  function qTypeZh(t){return({main_idea:"主旨题",detail:"细节题",inference:"推理题",attitude_purpose:"态度/目的题",paragraph_function:"段落功能题",vocabulary:"词义题"})[t]||t||"阅读题"}
  var rows=d.analysis.map(function(a,i){
    var hit=a.evidenceHit==null?"":(a.evidenceHit?'<span class="good">证据段落命中</span>':'<span class="warn">证据段落未命中</span>');
    if(a.kind==="text")return'<div class="bresult"><div class="resultLine"><span class="resultBadge neutral">文本题</span><b>Q'+(i+1)+' · 首答 '+fmt(a.firstAnswerMs)+'</b></div><p><b>你的答案：</b>'+E(a.user)+'</p>'+(a.referenceAnswer?'<p><b>参考：</b>'+E(a.referenceAnswer)+'</p>':"")+(a.why?'<p><b>中文解析：</b>'+E(a.why)+'</p>':"")+'</div>';
    var ok=a.user===a.correct,status=ok?'<span class="resultBadge correct">✓ 正确</span>':'<span class="resultBadge wrong">✕ 错误</span>',wrong=Object.entries(a.wrong||{}).map(function(kv){return'<li><b>'+E(kv[0])+'：</b>'+E(kv[1])+'</li>'}).join("");
    return'<div class="bresult">'+status+'<div class="resultLine"><b>Q'+(i+1)+' · '+E(qTypeZh(a.questionType))+'</b><span>难度 '+E(a.difficultyLevel)+'/5</span><span>你的 '+E(a.user)+' · 正确 '+E(a.correct)+'</span><span>确定度 '+E(a.confidence)+'/3</span><span>首答 '+fmt(a.firstAnswerMs)+'</span></div>'+(a.difficultyReason?'<p><b>本题难点：</b>'+E(a.difficultyReason)+'</p>':"")+'<p class="'+(ok?'good':'bad')+'"><b>'+E(reviewDiagnosis(a))+'</b></p><p>'+hit+(a.userEvidenceParagraphs.length?' · 你标了 P'+a.userEvidenceParagraphs.join(",P"):"")+'</p><p><b>证据原句：</b>'+E(a.evidence)+'</p>'+(a.evidenceZh?'<p><b>中文定位：</b>'+E(a.evidenceZh)+'</p>':"")+'<p><b>中文解析：</b>'+E(a.why)+'</p>'+(wrong?'<div class="attentionBox"><b>干扰项排除</b><ul>'+wrong+'</ul></div>':"")+(a.skill?'<p><b>本题方法：</b>'+E(a.skill)+'</p>':"")+attentionHtml(a)+'</div>';
  }).join("");
  var ds=d.diagnostics.paragraphTop.map(function(r){return"<li>P"+r.paragraph+"："+fmt(r.ms)+" "+(r.priority==="high"?'· <b class="bad">高停留+红标，优先复盘</b>':r.priority==="candidate"?'· <span class="warn">高停留疑难候选</span>':r.priority==="manual"?"· 红标疑难":"")+"</li>"}).join("");
  var studyHtml=personalSavedReviewHtml();
  var qa=d.diagnostics.questionAttention||{},qsum='<div class="attentionBox"><b>题干/选项注意力汇总</b><p>高风险题干词候选：'+(qa.promptSignalsMarked||0)+'/'+(qa.promptSignals||0)+' 已勾画。</p>'+(qa.missedCueQuestions&&qa.missedCueQuestions.length?'<p>存在未标题干限定词候选：Q'+E(qa.missedCueQuestions.join(", Q"))+'。</p>':"")+(qa.highInvestmentWrong&&qa.highInvestmentWrong.length?'<p class="warn">高投入干扰项候选：Q'+E(qa.highInvestmentWrong.join(", Q"))+'。</p>':"")+(qa.hardPromptQuestions&&qa.hardPromptQuestions.length?'<p>题干红标：Q'+E(qa.hardPromptQuestions.join(", Q"))+'。</p>':"")+(qa.hardOptionQuestions&&qa.hardOptionQuestions.length?'<p>选项红标：Q'+E(qa.hardOptionQuestions.join(", Q"))+'。</p>':"")+'</div>';
  var review='<div class="reviewCard"><b>本次复盘怎么做</b><ol><li>先处理错误题；若证据已命中，就只复盘选项/词义判断。</li><li>再看低确信正确题，口头说出证据，不必重读全文。</li><li>高确信正确且证据命中的题直接通过。</li><li>最后看你自己保存的词汇/短语，并完成3句以内复述。</li></ol><button id="reviewDone" class="btn primary" type="button">'+(d.reviewedAt?"✓ 本机复盘已记录":"记录本机复盘")+'</button><div id="reviewStatus" class="status">'+(d.reviewedAt?"本机复盘已记录；正式状态以主机为准。":"完成上述复盘后再点击。")+'</div></div>';
  Q("#analysis").innerHTML="<h2>B卷 · 学习诊断与复盘</h2><p class='status'>每题的正确答案、选项与解析已放在对应原题下面，直接切换题目对照。</p>"+"<h3>学习诊断</h3><p>本篇总计时：<b>"+fmt(d.diagnostics.readingMs)+"</b></p><ul>"+ds+"</ul>"+qsum+personalMarkedReviewHtml()+studyHtml+(d.highFrequencyWords&&d.highFrequencyWords.length?"<h3>高频词</h3><ul>"+d.highFrequencyWords.map(function(v){return"<li>"+E(v)+"</li>"}).join("")+"</ul>":"")+(d.vocab&&d.vocab.length?"<h3>核心词汇</h3><ul>"+d.vocab.map(function(v){return"<li>"+E(v)+"</li>"}).join("")+"</ul>":"")+(d.phrases&&d.phrases.length?"<h3>高价值短语</h3><ul>"+d.phrases.map(function(v){return"<li>"+E(v)+"</li>"}).join("")+"</ul>":"")+(d.sentencePatterns&&d.sentencePatterns.length?"<h3>可迁移句式</h3><ul>"+d.sentencePatterns.map(function(v){return"<li>"+E(v)+"</li>"}).join("")+"</ul>":"")+(d.memoryRecommendations&&d.memoryRecommendations.length?"<h3>推荐记忆</h3><ul>"+d.memoryRecommendations.map(function(v){return"<li>"+E(v)+"</li>"}).join("")+"</ul>":"")+(d.recap?"<h3>复述任务</h3><p>"+E(d.recap)+"</p>":"")+review;
  var rb=Q("#reviewDone");if(rb){if(d.reviewedAt)rb.disabled=true;else rb.onclick=markReviewDone}
  renderPanel();
}
async function init(){try{var d=await api("/api/"+ID);X=d.exercise;P=X.progress||{marks:[],qMarks:[],studyItems:[],answers:{},responses:{},confidence:{},startedAt:null,reading:{elapsedMs:0,runningSince:null},qTimers:{},paragraphMs:{},evidence:[],activeQuestion:1};if(!P.marks)P.marks=[];if(!P.qMarks)P.qMarks=[];if(!P.studyItems)P.studyItems=[];if(!P.answers)P.answers={};if(!P.responses)P.responses={};if(!P.confidence)P.confidence={};if(!P.reading)P.reading={elapsedMs:0,runningSince:null};if(!P.qTimers)P.qTimers={};if(!P.paragraphMs)P.paragraphMs={};if(!P.evidence)P.evidence=[];normalizeExistingMarkDisplay();savedReviewSignature=annotationSignature();currentQ=P.activeQuestion||1;var labels={reading:"阅读 Part A",cloze:"完形填空",new_type:"新题型",translation:"翻译",writing:"写作"};Q("#title").textContent=X.title;Q("#meta").textContent=(labels[X.exerciseType]||"英语练习")+" · "+(X.source&&X.source.media?X.source.media:"训练材料")+" · "+(X.wordCount||"")+" words · "+(X.difficulty||"");var diffTitle=X.difficultyLevel?("难度 "+X.difficultyLevel+"/5"):(X.difficulty||"难度说明"),diffText=X.difficultyNote||"",adapt=X.adaptiveNote||"";Q("#difficultyInfo").innerHTML="";document.querySelectorAll("#modeNav [data-mode]").forEach(function(a){var active=a.dataset.mode===X.exerciseType;a.classList.toggle("on",active);if(active){a.setAttribute("aria-current","page");a.onclick=function(e){e.preventDefault()}}});renderReadingButton();renderArticle();renderPanel();syncTranslationToggle();Q("#saveState").textContent="已载入";if(d.result){X.result=d.result;reviewFocus={q:currentQ,target:"standard"};renderResult(d.result);renderArticle()}requestAnimationFrame(tick)}catch(e){Q("#app").innerHTML='<section class="card"><h2>练习不可用</h2><p>'+E(e.message)+'</p><p class="small">请返回学习概览，核对主机状态。</p></section>'}}
document.querySelectorAll("[data-theme]").forEach(function(b){b.onclick=function(){setTheme(b.dataset.theme)}});setTheme(document.documentElement.dataset.theme||"light");
Q("#readBtn").onclick=beginReading;Q("#translationToggle").onclick=function(){var on=!translationOn();try{localStorage.setItem("kaoyanReaderTranslationAidV1",on?"1":"0")}catch(e){}renderArticle();renderPanel()};document.querySelectorAll("[data-mark]").forEach(function(b){b.addEventListener("pointerdown",function(e){e.preventDefault()});b.onclick=function(){armPen(b.dataset.mark)}});Q("#saveVocab").addEventListener("pointerdown",function(e){e.preventDefault()});Q("#saveVocab").onclick=function(){armPen("vocab")};Q("#startPhrase").onclick=function(){armPen("phrase")};Q("#studyToggle").onclick=function(){if(Q("#markDock").classList.contains("show"))hideMarkDock();else showMarkDock(null)};Q("#cancelStudy").onclick=cancelStudyRange;Q("#undoMark").onclick=undoLatestMark;Q("#clearMarks").onclick=showClearSheet;document.querySelectorAll("[data-clear]").forEach(function(b){b.onclick=function(){clearScope(b.dataset.clear)}});Q("#clearSheet").addEventListener("click",function(e){if(e.target===Q("#clearSheet"))hideClearSheet()});Q("#cancelMark").onclick=function(){armPen("");pendingSel=null;if(getSelection())getSelection().removeAllRanges();hideMarkDock()};Q("#article").addEventListener("pointerdown",function(e){lastRegion="article";var p=e.target.closest&&e.target.closest("p[data-p]");if(p)lastPara=+p.dataset.p});Q("#article").addEventListener("click",articleClick);Q("#side").addEventListener("pointerdown",function(){lastRegion="question"});document.addEventListener("selectionchange",captureSel);window.addEventListener("scroll",function(){if(pendingSel&&!aveOverlay())hideMarkDock()},{passive:true});Q("#cancelEv").onclick=cancelEvidence;Q("#qToggle").onclick=function(){Q("#side").classList.add("open");lastRegion="question"};Q("#closeSide").onclick=function(){Q("#side").classList.remove("open");lastRegion="article"};Q("#prevQ").onclick=function(){switchQ(currentQ-1)};Q("#nextQ").onclick=function(){switchQ(currentQ+1)};Q("#submitAll").onclick=submit;document.addEventListener("visibilitychange",function(){if(document.hidden)suspend();else resume()});window.addEventListener("pagehide",suspend);(function(){var k="readerDisclaimerAcceptedV1",m=Q("#readerDisclaimer"),b=Q("#acceptReaderDisclaimer");if(!m||!b)return;var ok=false;try{ok=localStorage.getItem(k)==="1"}catch(e){}if(!ok)m.hidden=false;b.onclick=function(){try{localStorage.setItem(k,"1")}catch(e){}m.hidden=true}})();
var fixedPenKey="readerFixedPenV1:"+ID,fixedPen="";
try{fixedPen=localStorage.getItem(fixedPenKey)||""}catch(e){}
if(!["core","logic","prep","hard","center","vocab","phrase","evidence"].includes(fixedPen))fixedPen="";
var fixedPenChip=document.createElement("div");fixedPenChip.id="fixedPenChip";fixedPenChip.hidden=true;fixedPenChip.innerHTML='<span id="fixedPenName"></span><button type="button" id="fixedPenStop">取消画笔 ×</button>';document.body.appendChild(fixedPenChip);
var fixedLabels={core:"黄笔",logic:"蓝笔",prep:"介词笔",hard:"红笔",center:"中心句笔",vocab:"词汇笔",phrase:"短语笔",evidence:"证据笔"};
function updateFixedPen(){fixedPenChip.hidden=!fixedPen;Q("#fixedPenName").textContent="✎ "+(fixedLabels[fixedPen]||"")+" · 连续勾画";Q("#studyToggle").textContent=fixedPen?"✎ "+fixedLabels[fixedPen]:"标记";Q("#studyToggle").classList.toggle("penArmed",!!fixedPen);document.querySelectorAll("#markDock [data-mark]").forEach(function(b){b.classList.toggle("penArmed",b.dataset.mark===fixedPen)});Q("#saveVocab").classList.toggle("penArmed",fixedPen==="vocab");Q("#startPhrase").classList.toggle("penArmed",fixedPen==="phrase")}
function armPen(mode){fixedPen=mode;pendingSel=null;var previous=getSelection();if(previous)previous.removeAllRanges();if(studyRangeMode)cancelStudyRange();if(evMode)cancelEvidence();try{if(mode)localStorage.setItem(fixedPenKey,mode);else localStorage.removeItem(fixedPenKey)}catch(e){}hideMarkDock();updateFixedPen();Q("#saveState").textContent=mode?"已选"+fixedLabels[mode]+"；连续选择英文即可勾画，取消画笔才退出":"已退出画笔，可正常作答"}
Q("#fixedPenStop").onclick=function(){armPen("");var s=getSelection();if(s)s.removeAllRanges()};
var autoPenTimer=0,autoPenKey="",autoPenAt=0,penCachedSelection=null,penSelectionAt=0;
function cacheStablePenSelection(){
 if(!fixedPen||["evidence","phrase","center"].includes(fixedPen)||!X||!P)return;
 var sel=getSelection();if(!sel||sel.isCollapsed||!sel.toString().trim())return;
 captureSel();if(!pendingSel||pendingSel.e<=pendingSel.s)return;
 penCachedSelection=Object.assign({},pendingSel);penSelectionAt=Date.now();queueAutoPen(850);
}
function autoPenApply(){
 if(!fixedPen||["evidence","phrase","center"].includes(fixedPen)||!X||!P||evMode||studyRangeMode)return;
 var s=getSelection();if(s&&!s.isCollapsed&&s.toString().trim())captureSel();
 var z=(s&&!s.isCollapsed&&s.toString().trim()?pendingSel:null)||(Date.now()-penSelectionAt<2400?penCachedSelection:null);
 if(!z||z.e<=z.s)return;
 penCachedSelection=null;penSelectionAt=0;pendingSel=z;
 var key=z.scope+":"+(z.scope==="passage"?z.p:z.q+":"+z.field)+":"+z.s+":"+z.e;
 if(key===autoPenKey&&Date.now()-autoPenAt<750)return;autoPenKey=key;autoPenAt=Date.now();
 if(fixedPen==="evidence"){if(z.scope!=="passage"){Q("#saveState").textContent="证据笔仅勾画正文，题干可使用颜色笔";return}
 var t=evTarget||"general";P.evidence=P.evidence||[];if(!P.evidence.some(x=>x.q===currentQ&&x.target===t&&x.p===z.p&&x.s===z.s&&x.e===z.e)){appendUnified(P.evidence,{q:currentQ,target:t,p:z.p,s:z.s,e:z.e,group:"fixed_e_"+Date.now(),t:Date.now()},"evidence");P.evidence=P.evidence.slice(-120);dirty=true;renderArticle();renderPanel();scheduleSave()}
 }else if(fixedPen==="vocab")saveVocabSelection();
 else if(fixedPen==="phrase"){z=trimSelection(z);var now=Date.now(),m={type:"phrase",scope:z.scope,s:z.s,e:z.e,group:"fixed_p_"+now,t:now};
 if(z.scope==="passage")m.p=z.p;else{m.q=z.q;m.field=z.field}
 P.studyItems=P.studyItems||[];if(z.e>z.s&&!P.studyItems.some(x=>x.type==="phrase"&&x.scope===m.scope&&x.s===m.s&&x.e===m.e&&(m.scope==="passage"?x.p===m.p:(x.q===m.q&&x.field===m.field)))){appendUnified(P.studyItems,m,"phrase");dirty=true;renderArticle();renderPanel();scheduleSave()}
 }else applyMark(fixedPen);
 pendingSel=null;var selection=getSelection();if(selection)selection.removeAllRanges();Q("#saveState").textContent="标记完成；"+fixedLabels[fixedPen]+"保持待勾画状态";updateFixedPen()
}
function queueAutoPen(delay){if(!fixedPen)return;clearTimeout(autoPenTimer);autoPenTimer=setTimeout(autoPenApply,delay)}
document.addEventListener("selectionchange",function(){if(fixedPen)setTimeout(cacheStablePenSelection,70)});
[Q("#article"),Q("#question")].filter(Boolean).forEach(function(el){el.addEventListener("mouseup",function(){setTimeout(cacheStablePenSelection,35);queueAutoPen(950)});el.addEventListener("touchend",function(){setTimeout(cacheStablePenSelection,180);setTimeout(cacheStablePenSelection,550);queueAutoPen(1100)},{passive:true});el.addEventListener("contextmenu",function(){setTimeout(cacheStablePenSelection,120);queueAutoPen(1200)});el.addEventListener("keyup",function(e){if(e.key==="Shift"||e.shiftKey){setTimeout(cacheStablePenSelection,35);queueAutoPen(500)}})});
updateFixedPen();

/* Single tap picks the word under the pointer. A second tap completes the range. */
function connectMarkerGroups(rows,last){
 if(!last)return;
 var set=[last],raw=String(X.passage[last.p]||"");
 var match=function(a,b){if(a.q!==b.q||a.target!==b.target||a.p!==b.p)return false;var gap=Math.max(a.s,b.s)-Math.min(a.e,b.e);if(gap<=0)return true;var e=Math.min(a.e,b.e),f=Math.max(a.s,b.s);return gap<=3&&!raw.slice(e,f).trim()};
 var changed=true;while(changed){changed=false;rows.forEach(function(r){if(set.includes(r))return;if(set.some(function(x){return match(x,r)})){set.push(r);changed=true}})}
 if(set.length<2)return;var old=set.filter(x=>x!==last).sort((a,b)=>(a.t||0)-(b.t||0))[0];
 var group=old&&(old.group||("e_"+(old.t||Date.now())));if(!group)return;
 var groups=new Set(set.map(x=>x.group).filter(Boolean));
 rows.forEach(function(x){if(set.includes(x)||groups.has(x.group))x.group=group});
}
function connectPhraseGroups(rows,newOnes){
 if(!newOnes||!newOnes.length)return;
 var selected=new Set(newOnes),parts=newOnes.slice(),changed=true;
 function joins(a,b){
  if(a.type!=="phrase"||b.type!=="phrase"||a.scope!==b.scope)return false;
  if(a.scope==="question"&&(a.q!==b.q||a.field!==b.field))return false;
  if(a.scope==="passage"&&a.p!==b.p)return false;
  if(a.s<=b.e&&b.s<=a.e)return true;
  var gap=Math.max(a.s,b.s)-Math.min(a.e,b.e),lo=Math.min(a.e,b.e),hi=Math.max(a.s,b.s);
  if(gap>3||gap<0||a.scope!=="passage")return false;
  return !String(X.passage[a.p]||"").slice(lo,hi).trim()
 }
 while(changed){changed=false;rows.forEach(function(row){
  if(row.type!=="phrase"||selected.has(row)||!parts.some(x=>joins(x,row)))return;
  var group=row.group||"";
  rows.forEach(function(x){
   if(x.type!=="phrase"||selected.has(x))return;
   if(x===row||(group&&x.group===group)){selected.add(x);parts.push(x);changed=true}
  })
 })}
 parts=parts.filter(x=>x.e>x.s).sort((a,b)=>String(a.scope).localeCompare(String(b.scope))||(a.p||0)-(b.p||0)||(a.q||0)-(b.q||0)||String(a.field||"").localeCompare(String(b.field||""))||a.s-b.s);
 var merged=[];
 parts.forEach(function(x){
  var last=merged[merged.length-1];
  if(last&&joins(last,x)){last.s=Math.min(last.s,x.s);last.e=Math.max(last.e,x.e)}
  else merged.push({type:"phrase",scope:x.scope,p:x.p,q:x.q,field:x.field,s:x.s,e:x.e})
 });
 var prior=[...selected].filter(x=>!newOnes.includes(x)).sort((a,b)=>(a.t||0)-(b.t||0))[0],group=prior&&(prior.group||("p_"+(prior.t||Date.now())))||newOnes[0].group||("p_"+Date.now()),now=Date.now();
 rows.splice(0,rows.length,...rows.filter(x=>!selected.has(x)),...merged.map(function(x){
  var item={type:"phrase",scope:x.scope,s:x.s,e:x.e,group:group,t:now};
  if(x.scope==="passage")item.p=x.p;else{item.q=x.q;item.field=x.field}
  return item
 }))
}
Q("#article").addEventListener("click",function(e){
 if(!fixedPen||!["evidence","phrase","center"].includes(fixedPen)||e.target.closest("button"))return;
 e.preventDefault();e.stopImmediatePropagation();
 if(fixedPen==="evidence"){
  if(!evMode){evMode={q:currentQ,target:evTarget||"general"};evStart=null}
  var was=!!evStart;evClick(e);
  Q("#saveState").textContent=was?"证据已保存；继续点起点→终点补画":"证据起点已定位；请轻点终点";
  return
 }
 if(fixedPen==="phrase"){
  if(!studyRangeMode){studyRangeMode={type:"phrase"};studyStart=null}
  var was=!!studyStart;studyRangeClick(e);
  Q("#saveState").textContent=was?"短语已保存；可以继续两次点击补画":"短语起点已定位；请轻点终点";
  return
 }
 var el=e.target.closest("[data-ptext]"),c=caretAt(e.clientX,e.clientY);
 if(!el||!c)return;var p=+el.dataset.ptext,o=charOffset(el,c.node,c.offset),raw=String(X.passage[p]||"");
 if(o==null||!raw)return;
 var spans=sentenceRanges(raw),found=spans.find(r=>o>=r.s&&o<=r.e);if(!found)return;
 var start=found.s,end=found.e;while(start<end&&/s/.test(raw[start]))start++;while(end>start&&/s/.test(raw[end-1]))end--;
 if(end>start&&!(P.marks||[]).some(m=>m.p===p&&m.s===start&&m.e===end&&m.k==="center")){
  appendUnified(P.marks,{p:p,s:start,e:end,k:"center",t:Date.now()},"mark");dirty=true;renderArticle();scheduleSave()
 }
 Q("#saveState").textContent="中心句已标记；其他颜色及证据仍可叠加"
},true);
document.addEventListener("pointerdown",function(e){
 if(Q("#markDock").classList.contains("show")&&!e.target.closest("#markDock")&&!e.target.closest("#studyToggle"))hideMarkDock()
},true);

var markFloatSize="auto",markPanelStored=null;
try{markFloatSize=localStorage.getItem("readerDockScaleV2")||"auto";markPanelStored=JSON.parse(localStorage.getItem("readerPanelXYV2")||"null")}catch(e){}
if(!["auto","compact","large"].includes(markFloatSize))markFloatSize="auto";
var grip=document.createElement("span");grip.id="privatePenGrip";grip.textContent="⠿";grip.title="拖动";fixedPenChip.insertBefore(grip,fixedPenChip.firstChild);
var controls=document.createElement("div");controls.id="markDragRow";controls.innerHTML='<span id="markDragGrip">⠿ 拖动工具</span><button id="markSizeBtn" type="button">尺寸：自动</button>';Q("#markDock").insertBefore(controls,Q("#markDock").firstChild);
function clampFloat(el,x,y){return{x:Math.max(8,Math.min(innerWidth-el.offsetWidth-8,x)),y:Math.max(8,Math.min(innerHeight-el.offsetHeight-8,y))}}
function setFloat(el,x,y){var p=clampFloat(el,x,y);el.style.left=p.x+"px";el.style.top=p.y+"px";el.style.right="auto";el.style.bottom="auto"}
function dragFloat(el,handle,key,after){
 var stored=null;try{stored=JSON.parse(localStorage.getItem(key)||"null")}catch(e){}
 var move=null,preventClick=false;
 function restore(){if(!el.offsetWidth||!el.offsetHeight)return;if(stored&&Number.isFinite(stored.x)&&Number.isFinite(stored.y))setFloat(el,stored.x*Math.max(1,innerWidth-el.offsetWidth),stored.y*Math.max(1,innerHeight-el.offsetHeight));else if(!el.style.left){var rect=el.getBoundingClientRect();setFloat(el,rect.left,rect.top)}if(after)after()}
 handle.addEventListener("pointerdown",function(e){if(e.button!==0)return;var rect=el.getBoundingClientRect();move={id:e.pointerId,x:e.clientX,y:e.clientY,left:rect.left,top:rect.top,moved:false};try{handle.setPointerCapture(e.pointerId)}catch(ex){}},true);
 handle.addEventListener("pointermove",function(e){if(!move||e.pointerId!==move.id)return;var dx=e.clientX-move.x,dy=e.clientY-move.y;if(!move.moved&&Math.hypot(dx,dy)<7)return;move.moved=true;setFloat(el,move.left+dx,move.top+dy);if(after)after();e.preventDefault()},true);
 function end(e){if(!move||e.pointerId!==move.id)return;if(move.moved){var v=el.getBoundingClientRect();stored={x:v.left/Math.max(1,innerWidth-el.offsetWidth),y:v.top/Math.max(1,innerHeight-el.offsetHeight)};try{localStorage.setItem(key,JSON.stringify(stored))}catch(ex){}preventClick=true;setTimeout(function(){preventClick=false},400)}move=null}
 handle.addEventListener("pointerup",end,true);handle.addEventListener("pointercancel",end,true);
 handle.addEventListener("click",function(e){if(preventClick){e.preventDefault();e.stopImmediatePropagation();preventClick=false}},true);
 window.addEventListener("resize",restore);restore();return restore
}
function layoutMarkDock(){
 var d=Q("#markDock");if(!d.classList.contains("show"))return;
 var w=markFloatSize==="compact"?255:markFloatSize==="large"?460:innerWidth>=900?435:Math.min(365,Math.max(280,innerWidth*.86));w=Math.min(innerWidth-16,Math.max(220,w));d.style.setProperty("--float-w",w+"px");
 var b=Q("#studyToggle").getBoundingClientRect(),h=Math.min(d.scrollHeight,innerHeight*.65,510);
 var x=markPanelStored&&Number.isFinite(markPanelStored.x)?markPanelStored.x*Math.max(1,innerWidth-w):b.right-w;
 var y=markPanelStored&&Number.isFinite(markPanelStored.y)?markPanelStored.y*Math.max(1,innerHeight-h):b.top>h+18?b.top-h-10:b.bottom+10;
 x=Math.max(8,Math.min(innerWidth-w-8,x));y=Math.max(8,Math.min(innerHeight-h-8,y));d.style.setProperty("--float-x",x+"px");d.style.setProperty("--float-y",y+"px")
}
var origShow=showMarkDock;showMarkDock=function(r){origShow(null);requestAnimationFrame(layoutMarkDock)};
Q("#markSizeBtn").textContent="尺寸："+({auto:"自动",compact:"紧凑",large:"宽大"}[markFloatSize]);
Q("#markSizeBtn").onclick=function(){markFloatSize=markFloatSize==="auto"?"compact":markFloatSize==="compact"?"large":"auto";try{localStorage.setItem("readerDockScaleV2",markFloatSize)}catch(e){}this.textContent="尺寸："+({auto:"自动",compact:"紧凑",large:"宽大"}[markFloatSize]);layoutMarkDock()};
dragFloat(Q("#studyToggle"),Q("#studyToggle"),"readerBallXYV2",layoutMarkDock);
var restoreChip=dragFloat(fixedPenChip,grip,"readerChipXYV2",null);
var prevUpdate=updateFixedPen;updateFixedPen=function(){prevUpdate();if(!fixedPenChip.hidden)requestAnimationFrame(restoreChip)};
var panelDrag=null;
Q("#markDragGrip").addEventListener("pointerdown",function(e){var r=Q("#markDock").getBoundingClientRect();panelDrag={id:e.pointerId,x:e.clientX,y:e.clientY,l:r.left,t:r.top,moved:false};try{this.setPointerCapture(e.pointerId)}catch(ex){}});
Q("#markDragGrip").addEventListener("pointermove",function(e){if(!panelDrag||e.pointerId!==panelDrag.id)return;var dx=e.clientX-panelDrag.x,dy=e.clientY-panelDrag.y;if(!panelDrag.moved&&Math.hypot(dx,dy)<7)return;panelDrag.moved=true;var p=clampFloat(Q("#markDock"),panelDrag.l+dx,panelDrag.t+dy);Q("#markDock").style.setProperty("--float-x",p.x+"px");Q("#markDock").style.setProperty("--float-y",p.y+"px");e.preventDefault()});
Q("#markDragGrip").addEventListener("pointerup",function(e){if(!panelDrag||e.pointerId!==panelDrag.id)return;if(panelDrag.moved){var v=Q("#markDock").getBoundingClientRect();markPanelStored={x:v.left/Math.max(1,innerWidth-v.width),y:v.top/Math.max(1,innerHeight-v.height)};try{localStorage.setItem("readerPanelXYV2",JSON.stringify(markPanelStored))}catch(ex){}}panelDrag=null});
window.addEventListener("resize",layoutMarkDock);

init()
})();
