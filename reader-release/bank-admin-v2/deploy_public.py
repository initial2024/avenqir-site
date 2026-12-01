#!/usr/bin/env python3
"""Versioned original UI port. Create-only, no writes to existing reader files or DB."""
import os,sys,ssl,subprocess,re
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'v4'))
from deploy import DiagnosticFTPS,put,get,names,REMOTE,lint
NAMES=('reader-bank-admin-v2.css','reader-bank-admin-v2.js','reader-bank-batch-v2.json','reader-bank-admin-v2.php')
files={n:(HERE/n).read_bytes() for n in NAMES}
lint({n:v for n,v in files.items() if n.endswith(('.php','.js'))})
subprocess.run(['node',str(HERE/'test.cjs')],check=True)
html=files[NAMES[-1]].decode();js=files[NAMES[1]].decode()
if 'reader-api-v48.php' not in js or 'AUTHOR_ROLE_REQUIRED' not in js:raise ValueError('Author gate missing')
subprocess.run(['php',str(HERE.parent/'bank'/'validate.php')],check=True)
import json
expected=[json.loads((HERE.parent/'bank'/m['path']).read_text()) for m in json.loads((HERE.parent/'bank'/'manifest.json').read_text())['packets']]
if json.loads(files['reader-bank-batch-v2.json'])['packets']!=expected:raise ValueError('Batch mismatch')
ids=re.findall(r'\bid="([^"]+)"',html)
if len(ids)!=len(set(ids)):raise ValueError('Duplicate IDs')
print('BANK_ADMIN_V2_STATIC_VERIFY_PASS',flush=True)
if os.environ.get('PHASE','verify')=='verify':sys.exit(0)
if os.environ.get('PHASE')!='upload':raise ValueError('Unsupported phase')
ftp=DiagnosticFTPS(context=ssl.create_default_context(),timeout=25)
try:
    ftp.mark('connect');ftp.connect('ftpupload.net',21);ftp.mark('login');ftp.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD']);ftp.prot_p();ftp.set_pasv(True)
    ftp.mark('reader-root');ftp.cwd(REMOTE)
    if not ftp.pwd().rstrip('/').endswith('/'+REMOTE):raise ValueError('Wrong reader directory')
    existing=names(ftp)
    if not {'reader-api-v48.php','reader-core','reader-legacy-v52.js','reader-legacy-v52.css'}.issubset(existing):raise ValueError('Existing reader or original UI assets missing')
    for n,v in files.items():
        if n in existing and get(ftp,n)!=v:raise ValueError('Version conflict: '+n)
    for n,v in files.items():
        ftp.mark('deploy:'+n);put(ftp,n,v)
        if get(ftp,n)!=v:raise ValueError('Readback mismatch: '+n)
        print('BANK_ADMIN_V2_READBACK_PASS',n,flush=True)
finally:
    try:ftp.quit()
    except Exception:ftp.close()
