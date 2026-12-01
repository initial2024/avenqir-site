#!/usr/bin/env python3
"""Versioned signed candidate migration. No API challenge bypass, no DB writes from CI."""
import os,sys,ssl,subprocess,base64,json,hmac,hashlib
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'v4'))
from deploy import DiagnosticFTPS,put,get,names,REMOTE,lint
from deploy_public import DENY
PUBLIC=('reader-review-sync-v56.php','reader-history-archive-v56.php','reader-adapter-v56.js','reader-learn-v56.php')
CORE=('DeploymentReviewV56.php','LegacyStatArchiveV56.php')
files={n:(HERE/n).read_bytes() for n in PUBLIC};cores={n:(HERE/n).read_bytes() for n in CORE}
lint({**files,**cores})
p=HERE.parent/'review-work'/'eng1-20261130-literacy-02.json'
a=HERE.parent/'review-work'/'eng1-20261130-literacy-02-audit.json'
def blob_sha(b):return hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
if blob_sha(p.read_bytes())!='06bfa9c4c45939fc51ab28e298b383664822eed6' or blob_sha(a.read_bytes())!='a05dec52b5ddf7971d0c48f09fd3d9b116319a1f':raise ValueError('Immutable reviewed source mismatch')
packet=json.loads(p.read_text());audit=json.loads(a.read_text())
if audit['reviewStatus']!='PREFLIGHT_PASS_PRODUCTION_PENDING' or audit['packet']!=packet['id'] or audit['blindMatches']!=5 or audit['refuted']!=15 or audit['editorChecks']!=7:raise ValueError('Preflight failed')
for rec in audit['records']:
    raw=rec['rawResponse'].strip()
    if raw.startswith(chr(96)*3):raw=raw.split('\n',1)[1].rsplit(chr(96)*3,1)[0].strip()
    if json.loads(raw)!=rec['result']:raise ValueError('Actual model result mismatch')
subprocess.run(['php',str(HERE/'test_review.php')],check=True)
subprocess.run(['node',str(HERE/'test.cjs')],check=True)
print('V56_VERIFY_PASS',flush=True)
if os.environ.get('PHASE','verify')=='verify':sys.exit(0)
if os.environ.get('PHASE')!='upload':raise ValueError('Unsupported phase')
cfg=json.loads(os.environ['AVE_READER_CONFIG_JSON'])
if cfg.get('db_name')!='pfsa_43505241_reader':raise ValueError('DB mismatch')
seed=bytes.fromhex(cfg['seed'])
if len(seed)!=32:raise ValueError('Invalid seed')
key=hmac.new(seed,b'ave-reader-v4:review-signing',hashlib.sha256).digest()
raw=json.dumps({'batch':'20261201-literacy-revision-02','purpose':'reviewed_candidate_publish_only','owner':'reader-owner','packet':packet,'records':audit['records']},ensure_ascii=False,separators=(',',':')).encode()
sig=hmac.new(key,b'ave-reviewed-packet-deployment-v56\0'+raw,hashlib.sha256).hexdigest()
envelope=b"<?php\nif(!defined('AVE_READER_INTERNAL')||AVE_READER_INTERNAL!==true){http_response_code(404);exit;}\nreturn ['payload'=>'"+base64.b64encode(raw)+b"','signature'=>'"+sig.encode()+b"'];\n"
lint({'review-deployment-v56.php':envelope})
ftp=DiagnosticFTPS(context=ssl.create_default_context(),timeout=25)
try:
    ftp.mark('connect');ftp.connect('ftpupload.net',21);ftp.mark('login');ftp.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD']);ftp.prot_p();ftp.set_pasv(True)
    ftp.cwd(REMOTE);root=ftp.pwd().rstrip('/')
    if not root.endswith('/'+REMOTE):raise ValueError('Wrong root')
    if not {'reader-api-v48.php','reader-core','reader-legacy-v54.js','reader-layout-v54.css'}.issubset(names(ftp)):raise ValueError('Prerequisite missing')
    ftp.cwd(root+'/reader-core')
    if ftp.pwd().rstrip('/')!=root+'/reader-core' or get(ftp,'.htaccess')!=DENY or not {'Http.php','Service.php','config.php'}.issubset(names(ftp)):raise ValueError('Protected core mismatch')
    for n,b in [*cores.items(),('review-deployment-v56.php',envelope)]:
        put(ftp,n,b)
        if get(ftp,n)!=b:raise ValueError('Protected readback mismatch')
        print('V56_PROTECTED_READBACK_PASS',n,flush=True)
    ftp.cwd(root)
    for n,b in files.items():
        put(ftp,n,b)
        if get(ftp,n)!=b:raise ValueError('Public readback mismatch')
        print('V56_PUBLIC_READBACK_PASS',n,flush=True)
finally:
    try:ftp.quit()
    except Exception:ftp.close()
