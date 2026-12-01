import pathlib,subprocess,tempfile,socket,time,urllib.request,urllib.error,urllib.parse,re
HERE=pathlib.Path(__file__).resolve().parent
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None
opener=urllib.request.build_opener(NoRedirect())
with tempfile.TemporaryDirectory() as d:
    r=pathlib.Path(d);(r/'_store').mkdir();(r/'sessions').mkdir()
    (r/'reader-authorize-v60.php').write_bytes((HERE/'reader-authorize-v60.php').read_bytes())
    (r/'admin-security.php').write_bytes((HERE.parent.parent/'site'/'admin-security.php').read_bytes())
    (r/'_store'/'reader-sso-core-v60.php').write_bytes((HERE/'reader-sso-core-v60.php').read_bytes())
    (r/'_store'/'reader-sso-key-v57.php').write_text("<?php return str_repeat('a',64);")
    (r/'server-core.php').write_text("<?php function stored_read($k){return ['password_hash'=>'fixture-hash','security_rev'=>'fixture-rev','totp_secret'=>str_repeat('A',32)];}")
    (r/'router.php').write_text("""<?php
$_SERVER['HTTP_HOST']='avenqir.bg5.net';$_SERVER['HTTPS']='on';
if(parse_url($_SERVER['REQUEST_URI'],PHP_URL_PATH)==='/fixture-login'){
require __DIR__.'/server-core.php';require __DIR__.'/admin-security.php';
session_name('AVENQIR_ADMIN');session_start();session_regenerate_id(true);
$_SESSION=['logged'=>true,'auth_tag'=>aq_auth_tag(stored_read('auth')),'until'=>time()+600];
if(($_GET['mode']??'')==='expired')$_SESSION['until']=time()-1;
if(($_GET['mode']??'')==='revoked')$_SESSION['auth_tag']='revoked';
echo 'fixture';exit;
}
require __DIR__.'/reader-authorize-v60.php';
""")
    with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
    proc=subprocess.Popen(['php','-d','session.save_path='+str(r/'sessions'),'-S',f'127.0.0.1:{port}',str(r/'router.php')],cwd=r,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    def req(path,cookie='',data=None,origin='https://avenqir.bg5.net'):
        headers={'Origin':origin}
        if cookie:headers['Cookie']=cookie
        if data is not None:headers['Content-Type']='application/x-www-form-urlencoded'
        q=urllib.request.Request(f'http://127.0.0.1:{port}'+path,data=urllib.parse.urlencode(data).encode() if data is not None else None,headers=headers)
        try:a=opener.open(q,timeout=3)
        except urllib.error.HTTPError as e:a=e
        with a:return a.code,a.headers,a.read().decode()
    def login(mode=''):
        c,h,b=req('/fixture-login?mode='+mode);assert c==200
        return h.get('Set-Cookie').split(';')[0]
    state='b'*64;url='/reader-authorize-v60.php?state='+state
    try:
        for _ in range(40):
            try:
                with socket.create_connection(('127.0.0.1',port),timeout=.1):break
            except OSError:time.sleep(.05)
        c,h,b=req(url);assert c==200 and '尚未检测到有效' in b and 'name="csrf"' not in b
        for mode in ['expired','revoked']:
            c,h,b=req(url,login(mode));assert c==200 and 'name="csrf"' not in b
        cookie=login();c,h,b=req(url,cookie);assert c==200 and '原 AVE 登录有效' in b
        csrf=re.search(r'name="csrf" value="([a-f0-9]{64})"',b).group(1)
        form={'action':'authorize','state':state,'csrf':csrf}
        c,h,b=req('/reader-authorize-v60.php',cookie,form,'https://evil.invalid');assert c==403
        c,h,b=req('/reader-authorize-v60.php',cookie,{**form,'csrf':'0'*64});assert c==403
        c,h,b=req('/reader-authorize-v60.php',cookie,{**form,'state':'c'*64});assert c==403
        c,h,b=req('/reader-authorize-v60.php',cookie,form);assert c==303 and h['Location'].startswith('https://practice-ave.claua.de/reader-learn-v60.php#ave-grant=')
        grant=urllib.parse.unquote(h['Location'].split('#ave-grant=')[1])
        import base64,json
        payload=json.loads(base64.urlsafe_b64decode(grant.split('.')[0]+'==='))
        assert payload['amr']=='ave-authenticated-session' and payload['sub']=='reader-learner' and payload['state']==state
        c,h,b=req('/reader-authorize-v60.php',cookie,form);assert c==403
        print('V60_REAL_PHP_CONSENT_SESSION_CSRF_REPLAY_PASS')
    finally:proc.terminate();proc.wait(timeout=5)
