import os,sys,ssl,subprocess,io
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'v4'))
from deploy import DiagnosticFTPS,put,get,names,REMOTE,lint
from deploy_public import DENY
page='reader-learn-v61.php'
assets=('reader-adapter-v61-study.js','reader-study-v61.php')
core='StudySyncV61.php'
files={n:(HERE/n).read_bytes() for n in (page,*assets,core)}
original=(HERE.parent/'v61-review2'/page).read_bytes()
lint(files)
subprocess.run(['php',str(HERE/'test_study.php')],check=True)
subprocess.run(['node',str(HERE/'test.cjs')],check=True)
subprocess.run(['node','--check',str(HERE/assets[0])],check=True)
print('V61_STUDY_VERIFY_PASS',flush=True)
if os.environ.get('PHASE','verify')=='verify':sys.exit(0)
if os.environ.get('PHASE')!='upload':raise ValueError('Phase')
f=DiagnosticFTPS(context=ssl.create_default_context(),timeout=25)
try:
 f.connect('ftpupload.net',21);f.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD']);f.prot_p();f.set_pasv(True)
 f.cwd('/'+REMOTE);root=f.pwd().rstrip('/')
 if not root.endswith('/'+REMOTE):raise ValueError('Root mismatch')
 if not {'reader-formal-v61.php','reader-sso-v61.php','reader-adapter-v61.js',page}.issubset(names(f)):raise ValueError('Prerequisites missing')
 old=get(f,page)
 if old not in (original,files[page]):raise ValueError('Unexpected page; no update')
 f.cwd(root+'/reader-core')
 if get(f,'.htaccess')!=DENY or get(f,'Service.php')!=(HERE.parent/'v61'/'Service.php').read_bytes():raise ValueError('Core mismatch')
 put(f,core,files[core])
 if get(f,core)!=files[core]:raise ValueError('Core readback')
 print('V61_STUDY_READBACK_PASS',core,flush=True)
 f.cwd(root)
 for n in assets:
  put(f,n,files[n])
  if get(f,n)!=files[n]:raise ValueError('Asset readback')
  print('V61_STUDY_READBACK_PASS',n,flush=True)
 if old!=files[page]:
  if get(f,page)!=old:raise ValueError('Page changed')
  try:
   f.storbinary('STOR '+page,io.BytesIO(files[page]))
   if get(f,page)!=files[page]:raise ValueError('Page readback')
  except Exception:
   f.storbinary('STOR '+page,io.BytesIO(old))
   if get(f,page)!=old:raise RuntimeError('ROLLBACK_FAILED')
   raise
 print('V61_STUDY_READBACK_PASS',page,flush=True)
 print('V61_STUDY_DEPLOY_PASS',flush=True)
finally:
 try:f.quit()
 except Exception:f.close()
