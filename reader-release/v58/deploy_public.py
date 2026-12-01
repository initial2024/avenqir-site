#!/usr/bin/env python3
"""Create-only targeted SSO deployment. Never reads existing credential records, never changes either site's original auth code."""
import os,sys,ssl,subprocess,json,hmac,hashlib
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'v4'))
from deploy import DiagnosticFTPS,put,get,names,REMOTE,lint
from deploy_public import DENY
public_reader=('reader-sso-v58.php','reader-adapter-v58.js','reader-learn-v58.php')
public_issuer=('reader-passkey-v58.php','reader-passkey-v58.js')
core='reader-sso-core-v57.php'
files={n:(HERE/n).read_bytes() for n in (*public_reader,*public_issuer)}
files[core]=(HERE.parent/'v57'/core).read_bytes()
lint(files)
subprocess.run(['php',str(HERE.parent/'v57'/'test_sso.php')],check=True)
subprocess.run(['node',str(HERE/'test_channels.cjs')],check=True)
subprocess.run(['node',str(HERE/'test.cjs')],check=True)
subprocess.run(['php',str(HERE.parent.parent/'tests'/'test_passkey_crypto.php')],check=True)
print('V58_VERIFY_PASS',flush=True)
if os.environ.get('PHASE','verify')=='verify':sys.exit(0)
if os.environ.get('PHASE')!='upload':raise ValueError('Phase')
cfg=json.loads(os.environ['AVE_READER_CONFIG_JSON'])
if cfg.get('db_name')!='pfsa_43505241_reader':raise ValueError('DB mismatch')
seed=bytes.fromhex(cfg['seed'])
if len(seed)!=32:raise ValueError('Seed')
key=hmac.new(seed,b'ave-reader-sso-v57:dedicated-cross-site-grant',hashlib.sha256).hexdigest()
secret=("<?php\nif(!defined('AVE_READER_SSO_INTERNAL')||AVE_READER_SSO_INTERNAL!==true){http_response_code(404);exit;}\nreturn '"+key+"';\n").encode()
lint({'reader-sso-key-v57.php':secret})
def upload(f,n,b,label):
    put(f,n,b)
    if get(f,n)!=b:raise ValueError('Readback mismatch')
    print('V58_READBACK_PASS',label,n,flush=True)
def enter(f,path):
    f.cwd('/'+path)
    root=f.pwd().rstrip('/')
    if not root.endswith('/'+path):raise ValueError('Wrong root')
    return root
f=DiagnosticFTPS(context=ssl.create_default_context(),timeout=25)
try:
    f.connect('ftpupload.net',21);f.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD']);f.prot_p();f.set_pasv(True)
    root=enter(f,REMOTE)
    if not {'reader-core','reader-learn-v56.php','reader-review-sync-v56.php','reader-bank-sync-v55.php','reader-layout-v54.css','reader-legacy-v54.js'}.issubset(names(f)):raise ValueError('Reader prerequisite')
    f.cwd(root+'/reader-core')
    if f.pwd().rstrip('/')!=root+'/reader-core' or get(f,'.htaccess')!=DENY or not {'Http.php','config.php','DeploymentBankV55.php','DeploymentReviewV56.php','LegacyStatArchiveV56.php'}.issubset(names(f)):raise ValueError('Reader protection')
    upload(f,core,files[core],'reader-core');upload(f,'reader-sso-key-v57.php',secret,'reader-core')
    f.cwd(root)
    for n in public_reader:upload(f,n,files[n],'reader')
    root=enter(f,'avenqir.bg5.net/htdocs')
    if not {'_store','server-core.php','admin-security.php','passkey-core.php','webauthn'}.issubset(names(f)):raise ValueError('Issuer prerequisite')
    # Refuse if actual existing verifier differs from repository source. No secret or credential records read.
    for n in ('server-core.php','admin-security.php','passkey-core.php'):
        if get(f,n)!=(HERE.parent.parent/'site'/n).read_bytes():raise ValueError('Issuer code mismatch: '+n)
    f.cwd(root+'/_store')
    if f.pwd().rstrip('/')!=root+'/_store' or get(f,'.htaccess')!=DENY:raise ValueError('Issuer protection')
    upload(f,core,files[core],'issuer-core');upload(f,'reader-sso-key-v57.php',secret,'issuer-core')
    f.cwd(root)
    for n in reversed(public_issuer):upload(f,n,files[n],'issuer')
    print('V58_DUAL_DOMAIN_DEPLOY_PASS',flush=True)
finally:
    try:f.quit()
    except Exception:f.close()
