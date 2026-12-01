#!/usr/bin/env python3
"""Versioned signed candidate migration. No API challenge bypass, no DB writes from CI."""
import os,sys,ssl,subprocess,base64,json,hmac,hashlib
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'v4'))
from deploy import DiagnosticFTPS,put,get,names,REMOTE,lint
from deploy_public import DENY
PUBLIC=('reader-bank-sync-v55.php','reader-adapter-v55.js','reader-learn-v55.php')
files={n:(HERE/n).read_bytes() for n in PUBLIC}
core=(HERE/'DeploymentBankV55.php').read_bytes()
lint({**files,'DeploymentBankV55.php':core})
subprocess.run(['php',str(HERE.parent/'bank'/'validate.php')],check=True)
subprocess.run(['php',str(HERE/'test_batch.php')],check=True)
subprocess.run(['node',str(HERE/'test.cjs')],check=True)
print('V55_LOCAL_VERIFY_PASS',flush=True)
if os.environ.get('PHASE','verify')=='verify':sys.exit(0)
if os.environ.get('PHASE')!='upload':raise ValueError('Unsupported phase')
cfg=json.loads(os.environ['AVE_READER_CONFIG_JSON'])
if cfg.get('db_name')!='pfsa_43505241_reader':raise ValueError('DB mismatch')
seed=bytes.fromhex(cfg['seed'])
if len(seed)!=32:raise ValueError('Invalid seed')
key=hmac.new(seed,b'ave-reader-v4:review-signing',hashlib.sha256).digest()
packets=json.loads((HERE.parent/'bank-admin-v2'/'reader-bank-batch-v2.json').read_text())['packets']
raw=json.dumps({'batch':'20261201-bank-five-v1','purpose':'candidate_import_only','owner':'reader-owner','packets':packets},ensure_ascii=False,separators=(',',':')).encode()
sig=hmac.new(key,b'ave-bank-deployment-import-v55\0'+raw,hashlib.sha256).hexdigest()
envelope=b"<?php\nif(!defined('AVE_READER_INTERNAL')||AVE_READER_INTERNAL!==true){http_response_code(404);exit;}\nreturn ['payload'=>'"+base64.b64encode(raw)+b"','signature'=>'"+sig.encode()+b"'];\n"
lint({'bank-deployment-v55.php':envelope})
ftp=DiagnosticFTPS(context=ssl.create_default_context(),timeout=25)
try:
    ftp.mark('connect');ftp.connect('ftpupload.net',21);ftp.mark('login');ftp.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD']);ftp.prot_p();ftp.set_pasv(True)
    ftp.cwd(REMOTE);root=ftp.pwd().rstrip('/')
    if not root.endswith('/'+REMOTE):raise ValueError('Wrong root')
    if not {'reader-api-v48.php','reader-core','reader-legacy-v54.js','reader-layout-v54.css'}.issubset(names(ftp)):raise ValueError('Prerequisite missing')
    ftp.cwd(root+'/reader-core')
    if ftp.pwd().rstrip('/')!=root+'/reader-core' or get(ftp,'.htaccess')!=DENY or not {'Http.php','Service.php','config.php'}.issubset(names(ftp)):raise ValueError('Protected core mismatch')
    for n,b in [('DeploymentBankV55.php',core),('bank-deployment-v55.php',envelope)]:
        put(ftp,n,b)
        if get(ftp,n)!=b:raise ValueError('Protected readback mismatch')
        print('V55_PROTECTED_READBACK_PASS',n,flush=True)
    ftp.cwd(root)
    for n,b in files.items():
        put(ftp,n,b)
        if get(ftp,n)!=b:raise ValueError('Public readback mismatch')
        print('V55_PUBLIC_READBACK_PASS',n,flush=True)
finally:
    try:ftp.quit()
    except Exception:ftp.close()
