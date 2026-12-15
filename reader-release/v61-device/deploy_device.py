"""Byte-pinned optional reader-device deploy; never queries production database."""
import hashlib,io,json,os,ssl,subprocess,sys
from pathlib import Path
HERE=Path(__file__).resolve().parent
for p in (HERE.parent/'v4',HERE.parent/'reader-release'/'v4'):
    if (p/'deploy.py').is_file():sys.path.insert(0,str(p));break
from deploy import DiagnosticFTPS,put,get,names,REMOTE,lint
from deploy_public import DENY
PAGE='reader-learn-v61.php'
JS='reader-adapter-v61-device.js'
API='reader-device-v61.php'
CORE='ReaderDeviceV61.php'
OLD_PAGE='6ba6fffcba853219415145cac58fb065a745f3a84e25fc28b88223b5ea1b278f'
OLD_JS='85d6e1d8cfdf275b4c8dd0416f01de10a47efec889a6052ad5224eb5d20fea58'
OLD_API='f270131d0b1afebaaebd93d27eeb3aee14b09a46c626d82b703502c2760cc724'
OLD_CORE='ee16df1f1452533559b14776622c3b09d1f3c3fd11277214de0f2a305b005196'
DISABLED=b"""<?php
if(($_SERVER['REQUEST_METHOD']??'')==='POST'){http_response_code(503);$e='DEVICE_UNAVAILABLE';}
else{http_response_code(403);$e='ORIGIN_OR_METHOD_DENIED';}
header('Content-Type: application/json; charset=utf-8');header('Cache-Control: no-store, private');
echo json_encode(['ok'=>false,'error'=>$e]);
"""
def sha(b):return hashlib.sha256(b).hexdigest()
def payload():
    md=json.loads((HERE/'device-release.json').read_text());digest=md.pop('release_id')
    if digest!=sha(json.dumps(md,sort_keys=True,separators=(',',':')).encode()):raise ValueError('Manifest digest mismatch')
    if set(md)!= {'baseline','sql','files'} or md['baseline']!='b3dc7846eaf5e08f8681bb500da9e176e2e1add5':raise ValueError('Pinned baseline mismatch')
    if sha((HERE/'isolated-schema.sql').read_bytes())!=md['sql']:raise ValueError('DDL digest mismatch')
    if set(md['files'])!={PAGE,JS,API,'reader-core/'+CORE}:raise ValueError('File allowlist')
    previous=(HERE/'previous-entry.php').read_bytes()
    if sha(previous)!=OLD_PAGE:raise ValueError('Rollback version mismatch')
    files={n:(HERE/'candidate'/n).read_bytes() for n in md['files']}
    for n,b in files.items():
        if sha(b)!=md['files'][n]:raise ValueError('File differs: '+n)
    return previous,files,digest,md['sql']
def smoke(mode,js,stage):
    subprocess.run(['node',str(HERE/'device-smoke.cjs'),mode,js,'staged' if stage else 'current'],check=True,timeout=55)
def replace(f,n,old,new):
    if get(f,n)!=old:raise ValueError('Concurrent file change: '+n)
    if old!=new:f.storbinary('STOR '+n,io.BytesIO(new))
    if get(f,n)!=new:raise RuntimeError('Readback differs: '+n)
def revert(f,n,previous,incoming,desired):
    actual=get(f,n)
    if actual not in (previous,incoming) and not incoming.startswith(actual):
        raise RuntimeError('Unexpected content blocks automatic rollback: '+n)
    replace(f,n,actual,desired)
def install(f,root,old,files,smoke_fn=smoke,restore=False):
    f.cwd(root)
    if f.pwd().rstrip('/')!=root or not root.endswith('/'+REMOTE):raise ValueError('Reader target mismatch')
    if sha(get(f,'reader-adapter-v61-closeout.js'))!=OLD_JS or sha(get(f,'reader-study-v61-closeout.php'))!=OLD_API:raise ValueError('Baseline runtime differs')
    original=get(f,PAGE)
    if original not in (old,files[PAGE]):raise ValueError('Unexpected current reader entry')
    current='closeout' if original==old else 'device'
    endpoint=get(f,API) if API in names(f) else None
    if endpoint not in (None,DISABLED,files[API]):raise ValueError('Collision at device endpoint')
    if JS in names(f) and get(f,JS)!=files[JS]:raise ValueError('Collision at device JS')
    f.cwd(root+'/reader-core')
    if f.pwd().rstrip('/')!=root+'/reader-core' or get(f,'.htaccess')!=DENY or sha(get(f,'StudySyncV61Closeout.php'))!=OLD_CORE:raise ValueError('Core baseline or ACL differs')
    core=files['reader-core/'+CORE]
    if CORE in names(f) and get(f,CORE)!=core:raise ValueError('Collision at device core')
    smoke_fn(current,OLD_JS if current=='closeout' else sha(files[JS]),False)
    if restore:
        f.cwd(root)
        if endpoint==files[API]:replace(f,API,endpoint,DISABLED)
        replace(f,PAGE,original,old)
        smoke_fn('closeout',OLD_JS,False)
        print('V61_DEVICE_ROLLBACK_VERIFIED',sha(old),flush=True)
        return
    put(f,CORE,core)
    if get(f,CORE)!=core:raise RuntimeError('Core readback differs')
    f.cwd(root)
    put(f,JS,files[JS])
    if endpoint is None:
        put(f,API,DISABLED);endpoint=DISABLED
    smoke_fn(current,sha(files[JS]),True)
    try:
        replace(f,API,endpoint,files[API])
        replace(f,PAGE,original,files[PAGE])
        smoke_fn('device',sha(files[JS]),False)
        for n in (API,JS,PAGE):
            if get(f,n)!=files[n]:raise RuntimeError('Final readback differs: '+n)
    except Exception:
        if current=='closeout':
            try:revert(f,API,endpoint,files[API],DISABLED)
            finally:revert(f,PAGE,original,files[PAGE],original)
            print('V61_DEVICE_ROLLBACK_VERIFIED',sha(original),flush=True)
        raise
    for n in (CORE,API,JS,PAGE):print('V61_DEVICE_READBACK',n,sha(core if n==CORE else files[n]),flush=True)
    print('V61_DEVICE_DEPLOY_PASS',flush=True)
def preflight(phase,digest,sql,env):
    if phase not in ('upload','rollback') or env.get('GITHUB_ACTIONS')!='true' or env.get('GITHUB_REPOSITORY')!='initial2024/avenqir-site' or env.get('GITHUB_ACTOR')!='initial2024' or env.get('GITHUB_REF')!='refs/heads/main':
        raise ValueError('Protected reader environment required')
    if phase=='upload' and env.get('AVE_READER_DEVICE_SCHEMA_RECEIPT')!=digest+':'+sql:
        raise ValueError('SCHEMA_APPROVAL_MISSING; no production access')
def main():
    old,files,digest,sql=payload()
    lint(files|{'disabled.php':DISABLED})
    subprocess.run(['node','--check',str(HERE/'device-smoke.cjs')],check=True)
    subprocess.run([sys.executable,str(HERE/'test_release.py')],check=True)
    print('V61_DEVICE_RELEASE_VERIFY_PASS',digest,flush=True)
    phase=os.environ.get('PHASE','verify')
    if phase=='verify':return
    preflight(phase,digest,sql,os.environ)
    f=DiagnosticFTPS(context=ssl.create_default_context(),timeout=25)
    try:
        f.connect('ftpupload.net',21);f.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD']);f.prot_p();f.set_pasv(True)
        f.cwd('/'+REMOTE);install(f,f.pwd().rstrip('/'),old,files,restore=phase=='rollback')
    finally:
        try:f.quit()
        except Exception:f.close()
if __name__=='__main__':main()
