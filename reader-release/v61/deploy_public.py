#!/usr/bin/env python3
"""Guarded, versioned deploy. No personal data or credential readback."""
import os,sys,ssl,subprocess,io,json,base64
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'v4'))
from deploy import DiagnosticFTPS,put,get,names,REMOTE,lint
from deploy_public import DENY
reader=('reader-sso-v61.php','reader-learn-v61.php','reader-adapter-v61.js','reader-formal-v61.php')
issuer=('reader-authorize-v61.php','passkey-recovery-v61.js')
files={n:(HERE/n).read_bytes() for n in (*reader,*issuer,'FormalTrainingV61.php','Service.php','passkey.php')}
lint(files)
subprocess.run(['php',str(HERE/'test_formal.php')],check=True)
subprocess.run(['node',str(HERE/'test.cjs')],check=True)
subprocess.run(['node','--check',str(HERE/'passkey-recovery-v61.js')],check=True)
subprocess.run(['php',str(HERE.parent.parent/'tests'/'test_passkey_crypto.php')],check=True)
print('V61_VERIFY_PASS',flush=True)
if os.environ.get('PHASE','verify')=='verify':sys.exit(0)
if os.environ.get('PHASE')!='upload':raise ValueError('Phase')
bundle=json.loads((HERE.parent/'v4'/'payload.json').read_text())
old_service=base64.b64decode(next(f['base64'] for f in bundle['files'] if f['path'].endswith('/Service.php')))
# V4.3 production builder adds an internal-only guard to every core module.
old_service=old_service.replace(b'namespace AveReader;',"namespace AveReader;\nif(!defined('AVE_READER_INTERNAL')||AVE_READER_INTERNAL!==true){http_response_code(404);exit;}".encode('utf-8'),1)
old_admin=(HERE.parent.parent/'site'/'passkey.php').read_bytes()
overlay=(HERE.parent/'v59'/'passkey.php').read_bytes()
def enter(f,path):
 f.cwd('/'+path);r=f.pwd().rstrip('/')
 if not r.endswith('/'+path):raise ValueError('Root')
 return r
def add(f,n):
 put(f,n,files[n])
 if get(f,n)!=files[n]:raise ValueError('Readback')
 print('V61_READBACK_PASS',n,flush=True)
def replace(f,n,known,new):
 old=get(f,n)
 if old==new:return
 if old not in known:raise ValueError('Unknown previous file: '+n)
 try:
  f.storbinary('STOR '+n,io.BytesIO(new))
  if get(f,n)!=new:raise ValueError('Readback mismatch')
 except Exception:
  f.storbinary('STOR '+n,io.BytesIO(old))
  if get(f,n)!=old:raise RuntimeError('ROLLBACK_FAILED')
  raise
 print('V61_GUARDED_REPLACE_PASS',n,flush=True)
f=DiagnosticFTPS(context=ssl.create_default_context(),timeout=25)
try:
 f.connect('ftpupload.net',21);f.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD']);f.prot_p();f.set_pasv(True)
 root=enter(f,'avenqir.bg5.net/htdocs')
 if get(f,'passkey.php') not in (old_admin,overlay,files['passkey.php']):raise ValueError('Admin entry drift')
 if get(f,'passkey.js')!=(HERE.parent.parent/'site'/'passkey.js').read_bytes():raise ValueError('Admin JS drift')
 for n in issuer:add(f,n)
 replace(f,'passkey.php',(old_admin,overlay),files['passkey.php'])
 root=enter(f,REMOTE)
 if not {'reader-learn-v60.php','reader-core','reader-api-v48.php'}.issubset(names(f)):raise ValueError('Reader root')
 f.cwd(root+'/reader-core')
 if get(f,'.htaccess')!=DENY or get(f,'Service.php') not in (old_service,files['Service.php']):raise ValueError('Core drift')
 add(f,'FormalTrainingV61.php')
 replace(f,'Service.php',(old_service,),files['Service.php'])
 f.cwd(root)
 for n in reader:add(f,n)
 print('V61_DEPLOY_PASS',flush=True)
finally:
 try:f.quit()
 except Exception:f.close()
