#!/usr/bin/env python3
"""Create-only feedback configuration recovery. No SQL writes, no reader file changes."""
import base64,ftplib,io,json,os,re,secrets,ssl,subprocess,sys,tempfile
from pathlib import Path
from prepare_guards import ROOT,DENY,INDEX,get,names
HOST='sql205.web.pfsdns.org'
USER='pfsa_43505241'
DB='pfsa_43505241_avenqir_feedback'
FILE='feedback-config.php'
PREFIX=b"<?php\nif(!function_exists('fb_conf')){http_response_code(404);exit;}\nreturn json_decode(base64_decode('"
SUFFIX=b"'),true,512,JSON_THROW_ON_ERROR);\n"
def check(raw):
    v=json.loads(raw)
    if not isinstance(v,dict) or v.get('db_host')!=HOST or v.get('db_user')!=USER or v.get('db_name')!='pfsa_43505241_reader':
        raise ValueError('READER_DB_ACCOUNT_MISMATCH')
    p=v.get('db_password')
    if not isinstance(p,str) or not 1<=len(p)<=512 or '\x00' in p or 'REPLACE_' in p:
        raise ValueError('DB_PASSWORD_UNAVAILABLE')
    return p
def build(p):
    d={'db_host':HOST,'db_name':DB,'db_user':USER,'db_password':p,'ip_hmac_secret':secrets.token_hex(32)}
    return PREFIX+base64.b64encode(json.dumps(d,ensure_ascii=True,separators=(',',':')).encode())+SUFFIX
def lint(b):
    # Never print PHP subprocess output: even a parse error could include data.
    with tempfile.TemporaryDirectory() as td:
        p=Path(td)/FILE;p.write_bytes(b)
        r=subprocess.run(['php','-l',str(p)],capture_output=True)
        if r.returncode:raise ValueError('PHP_CONFIG_LINT_FAIL')
        r=subprocess.run(['php',str(p)],capture_output=True)
        if r.returncode or r.stdout or r.stderr:raise ValueError('DIRECT_CONFIG_GUARD_FAIL')
        code="function fb_conf(){}; $d=require $argv[1]; if(!is_array($d)||($d['db_name']??'')!=='"+DB+"'||strlen($d['ip_hmac_secret']??'')!==64)exit(1);"
        r=subprocess.run(['php','-r',code,str(p)],capture_output=True)
        if r.returncode or r.stdout or r.stderr:raise ValueError('CONFIG_INCLUDE_FAIL')
def main():
    lint(build('fixture-password-not-production'))
    print('FEEDBACK_CONFIG_FIXTURE_PASS',flush=True)
    pw=check(os.environ.get('AVE_READER_CONFIG_JSON',''))
    with ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=25) as f:
        f.connect('ftpupload.net',21);f.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD']);f.prot_p();f.set_pasv(True);f.cwd(ROOT)
        root=f.pwd().rstrip('/')
        if not root.endswith('/'+ROOT):raise ValueError('ROOT_MISMATCH')
        items=names(f)
        if not {'_private','_store','feedback-core.php','admin.php'}.issubset(items):raise ValueError('RECOVERY_PREREQUISITES')
        f.cwd('_private')
        if f.pwd().rstrip('/')!=root+'/_private':raise ValueError('PRIVATE_PATH_MISMATCH')
        if get(f,'.htaccess')!=DENY or get(f,'index.php')!=INDEX:raise ValueError('PRIVATE_GUARDS_MISMATCH')
        print('PRIVATE_GUARDS_VERIFIED',flush=True)
        if FILE in names(f):
            print('EXISTING_FEEDBACK_CONFIG_PRESERVED',flush=True)
            return
        b=build(pw);lint(b)
        if FILE in names(f):raise ValueError('CONFIG_APPEARED_CONCURRENTLY')
        f.storbinary('STOR '+FILE,io.BytesIO(b))
        if get(f,FILE)!=b:raise ValueError('CONFIG_READBACK_MISMATCH')
        print('FEEDBACK_CONFIG_CREATED_READBACK_PASS',flush=True)
        print('TARGET_ORIGINAL_FEEDBACK_DATABASE_ONLY',flush=True)
        print('DB_CONNECTION_NOT_YET_TESTED',flush=True)
if __name__=='__main__':
    try:main()
    except Exception as e:
        # No exception text, credentials, DB content or configuration bytes in public logs.
        print('FEEDBACK_RECOVERY_STOPPED',type(e).__name__,flush=True);sys.exit(1)
