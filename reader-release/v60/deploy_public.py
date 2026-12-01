#!/usr/bin/env python3
"""Create-only V6.0. Reuse original AVE session; never overwrite original passkey/admin files."""
import os,sys,ssl,subprocess
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'v4'))
from deploy import DiagnosticFTPS,put,get,names,REMOTE,lint
from deploy_public import DENY
public_reader=('reader-sso-v60.php','reader-adapter-v60.js','reader-learn-v60.php')
public_issuer=('reader-authorize-v60.php',)
core='reader-sso-core-v60.php'
files={n:(HERE/n).read_bytes() for n in (*public_reader,*public_issuer,core)}
lint(files)
subprocess.run(['php',str(HERE/'test_sso.php')],check=True)
subprocess.run(['node',str(HERE/'test.cjs')],check=True)
subprocess.run(['python3',str(HERE/'test_consent.py')],check=True)
subprocess.run(['php',str(HERE.parent.parent/'tests'/'test_passkey_crypto.php')],check=True)
print('V60_VERIFY_PASS',flush=True)
if os.environ.get('PHASE','verify')=='verify':sys.exit(0)
if os.environ.get('PHASE')!='upload':raise ValueError('Phase')
def enter(f,path):
    f.cwd('/'+path);root=f.pwd().rstrip('/')
    if not root.endswith('/'+path):raise ValueError('Wrong root')
    return root
def upload(f,n,label):
    put(f,n,files[n])
    if get(f,n)!=files[n]:raise ValueError('Readback mismatch')
    print('V60_READBACK_PASS',label,n,flush=True)
f=DiagnosticFTPS(context=ssl.create_default_context(),timeout=25)
try:
    f.connect('ftpupload.net',21);f.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD']);f.prot_p();f.set_pasv(True)
    issuer=enter(f,'avenqir.bg5.net/htdocs')
    for n in ('server-core.php','admin-security.php'):
        if get(f,n)!=(HERE.parent.parent/'site'/n).read_bytes():raise ValueError('Issuer code mismatch: '+n)
    f.cwd(issuer+'/_store')
    if f.pwd().rstrip('/')!=issuer+'/_store' or get(f,'.htaccess')!=DENY or 'reader-sso-key-v57.php' not in names(f):raise ValueError('Issuer protection mismatch')
    upload(f,core,'issuer-core');f.cwd(issuer);upload(f,public_issuer[0],'issuer')
    root=enter(f,REMOTE)
    if not {'reader-sso-v59.php','reader-learn-v59.php','reader-core'}.issubset(names(f)):raise ValueError('Reader prerequisite')
    f.cwd(root+'/reader-core')
    if f.pwd().rstrip('/')!=root+'/reader-core' or get(f,'.htaccess')!=DENY or not {'reader-sso-key-v57.php','Http.php','config.php'}.issubset(names(f)):raise ValueError('Reader protection mismatch')
    upload(f,core,'reader-core');f.cwd(root)
    for n in public_reader:upload(f,n,'reader')
    print('V60_DUAL_DOMAIN_DEPLOY_PASS',flush=True)
finally:
    try:f.quit()
    except Exception:f.close()
