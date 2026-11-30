#!/usr/bin/env python3
"""V4.8 isolated read-only-compatible auth fallback, create-only FTPS rollout."""
import ftplib,os,re,ssl,sys,importlib.util
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'v4'))
sys.path.insert(0,str(HERE.parent/'activation'))
from deploy import DiagnosticFTPS,put,get,names,REMOTE,lint
from activate_public import build
# Explicit module path: activation itself imports a DIFFERENT deploy_public module.
v47spec=importlib.util.spec_from_file_location('v47_reader_builder',HERE.parent/'v47'/'deploy_public.py')
v47mod=importlib.util.module_from_spec(v47spec)
v47spec.loader.exec_module(v47mod)
v47_program=v47mod.program
def one(src,old,new):
    if src.count(old)!=1:raise ValueError('Frozen source anchor mismatch')
    return src.replace(old,new,1)
def program():
    original=build()
    v47=v47_program()
    api=original['reader-api-v44.php']
    # Forward a same-origin custom header only when the conventional Authorization
    # header is not available to PHP; conflicting headers fail closed.
    auth=b"""    $std=$_SERVER['HTTP_AUTHORIZATION']??($_SERVER['REDIRECT_HTTP_AUTHORIZATION']??'');
    $alt=$_SERVER['HTTP_X_AVE_READER_AUTHORIZATION']??'';
    $authHeader=($std!==''&&$alt!==''&&!hash_equals($std,$alt))?'':($std!==''?$std:$alt);
    $_SERVER['HTTP_AUTHORIZATION']=$authHeader;
"""
    api=one(api,b"    try{AveReader\\Http::authenticate($cfg['tokens'],$_SERVER['HTTP_AUTHORIZATION']??'');}",
            auth+b"    try{AveReader\\Http::authenticate($cfg['tokens'],$authHeader);}")
    php=one(v47['reader-v47.php'],b'src="reader-v47.js"',b'src="reader-v48.js"')
    php=one(php,b'/reader-diagnostic-v47.php',b'/reader-auth-check-v48.php')
    js=v47['reader-v47.js']
    js=one(js,b"fetch('reader-api-v44.php'",b"fetch('reader-api-v48.php'")
    js=one(js,b"'Authorization':'Bearer '+token}",b"'Authorization':'Bearer '+token,'X-Ave-Reader-Authorization':'Bearer '+token}")
    js=one(js,b"const value=$('token').value.trim();reset();token=value;",("const value=$('token').value.trim();if(!/^[a-f0-9]{64}$/.test(value)){$('identity').textContent='请粘贴完整64位角色令牌（learner 用于日常学习）。';$('token').value='';return;}reset();token=value;").encode('utf-8'))
    js=one(js,b"$('identity').textContent=e.message;",("$('identity').textContent=e.message==='AUTH_REQUIRED'?'身份校验失败：请检查完整64位令牌，或使用 V4.8 诊断。':e.message;").encode('utf-8'))
    return {
        'reader-api-v48.php':api,
        'reader-v48.php':php,
        'reader-v48.js':js,
        'reader-auth-probe-v48.php':(HERE/'reader-auth-probe-v48.php').read_bytes(),
        'reader-auth-check-v48.php':(HERE/'reader-auth-check-v48.php').read_bytes(),
    }
def main():
    files=program()
    api=files['reader-api-v48.php'];js=files['reader-v48.js']
    if b'HTTP_X_AVE_READER_AUTHORIZATION' not in api or b'$authHeader' not in api or b'Http::handle' not in api:raise ValueError('Authentication forwarding guard missing')
    if b"credentials:'same-origin'" not in js or b"X-Ave-Reader-Authorization" not in js:raise ValueError('Browser auth header missing')
    if b"reader-api-v48.php" not in js or b"const mime=" not in js:raise ValueError('Expected request format guard missing')
    lint(files)
    print('V48_BUILD_LINT_PASS',len(files),flush=True)
    phase=os.environ.get('PHASE','verify')
    if phase=='verify':return
    if phase!='program':raise ValueError('Unexpected release phase')
    ftp=DiagnosticFTPS(context=ssl.create_default_context(),timeout=25)
    ftp.mark('connect');ftp.connect('ftpupload.net',21)
    try:
        ftp.mark('login');ftp.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD']);ftp.prot_p();ftp.set_pasv(True)
        ftp.mark('root');ftp.cwd(REMOTE);root=ftp.pwd().rstrip('/')
        if not root.endswith('/'+REMOTE):raise ValueError('Wrong isolated host path')
        needed={'reader-v47.php','reader-api-v44.php','reader-core','reader-v47.js'}
        if not needed.issubset(names(ftp)):raise ValueError('V47 preflight missing')
        ftp.mark('preflight')
        for filename,data in files.items():
            if filename in names(ftp) and get(ftp,filename)!=data:raise ValueError('Existing V48 file differs: '+filename)
        for filename,data in files.items():
            ftp.mark('upload:'+filename);put(ftp,filename,data)
            print('V48_READBACK_PASS',filename,flush=True)
    finally:
        try:ftp.quit()
        except Exception:ftp.close()
if __name__=='__main__':
    try:main()
    except Exception as e:
        code=re.match(r'^[1-5][0-9]{2}',str(e)) if isinstance(e,ftplib.error_perm) else None
        print('V48_STOPPED',type(e).__name__,'ftp_code='+code.group() if code else '',flush=True)
        raise SystemExit(1)
