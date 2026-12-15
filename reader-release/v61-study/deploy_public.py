"""Release the byte-pinned closeout through the existing guarded V6.1 workflow."""
import io,os,ssl,sys,subprocess
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'v4'))
from deploy import DiagnosticFTPS,put,get,names,REMOTE,lint,sha
from deploy_public import DENY

PAGE='reader-learn-v61.php'
CORE='StudySyncV61Closeout.php'
API='reader-study-v61-closeout.php'
JS='reader-adapter-v61-closeout.js'
OLD_ASSETS={
 'reader-adapter-v61-study.js':'6c7e2db03db778715d0615624b589c8942a00d5dd326f34251a65009f0b95232',
 'reader-study-v61.php':'891382a1556412dadde9a2e51159d384435a22dc59475b1ac12f70f96f202e11',
}
BASE_DIGEST='02ac2300cac81f77cf21983c7b5e5717622417396854eacf87d373384487104c'
OLD_CORE_DIGEST='a5e806726cb6d53f738fa5e3b6c5bdcfe40d90a7a46c629c6ea6d66f3e0bc9f9'
EXPECTED={
 PAGE:'6ba6fffcba853219415145cac58fb065a745f3a84e25fc28b88223b5ea1b278f',
 CORE:'ee16df1f1452533559b14776622c3b09d1f3c3fd11277214de0f2a305b005196',
 API:'f270131d0b1afebaaebd93d27eeb3aee14b09a46c626d82b703502c2760cc724',
 JS:'85d6e1d8cfdf275b4c8dd0416f01de10a47efec889a6052ad5224eb5d20fea58',
}
# Release-owner-only rollback uses the exact original entry, without deleting versions.
# To roll back a successful release, set this in a reviewed commit on the same workflow.
RESTORE_BASE_ENTRY=False

def build():
    def version(source,changes):
        b=(HERE/source).read_bytes()
        for old,new in changes:
            if b.count(old)!=1:raise ValueError('Unexpected source in '+source)
            b=b.replace(old,new,1)
        return b
    baseline=(HERE/PAGE).read_bytes()
    if sha(baseline)!=BASE_DIGEST:raise ValueError('Baseline digest differs')
    files={
        PAGE:version(PAGE,[(b'/reader-adapter-v61-study.js',b'/reader-adapter-v61-closeout.js')]),
        CORE:version('StudySyncV61.php',[(b'final class StudySyncV61 {',b'final class StudySyncV61Closeout {')]),
        API:version('reader-study-v61.php',[(b'/StudySyncV61.php',b'/StudySyncV61Closeout.php'),(b'StudySyncV61::run',b'StudySyncV61Closeout::run')]),
        JS:version('reader-adapter-v61-study.js',[(b'/reader-study-v61.php',b'/reader-study-v61-closeout.php')]),
    }
    for n,b in files.items():
        if sha(b)!=EXPECTED[n]:raise ValueError('Candidate digest differs: '+n)
    return baseline,files

def http_smoke(version,asset_digest,check_stage):
    subprocess.run(['node',str(HERE/'closeout-smoke.cjs'),version,asset_digest,'staged' if check_stage else 'current'],check=True,timeout=55)

def switch(f,old,new,smoke):
    if get(f,PAGE)!=old:raise ValueError('Entry changed before switch')
    if old==new:
        smoke()
        return
    try:
        f.storbinary('STOR '+PAGE,io.BytesIO(new))
        if get(f,PAGE)!=new:raise ValueError('Entry readback differs')
        smoke()
    except Exception:
        f.storbinary('STOR '+PAGE,io.BytesIO(old))
        if get(f,PAGE)!=old:raise RuntimeError('ROLLBACK_READBACK_FAILED')
        print('V61_CLOSEOUT_ENTRY_ROLLBACK_VERIFIED',sha(old),flush=True)
        raise

def install(f,root,baseline,files,smoke=http_smoke,restore=RESTORE_BASE_ENTRY):
    f.cwd(root)
    if f.pwd().rstrip('/')!=root or not root.endswith('/'+REMOTE):raise ValueError('Root mismatch')
    if not {'reader-formal-v61.php','reader-sso-v61.php',PAGE,*OLD_ASSETS}.issubset(names(f)):raise ValueError('Prerequisites missing')
    old=get(f,PAGE)
    if old not in (baseline,files[PAGE]):raise ValueError('Unexpected entry; no update')
    for n,digest in OLD_ASSETS.items():
        if sha(get(f,n))!=digest:raise ValueError('Baseline asset differs: '+n)
    for n in (API,JS):
        if n in names(f) and get(f,n)!=files[n]:raise ValueError('Staged collision: '+n)
    f.cwd(root+'/reader-core')
    if f.pwd().rstrip('/')!=root+'/reader-core':raise ValueError('Core path mismatch')
    if get(f,'.htaccess')!=DENY or get(f,'Service.php')!=(HERE.parent/'v61'/'Service.php').read_bytes():raise ValueError('Core mismatch')
    if sha(get(f,'StudySyncV61.php'))!=OLD_CORE_DIGEST:raise ValueError('Baseline core differs')
    if CORE in names(f) and get(f,CORE)!=files[CORE]:raise ValueError('Staged collision: '+CORE)
    # Verify that the currently served entry is healthy before the first write.
    current='legacy' if old==baseline else 'closeout'
    smoke(current,OLD_ASSETS['reader-adapter-v61-study.js'] if current=='legacy' else EXPECTED[JS],False)
    if not restore:
        put(f,CORE,files[CORE])
        if get(f,CORE)!=files[CORE]:raise ValueError('Core readback differs')
        print('V61_CLOSEOUT_READBACK_PASS',CORE,EXPECTED[CORE],flush=True)
    f.cwd(root)
    if not restore:
        for n in (API,JS):
            put(f,n,files[n])
            if get(f,n)!=files[n]:raise ValueError('Asset readback differs: '+n)
            print('V61_CLOSEOUT_READBACK_PASS',n,EXPECTED[n],flush=True)
        # Verify versioned assets, HTTP method gate and core access denial before cutover.
        smoke(current,EXPECTED[JS],True)
    target='legacy' if restore else 'closeout'
    entry=baseline if restore else files[PAGE]
    switch(f,old,entry,lambda:smoke(target,OLD_ASSETS['reader-adapter-v61-study.js'] if restore else EXPECTED[JS],False))
    print('V61_CLOSEOUT_READBACK_PASS',PAGE,sha(entry),flush=True)
    print('V61_CLOSEOUT_DEPLOY_PASS',target,flush=True)

def main():
    baseline,files=build()
    lint(files)
    subprocess.run(['php',str(HERE/'test_study.php')],check=True)
    subprocess.run(['node',str(HERE/'test.cjs')],check=True)
    subprocess.run(['node','--check',str(HERE/'closeout-smoke.cjs')],check=True)
    subprocess.run([sys.executable,str(HERE/'test_closeout_release.py')],check=True)
    print('V61_STUDY_VERIFY_PASS',flush=True)
    phase=os.environ.get('PHASE','verify')
    if phase=='verify':return
    if phase!='upload':raise ValueError('Phase')
    f=DiagnosticFTPS(context=ssl.create_default_context(),timeout=25)
    try:
        f.connect('ftpupload.net',21);f.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD']);f.prot_p();f.set_pasv(True)
        f.cwd('/'+REMOTE)
        install(f,f.pwd().rstrip('/'),baseline,files)
    finally:
        try:f.quit()
        except Exception:f.close()

if __name__=='__main__':main()
