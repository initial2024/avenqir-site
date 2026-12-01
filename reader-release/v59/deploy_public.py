#!/usr/bin/env python3
"""Scoped canonical Passkey entry overlay; no full public-site deploy or credential access."""
import os,sys,ssl,subprocess
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'v4'))
from deploy import DiagnosticFTPS,put,get,names,REMOTE,lint
public_reader=('reader-sso-v59.php','reader-adapter-v59.js','reader-learn-v59.php')
public_issuer=('reader-passkey-v59.php','reader-passkey-v59.js')
files={n:(HERE/n).read_bytes() for n in (*public_reader,*public_issuer)}
original=(HERE.parent.parent/'site'/'passkey.php').read_bytes()
overlay=(HERE/'passkey.php').read_bytes()
addition=b"\n// Explicit reader mode; the original administrator flow below remains unchanged.\nif(($_GET['reader_sso']??null)==='v59'){\n    define('AVE_READER_CANONICAL_ENTRY_V59',true);\n    require __DIR__.'/reader-passkey-v59.php';\n    exit;\n}"
if overlay!=original.replace(b'declare(strict_types=1);',b'declare(strict_types=1);'+addition,1):raise ValueError('Original admin flow changed')
lint({**files,'passkey.php':overlay})
subprocess.run(['php',str(HERE.parent/'v57'/'test_sso.php')],check=True)
subprocess.run(['node',str(HERE/'test_channels.cjs')],check=True)
subprocess.run(['node',str(HERE/'test.cjs')],check=True)
subprocess.run(['php',str(HERE.parent.parent/'tests'/'test_passkey_crypto.php')],check=True)
subprocess.run(['python3',str(HERE/'test_route.py')],check=True)
print('V59_VERIFY_PASS',flush=True)
if os.environ.get('PHASE','verify')=='verify':sys.exit(0)
if os.environ.get('PHASE')!='upload':raise ValueError('Phase')
def enter(f,path):
    f.cwd('/'+path);root=f.pwd().rstrip('/')
    if not root.endswith('/'+path):raise ValueError('Wrong root')
    return root
def upload(f,n,b,label):
    if n in names(f) and get(f,n)!=b:raise ValueError('Version conflict: '+n)
    put(f,n,b)
    if get(f,n)!=b:raise ValueError('Readback mismatch')
    print('V59_READBACK_PASS',label,n,flush=True)
f=DiagnosticFTPS(context=ssl.create_default_context(),timeout=25)
try:
    f.connect('ftpupload.net',21);f.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD']);f.prot_p();f.set_pasv(True)
    issuer=enter(f,'avenqir.bg5.net/htdocs')
    for n in ('server-core.php','admin-security.php','passkey-core.php','passkey.js'):
        if get(f,n)!=(HERE.parent.parent/'site'/n).read_bytes():raise ValueError('Issuer code mismatch: '+n)
    old=get(f,'passkey.php')
    if old not in (original,overlay):raise ValueError('Unexpected canonical entry, stop')
    f.cwd(issuer+'/_store')
    if not {'reader-sso-core-v57.php','reader-sso-key-v57.php'}.issubset(names(f)):raise ValueError('SSO prerequisite')
    f.cwd(issuer)
    for n in reversed(public_issuer):upload(f,n,files[n],'issuer')
    # Replace only the exact previously verified canonical file, restore it on readback failure.
    if old!=overlay:
        try:
            put(f,'passkey.php',overlay)
            if get(f,'passkey.php')!=overlay:raise ValueError('Canonical readback mismatch')
        except Exception:
            put(f,'passkey.php',original)
            if get(f,'passkey.php')!=original:raise RuntimeError('Canonical rollback failed')
            raise
    print('V59_CANONICAL_ENTRY_READBACK_PASS',flush=True)
    root=enter(f,REMOTE)
    if not {'reader-sso-v58.php','reader-learn-v58.php','reader-core'}.issubset(names(f)):raise ValueError('Reader prerequisite')
    for n in public_reader:upload(f,n,files[n],'reader')
    print('V59_DUAL_DOMAIN_DEPLOY_PASS',flush=True)
finally:
    try:f.quit()
    except Exception:f.close()
