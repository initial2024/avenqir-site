import os,sys,ssl,subprocess,io,json,hmac,hashlib,base64
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'v4'))
from deploy import DiagnosticFTPS,put,get,names,REMOTE,lint
from deploy_public import DENY
page='reader-learn-v61.php'
assets=('reader-adapter-v61-r2.js','reader-review-sync-v61-r2.php')
core='DeploymentReviewV61R2.php'
files={n:(HERE/n).read_bytes() for n in (page,*assets,core)}
original=(HERE.parent/'v61-mobile'/page).read_bytes()
lint(files)
p=HERE.parent/'bank'/'packets'/'eng1-20261124-biodiversity-01.json'
a=HERE.parent/'review-work'/'eng1-20261124-biodiversity-01-audit-20261203.json'
def blob_sha(b):return hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
if blob_sha(p.read_bytes())!='d1c34594c79d30c4fe3241474554ed789231dfab' or blob_sha(a.read_bytes())!='550704605324834e6a6f8e7bb106c2330fb098ba':raise ValueError('Immutable source mismatch')
packet=json.loads(p.read_text());audit=json.loads(a.read_text())
if audit['reviewStatus']!='PREFLIGHT_PASS_PRODUCTION_PENDING' or audit['packet']!=packet['id'] or audit['blindMatches']!=5 or audit['refuted']!=15 or audit['editorChecks']!=7:raise ValueError('Preflight')
for rec in audit['records']:
 raw=rec['rawResponse'].strip()
 if raw.startswith(chr(96)*3):raw=raw.split('\n',1)[1].rsplit(chr(96)*3,1)[0].strip()
 if json.loads(raw)!=rec['result']:raise ValueError('Review output mismatch')
subprocess.run(['php',str(HERE/'test_review.php')],check=True)
subprocess.run(['node',str(HERE/'test.cjs')],check=True)
print('V61_R2_VERIFY_PASS',flush=True)
if os.environ.get('PHASE','verify')=='verify':sys.exit(0)
if os.environ.get('PHASE')!='upload':raise ValueError('Phase')
cfg=json.loads(os.environ['AVE_READER_CONFIG_JSON'])
if cfg.get('db_name')!='pfsa_43505241_reader':raise ValueError('Database')
seed=bytes.fromhex(cfg['seed'])
if len(seed)!=32:raise ValueError('Seed')
key=hmac.new(seed,b'ave-reader-v4:review-signing',hashlib.sha256).digest()
raw=json.dumps({'batch':'20261203-biodiversity-reviewed-01','purpose':'reviewed_candidate_publish_only','owner':'reader-owner','packet':packet,'records':audit['records']},ensure_ascii=False,separators=(',',':')).encode()
sig=hmac.new(key,b'ave-reviewed-packet-deployment-v61-r2\0'+raw,hashlib.sha256).hexdigest()
env=b"<?php\nif(!defined('AVE_READER_INTERNAL')||AVE_READER_INTERNAL!==true){http_response_code(404);exit;}\nreturn ['payload'=>'"+base64.b64encode(raw)+b"','signature'=>'"+sig.encode()+b"'];\n"
lint({'review-deployment-v61-r2.php':env})
f=DiagnosticFTPS(context=ssl.create_default_context(),timeout=25)
try:
 f.connect('ftpupload.net',21);f.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD']);f.prot_p();f.set_pasv(True)
 f.cwd('/'+REMOTE);root=f.pwd().rstrip('/')
 if not root.endswith('/'+REMOTE):raise ValueError('Root mismatch')
 if not {'reader-formal-v61.php','reader-home-v61-mobile.css','reader-adapter-v61-mobile.js',page,'reader-core'}.issubset(names(f)):raise ValueError('Prerequisite')
 old=get(f,page)
 if old not in (original,files[page]):raise ValueError('Unexpected page')
 f.cwd(root+'/reader-core')
 if get(f,'.htaccess')!=DENY or get(f,'Service.php')!=(HERE.parent/'v61'/'Service.php').read_bytes() or 'DeploymentBankV55.php' not in names(f):raise ValueError('Core mismatch')
 for n,b in ((core,files[core]),('review-deployment-v61-r2.php',env)):
  put(f,n,b)
  if get(f,n)!=b:raise ValueError('Core readback')
  print('V61_R2_READBACK_PASS',n,flush=True)
 f.cwd(root)
 for n in assets:
  put(f,n,files[n])
  if get(f,n)!=files[n]:raise ValueError('Asset readback')
  print('V61_R2_READBACK_PASS',n,flush=True)
 if old!=files[page]:
  if get(f,page)!=old:raise ValueError('Page changed')
  try:
   f.storbinary('STOR '+page,io.BytesIO(files[page]))
   if get(f,page)!=files[page]:raise ValueError('Page readback')
  except Exception:
   f.storbinary('STOR '+page,io.BytesIO(old))
   if get(f,page)!=old:raise RuntimeError('ROLLBACK_FAILED')
   raise
 print('V61_R2_READBACK_PASS',page,flush=True)
 print('V61_R2_DEPLOY_PASS',flush=True)
finally:
 try:f.quit()
 except Exception:f.close()
