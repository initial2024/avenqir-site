#!/usr/bin/env python3
"""Isolated, create-only release for practice-ave.claua.de. Never touches AVENQIR."""
import base64, hashlib, hmac, io, json, os, re, ssl, ftplib, subprocess, tempfile
from pathlib import Path, PurePosixPath
HERE=Path(__file__).resolve().parent
DOMAIN='practice-ave.claua.de'
REMOTE=DOMAIN+'/htdocs'
PRIVATE='ave-reader-private'
PUBLIC={'index.php','api.php','ui.js','ui.css','setup.php','ave-reader-capability.php'}
PRIVATE_FILES={'cli.php','schema.sql','private-access-check.txt','src/Quality.php','src/Store.php','src/Scheduler.php','src/History.php','src/Install.php','src/Service.php','src/Http.php'}
def sha(b):return hashlib.sha256(b).hexdigest()
def payload():
    m=json.loads((HERE/'payload.json').read_text())
    expected={'htdocs/'+x for x in PUBLIC-{'setup.php','ave-reader-capability.php'}}|{PRIVATE+'/'+x for x in PRIVATE_FILES}
    out={}
    for e in m['files']:
        p=e['path'];b=base64.b64decode(e['base64'],validate=True)
        if p not in expected or p in out or sha(b)!=e['sha256']:raise ValueError('Payload path or hash mismatch')
        out[p]=b
    if set(out)!=expected:raise ValueError('Payload missing file')
    out['htdocs/index.php']=out['htdocs/index.php'].replace(b'Referrer-Policy: no-referrer',b'Referrer-Policy: same-origin')
    out['htdocs/api.php']=out['htdocs/api.php'].replace(b"if(strtolower($_SERVER['HTTP_HOST']??'')!=='practice-ave.claua.de')",b"if(!in_array($_SERVER['HTTPS']??'', ['on','1'],true)||strtolower($_SERVER['HTTP_HOST']??'')!=='practice-ave.claua.de')")
    out['htdocs/setup.php']=(HERE/'setup.php').read_bytes()
    out['htdocs/ave-reader-capability.php']=(HERE/'capability.php').read_bytes()
    return out
def config(raw):
    v=json.loads(raw)
    if set(v)!={'db_host','db_name','db_user','db_password','seed'}:raise ValueError('Config fields')
    for k in v:
        if not isinstance(v[k],str):raise ValueError('Config field type')
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9.-]{0,252}',v['db_host']):raise ValueError('DB host')
    if not re.fullmatch(r'[A-Za-z0-9_]{1,64}',v['db_name']):raise ValueError('DB name')
    if not re.fullmatch(r'[A-Za-z0-9_.-]{1,100}',v['db_user']):raise ValueError('DB user')
    if not 1<=len(v['db_password'])<=512:raise ValueError('DB password')
    if not re.fullmatch(r'[a-f0-9]{64}',v['seed']):raise ValueError('Seed format')
    seed=bytes.fromhex(v['seed'])
    def derive(label):return hmac.new(seed,('ave-reader-v4:'+label).encode(),hashlib.sha256).hexdigest()
    roles=['author','editor','blind','counter','publisher','learner','assessor','automation_read','automation_issue']
    cfg={'enabled':True,'origin':'https://'+DOMAIN,'owner':'reader-owner','timezone':'Asia/Shanghai','dsn':'mysql:host='+v['db_host']+';dbname='+v['db_name']+';charset=utf8mb4','db_user':v['db_user'],'db_password':v['db_password'],'review_key_hex':derive('review-signing'),'setup_sha256':sha(derive('setup').encode()),'tokens':[{'id':'reader-'+r,'role':r,'sha256':sha(derive('role:'+r).encode())} for r in roles]}
    return b'<?php\nreturn json_decode(base64_decode("'+base64.b64encode(json.dumps(cfg,ensure_ascii=True,separators=(',',':')).encode())+b'"),true,512,JSON_THROW_ON_ERROR);\n'
class DiagnosticFTPS(ftplib.FTP_TLS):
    """Log only the FTP verb/status, never credentials or server reply text."""
    stage='connect'
    def sendcmd(self,cmd):
        try:return super().sendcmd(cmd)
        except ftplib.all_errors as e:
            code=re.match(r'^[1-5][0-9]{2}',str(e))
            print('FTP_FAILURE',self.stage,'verb='+cmd.split(' ',1)[0],
                  'code='+(code.group() if code else 'none'),flush=True)
            raise
    def mark(self,stage):
        self.stage=stage
        print('FTP_STAGE',stage,flush=True)
def names(f):
    # MLSD returns a reliable empty listing on compatible servers. Fall back
    # only when MLSD itself is unsupported, not on permission denial.
    try:return {PurePosixPath(n.rstrip('/')).name for n,_ in f.mlsd()}
    except ftplib.error_perm as e:
        if str(e)[:3] not in {'500','501','502','504'}:raise
    return {PurePosixPath(n.rstrip('/')).name for n in f.nlst()}
def get(f,n):
    b=io.BytesIO();f.retrbinary('RETR '+n,b.write);return b.getvalue()
def enter(f,base,parts,create):
    f.cwd(base)
    for p in parts:
        if p not in {PRIVATE,'src','htdocs'}:raise ValueError('Unsafe directory')
        before=f.pwd().rstrip('/')
        if p not in names(f):
            if not create:raise ValueError('Missing directory')
            f.mkd(p)
        f.cwd(p)
        if f.pwd().rstrip('/')!=before+'/'+p:raise ValueError('Directory mismatch')
def put(f,name,b):
    if name in names(f):
        if get(f,name)!=b:raise ValueError('Existing file differs: '+name)
        return
    temp=name+'.ave-v4-upload.'+('php' if name.endswith('.php') else name.rsplit('.',1)[-1])
    if temp in names(f):raise ValueError('Existing temporary file')
    made=False
    try:
        made=True
        f.storbinary('STOR '+temp,io.BytesIO(b))
        if get(f,temp)!=b:raise ValueError('Upload integrity')
        if name in names(f):raise ValueError('Concurrent file creation')
        f.rename(temp,name)
        made=False
        if get(f,name)!=b:raise ValueError('Final integrity')
    finally:
        if made and temp in names(f):f.delete(temp)
def lint(files):
    with tempfile.TemporaryDirectory() as d:
        for p,b in files.items():
            if p.endswith(('.php','.js')):
                q=Path(d)/Path(p).name;q.write_bytes(b)
                cmd=['php','-l',str(q)] if p.endswith('.php') else ['node','--check',str(q)]
                if subprocess.run(cmd,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode:raise ValueError('Syntax error: '+p)
def main():
    files=payload();lint(files)
    phase=os.environ.get('PHASE','verify')
    if phase=='verify':
        print('PAYLOAD_AND_SYNTAX_PASS',len(files));return
    if phase not in {'program','configure'}:raise ValueError('Phase')
    cfg=None
    if phase=='configure':
        if os.environ.get('PRIVATE_VERIFIED')!='true':raise ValueError('Private path browser verification required')
        cfg=config(os.environ['AVE_READER_CONFIG_JSON'])
    f=DiagnosticFTPS(context=ssl.create_default_context(),timeout=25)
    f.mark('connect')
    f.connect('ftpupload.net',21)
    try:
        f.mark('login')
        f.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD']);f.prot_p();f.set_pasv(True)
        f.mark('public-root')
        f.cwd(REMOTE);root=f.pwd().rstrip('/')
        if not root.endswith('/'+REMOTE):raise ValueError('Wrong public root')
        if phase=='program':
            # Harmless capability endpoint contains no config or user data.
            # Upload/read back before attempting any non-public directory.
            f.mark('public-capability-upload')
            put(f,'ave-reader-capability.php',files['htdocs/ave-reader-capability.php'])
            print('PUBLIC_CAPABILITY_READBACK_PASS',flush=True)
        f.mark('parent-root')
        f.cwd('..');parent=f.pwd().rstrip('/')
        if parent!=root.rsplit('/',1)[0] or not parent.endswith('/'+DOMAIN):raise ValueError('Wrong parent')
        def locate(path,create):
            rel=PurePosixPath(path)
            if rel.parts[0]=='htdocs':f.cwd(root)
            else:enter(f,parent,rel.parts[:-1],create)
            return rel.name
        # Preflight all existing files before writing. No replacement, no deletion of user files.
        for path,b in files.items():
            f.mark('preflight:'+path)
            try:name=locate(path,False)
            except ValueError as e:
                if str(e)=='Missing directory' and phase=='program':continue
                raise
            if name in names(f):
                if get(f,name)!=b:raise ValueError('Existing program differs: '+path)
            elif phase=='configure':raise ValueError('Missing program file: '+path)
        if phase=='program':
            for path,b in sorted(files.items(),key=lambda x:(x[0].startswith('htdocs/'),x[0] in {'htdocs/index.php','htdocs/setup.php'},x[0])):
                f.mark('upload:'+path)
                name=locate(path,True);put(f,name,b)
                print('PROGRAM_READBACK_PASS',path,flush=True)
        else:
            # A separate owner-attested phase; no config written into htdocs.
            f.mark('private-config')
            enter(f,parent,[PRIVATE],False);put(f,'config.php',cfg)
            print('PRIVATE_CONFIG_READBACK_PASS',flush=True)
    finally:
        try:f.quit()
        except Exception:f.close()
if __name__=='__main__':
    try:main()
    except Exception as exc:
        # Do not expose credential-containing remote response or exceptions.
        code=re.match(r'^[1-5][0-9]{2}',str(exc)) if isinstance(exc,ftplib.error_perm) else None
        print('AVE_READER_RELEASE_STOPPED',type(exc).__name__,
              'ftp_code='+code.group() if code else
              (str(exc) if isinstance(exc,ValueError) and not isinstance(exc,json.JSONDecodeError) else ''),flush=True)
        raise SystemExit(1)
