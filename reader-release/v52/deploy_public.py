#!/usr/bin/env python3
"""Versioned original UI port. Create-only, no writes to existing reader files or DB."""
import os,sys,ssl,subprocess,re
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'v4'))
from deploy import DiagnosticFTPS,put,get,names,REMOTE,lint
NAMES=('reader-legacy-v52.css','reader-legacy-v52.js','reader-adapter-v52.js','reader-learn-v52.php')
files={n:(HERE/n).read_bytes() for n in NAMES}
lint({n:v for n,v in files.items() if n.endswith(('.php','.js'))})
subprocess.run(['node',str(HERE/'test.cjs')],check=True)
html=files[NAMES[-1]].decode();js=files[NAMES[1]].decode()
if '/e/demo-' in html or 'https://study.claua.de' in html or 'document.cookie' in js:raise ValueError('Old routes or domain cookie')
ids=re.findall(r'\bid="([^"]+)"',html)
if len(ids)!=len(set(ids)):raise ValueError('Duplicate IDs')
print('V52_STATIC_VERIFY_PASS',flush=True)
if os.environ.get('PHASE','verify')=='verify':sys.exit(0)
if os.environ.get('PHASE')!='upload':raise ValueError('Unsupported phase')
ftp=DiagnosticFTPS(context=ssl.create_default_context(),timeout=25)
try:
    ftp.mark('connect');ftp.connect('ftpupload.net',21);ftp.mark('login');ftp.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD']);ftp.prot_p();ftp.set_pasv(True)
    ftp.mark('reader-root');ftp.cwd(REMOTE)
    if not ftp.pwd().rstrip('/').endswith('/'+REMOTE):raise ValueError('Wrong reader directory')
    existing=names(ftp)
    if not {'reader-api-v48.php','reader-core','reader-practice-v50-bank.json'}.issubset(existing):raise ValueError('Existing reader or candidate bank missing')
    for n,v in files.items():
        if n in existing and get(ftp,n)!=v:raise ValueError('Version conflict: '+n)
    for n,v in files.items():
        ftp.mark('deploy:'+n);put(ftp,n,v)
        if get(ftp,n)!=v:raise ValueError('Readback mismatch: '+n)
        print('V52_READBACK_PASS',n,flush=True)
finally:
    try:ftp.quit()
    except Exception:ftp.close()
