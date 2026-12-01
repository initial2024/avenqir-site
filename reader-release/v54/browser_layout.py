#!/usr/bin/env python3
"""Real local Chrome layout/interaction fixture. No production network, secrets or learning records."""
import http.server,json,pathlib,shutil,subprocess,tempfile,threading,re
HERE=pathlib.Path(__file__).resolve().parent
CHROME=shutil.which('google-chrome') or shutil.which('chromium') or shutil.which('chromium-browser')
assert CHROME,'Chrome required'
html=(HERE/'reader-learn-v54.php').read_text().split('?>',1)[1]
# Invented UI test text and answer-free learner payload; never use personal records.
article=('This is a synthetic layout fixture. It checks whether a long English sentence remains readable on a narrow screen. The content is not an actual examination passage. ')*6
packet={'id':'responsive-fixture-0001','title':'A synthetic reading layout fixture','exam':'english_1','kind':'reading','difficulty':'L4','article':article+'\n\n'+article,'questions':[{'id':i,'type':'detail','stem':'Which sentence describes the synthetic display fixture?','options':{c:'A deliberately long answer option used to check wrapping and readability in the narrow question panel.' for c in 'ABCD'}} for i in range(1,6)]}
mock="""<script>
window.__fixtureCalls=[];window.confirm=()=>true;
window.fetch=async function(path,options){
 if(path!=='/reader-api-v48.php')throw Error('Unexpected network path');
 const op=JSON.parse(options.body).op;window.__fixtureCalls.push(op);
 const packet=PACKET;
 const data=op==='whoami'?{id:'reader-learner',role:'learner'}:op==='status'?{history_verified:true,level:'L4',inventory:{L3:0,L4:1,L5:0},latest:{id:packet.id,state:'issued',issued_date:'2026-12-01'},decision:{action:'CONTINUE',reason:'UNFINISHED_EXISTING'}}:op==='exercise'?{packet,progress:{},evidence_marks:{}}:op==='save'||op==='evidence_save'?{saved:true}:null;
 if(!data)throw Error('Unexpected fixture op '+op);
 return new Response(JSON.stringify({ok:true,data}),{status:200,headers:{'Content-Type':'application/json'}});
};
try{localStorage.setItem('readerDisclaimerAcceptedV1','1');localStorage.removeItem('ave-private-reading-font-v54');}catch{}
window.addEventListener('error',e=>{document.documentElement.dataset.runtimeError=e.message||'resource error'});
</script>""".replace('PACKET',json.dumps(packet))
page=html.replace('<head>','<head>'+mock,1)
fixture="""<!doctype html><html><body><script>
const wait=async f=>{for(let i=0;i<160;i++){if(f())return;await new Promise(r=>setTimeout(r,50))}throw Error('timeout')};
function check(x,m){if(!x)throw Error(m)}
(async()=>{
 for(const [w,h,split] of [[360,800,false],[390,844,false],[844,390,true],[700,360,true],[1280,800,true]]){
  const frame=document.createElement('iframe');frame.style.cssText='border:0;width:'+w+'px;height:'+h+'px';frame.src='/reader-learn-v54.php';document.body.append(frame);
  await new Promise(r=>frame.onload=r);const v=frame.contentWindow,d=v.document;
  await wait(()=>d.querySelector('#ave-login-btn'));
  d.querySelector('#ave-token').value='a'.repeat(64);d.querySelector('#ave-login').requestSubmit();
  await wait(()=>!d.querySelector('#ave-open').disabled);d.querySelector('#ave-open').click();
  await wait(()=>d.querySelector('#article p')&&d.querySelector('#startQ'));
  const get=s=>d.querySelector(s),style=e=>v.getComputedStyle(e),r=e=>e.getBoundingClientRect();
  check(v.innerWidth===w,'viewport width '+w);
  check(!d.documentElement.dataset.runtimeError,'runtime error '+d.documentElement.dataset.runtimeError);
  check(d.documentElement.scrollWidth<=w+1,'horizontal overflow '+w);
  check(parseFloat(style(get('#article p')).fontSize)>=21,'small body '+w);
  check(style(get('#article .sentenceWrap')).display==='inline','sentence white space '+w);
  const available=d.documentElement.clientWidth;check(r(get('#app')).width>=available-2,'unused screen width '+w+' actual '+r(get('#app')).width+' available '+available);
  if(split){
    const a=r(get('.grid>.article')),b=r(get('.grid>.side'));
    check(b.left>=a.right-1&&a.width>240&&b.width>225,'bad columns '+w);
    check(a.bottom<=h+2&&b.bottom<=h+2&&a.height>=130,'viewport height '+w);
    check(get('.grid>.article').scrollHeight>get('.grid>.article').clientHeight,'article not independently scrollable '+w);
  }else{
    check(style(get('#side')).visibility==='hidden','offscreen panel accessible '+w);
    check(r(get('.grid>.article')).width>=available-28,'wide margins '+w);
    get('#qToggle').click();check(style(get('#side')).visibility==='visible','question panel not open '+w);
  }
  get('#startQ').click();await wait(()=>get('[data-answer="A"]'));
  check(parseFloat(style(get('[data-answer="A"]')).fontSize)>=19,'question option too small '+w);
  get('[data-answer="A"]').click();get('[data-conf="3"]').click();
  get('#ave-qfont-up').click();check(d.documentElement.dataset.aveSize==='23','font control failed '+w);
  check(parseFloat(style(get('#article p')).fontSize)===23,'font not applied '+w);
  check(v.localStorage.getItem('ave-private-reading-font-v54')==='23','font not persisted '+w);
  check(get('#ave-font-value').textContent==='23','font controls not synced '+w);get('#ave-qfont-down').click();
  if(!split){get('#closeSide').click();check(style(get('#side')).visibility==='hidden','close failed '+w)}
  check(!v.__fixtureCalls.some(x=>['issue','import','review_complete'].includes(x)),'unauthorized write');
  frame.remove();document.documentElement.dataset.tested=(document.documentElement.dataset.tested||'')+w+'x'+h+',';
 }
 document.documentElement.dataset.result='pass';
})().catch(e=>{document.documentElement.dataset.result='fail';document.documentElement.dataset.error=e.message});
</script></body></html>"""
class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_GET(self):
        p=self.path.split('?',1)[0]
        if p=='/':data=fixture.encode();kind='text/html; charset=utf-8'
        elif p=='/reader-learn-v54.php':data=page.encode();kind='text/html; charset=utf-8'
        elif p=='/reader-legacy-v52.css':data=(HERE.parent/'v52'/'reader-legacy-v52.css').read_bytes();kind='text/css'
        elif p in ['/reader-layout-v54.css','/reader-adapter-v54.js','/reader-legacy-v54.js']:
            data=(HERE/p[1:]).read_bytes();kind='text/css' if p.endswith('.css') else 'application/javascript'
        else:self.send_error(404);return
        self.send_response(200);self.send_header('Content-Type',kind);self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
with http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler) as server:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    with tempfile.TemporaryDirectory() as profile:
        run=subprocess.run([CHROME,'--headless','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--disable-gpu','--no-first-run','--user-data-dir='+profile,'--virtual-time-budget=45000','--dump-dom',f'http://127.0.0.1:{server.server_port}/'],capture_output=True,text=True,timeout=85,check=True)
    tag=re.search(r'<html[^>]*>',run.stdout)
    assert tag and 'data-result="pass"' in tag.group(),tag.group() if tag else 'No browser DOM'
    print('V54_REAL_CHROME_VIEWPORT_PASS',tag.group(),flush=True)
    server.shutdown()
