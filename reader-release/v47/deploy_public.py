#!/usr/bin/env python3
"""Deploy isolated V4.7 browser fix and read-only diagnostic, without touching previous files."""
import ftplib,os,re,ssl,subprocess,sys
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'v4'))
sys.path.insert(0,str(HERE.parent/'activation'))
from deploy import DiagnosticFTPS,put,get,names,REMOTE,lint
from activate_public import build
def one(source,old,new):
    if source.count(old)!=1:raise ValueError('Unexpected frozen source')
    return source.replace(old,new,1)
def program():
    original=build()
    php=one(original['reader-v44.php'],b'src="reader-v44.js"',b'src="reader-v47.js"')
    php=one(php,b'</main>','<p><a href="/reader-diagnostic-v47.php">API / 主机验证诊断</a></p></main>'.encode('utf-8'))
    js=one(original['reader-v44.js'],b"credentials:'omit'",b"credentials:'same-origin'")
    js=one(js,b"const j=await r.json();",("""const mime=(r.headers.get('content-type')||'').toLowerCase();if(!mime.includes('application/json'))throw Error('主机返回了非JSON响应（HTTP '+r.status+'），请打开 API / 主机验证诊断。');let j;try{j=await r.json()}catch{throw Error('主机返回的 JSON 格式不正确（HTTP '+r.status+'），请打开 API 诊断。')}""").encode('utf-8'))
    # Existing V4.4 css is preserved and re-used. The API remains unchanged.
    return {'reader-v47.php':php,
            'reader-v47.js':js,
            'reader-probe-v47.php':(HERE/'reader-probe-v47.php').read_bytes(),
            'reader-diagnostic-v47.php':(HERE/'reader-diagnostic-v47.php').read_bytes()}
def main():
    files=program()
    js=files['reader-v47.js']
    if b"credentials:'same-origin'" not in js or b"credentials:'omit'" in js:
        raise ValueError('Cookie regression: same-origin credentials required')
    if b'mime.includes' not in js or b'let j;try{j=await r.json()}' not in js:
        raise ValueError('HTML/JSON response guard missing')
    if b'"/reader-api-v44.php"' not in files['reader-diagnostic-v47.php'] and b"'/reader-api-v44.php'" not in files['reader-diagnostic-v47.php']:
        raise ValueError('Expected live API diagnostic missing')
    lint(files)
    print('V47_BUILD_LINT_PASS',len(files),flush=True)
    if os.environ.get('PHASE','verify')=='verify':return
    if os.environ.get('PHASE')!='program':raise ValueError('Unsupported phase')
    f=DiagnosticFTPS(context=ssl.create_default_context(),timeout=25)
    f.mark('connect');f.connect('ftpupload.net',21)
    try:
        f.mark('login');f.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD']);f.prot_p();f.set_pasv(True)
        f.mark('root');f.cwd(REMOTE);root=f.pwd().rstrip('/')
        if not root.endswith('/'+REMOTE):raise ValueError('Wrong site root')
        if not {'reader-v44.php','reader-v44.js','reader-api-v44.php','reader-core'}.issubset(names(f)):raise ValueError('V44 prerequisite missing')
        f.mark('preflight')
        for name,data in files.items():
            if name in names(f) and get(f,name)!=data:raise ValueError('Existing V47 file differs')
        for name,data in files.items():
            f.mark('deploy:'+name)
            put(f,name,data)
            print('V47_READBACK_PASS',name,flush=True)
    finally:
        try:f.quit()
        except Exception:f.close()
if __name__=='__main__':
    try:main()
    except Exception as e:
        code=re.match(r'^[1-5][0-9]{2}',str(e)) if isinstance(e,ftplib.error_perm) else None
        print('V47_STOPPED',type(e).__name__,'ftp_code='+code.group() if code else '',flush=True)
        raise SystemExit(1)
