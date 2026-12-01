#!/usr/bin/env python3
"""Create-only public practice files. No database, auth, or existing reader modifications."""
import os,sys,ssl,json,subprocess,tempfile,base64
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'v4'))
from deploy import DiagnosticFTPS,put,get,names,REMOTE,lint
NAMES=('reader-practice-v50.php','reader-practice-v50.css','reader-practice-v50.js','reader-practice-v50-bank.json')
files={n:(HERE/n).read_bytes() for n in NAMES}
def verify():
    lint({n:v for n,v in files.items() if n.endswith(('.php','.js'))})
    subprocess.run(['node',str(HERE/'test.cjs')],check=True)
    payload=json.loads((HERE.parent/'v4'/'payload.json').read_text())
    quality=next(x for x in payload['files'] if x['path'].endswith('/src/Quality.php'))
    with tempfile.TemporaryDirectory() as d:
        f=Path(d)/'Quality.php';f.write_bytes(base64.b64decode(quality['base64'],validate=True))
        subprocess.run(['php','-r','require $argv[1]; $p=json_decode(file_get_contents($argv[2]),true,512,JSON_THROW_ON_ERROR); $e=\\AveReader\\Quality::validate($p); if($e){fwrite(STDERR,json_encode($e));exit(1);} echo "PRODUCTION_QUALITY_STRUCTURE_PASS\\n";',str(f),str(HERE/NAMES[-1])],check=True)
    print('V50_VERIFY_PASS (not independent semantic approval)',flush=True)
verify()
if os.environ.get('PHASE','verify')=='verify':sys.exit(0)
if os.environ.get('PHASE')!='upload':raise ValueError('Unsupported phase')
ftp=DiagnosticFTPS(context=ssl.create_default_context(),timeout=25)
try:
    ftp.mark('connect');ftp.connect('ftpupload.net',21);ftp.mark('login');ftp.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD']);ftp.prot_p();ftp.set_pasv(True)
    ftp.mark('reader-root');ftp.cwd(REMOTE)
    if not ftp.pwd().rstrip('/').endswith('/'+REMOTE):raise ValueError('Wrong reader website directory')
    existing=names(ftp)
    if not {'reader-v48.php','reader-api-v48.php','reader-core'}.issubset(existing):raise ValueError('Existing reader missing')
    for n,v in files.items():
        if n in existing and get(ftp,n)!=v:raise ValueError('Version conflict: '+n)
    for n,v in files.items():
        ftp.mark('deploy:'+n);put(ftp,n,v)
        if get(ftp,n)!=v:raise ValueError('Readback mismatch: '+n)
        print('V50_READBACK_PASS',n,flush=True)
finally:
    try:ftp.quit()
    except Exception:ftp.close()
