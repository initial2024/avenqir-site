#!/usr/bin/env python3
"""V4.9 dedicated learner UI. No database mutation, API/code replacements, or secret uploads."""
import ftplib,os,re,ssl,sys
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'v4'))
from deploy import DiagnosticFTPS,put,get,names,REMOTE,lint
NAMES=('reader-learn-v49.php','reader-learn-v49.css','reader-learn-v49.js')
def program():
    return {n:(HERE/n).read_bytes() for n in NAMES}
def verify(files):
    html=files['reader-learn-v49.php'].decode()
    css=files['reader-learn-v49.css'].decode()
    js=files['reader-learn-v49.js'].decode()
    if 'reader-learn-v49.js' not in html or 'reader-learn-v49.css' not in html or 'Content-Security-Policy' not in html:
        raise ValueError('Missing versioned assets or CSP')
    ids=set(re.findall(r'\bid="([^"]+)"',html))
    uses=set(re.findall(r"\$\('([^']+)'\)",js))
    if uses-ids:raise ValueError('Missing learner DOM elements: '+','.join(sorted(uses-ids)))
    if len(ids)!=len(re.findall(r'\bid="([^"]+)"',html)):raise ValueError('Duplicate HTML IDs')
    for required in ('X-Ave-Reader-Authorization',"/reader-api-v48.php","credentials:'same-origin'",
                     "api('status')","api('exercise'","api('save'","api('evidence_save'","api('submit'","api('result'",
                     "AUTHORITATIVE_HISTORY_UNVERIFIED"):
        if required not in js and required not in html:raise ValueError('Core learner flow missing: '+required)
    for prohibited in ('localStorage','sessionStorage','innerHTML','eval(','document.cookie',
                       "api('issue'","api('import'"):
        if prohibited in js:raise ValueError('Forbidden learner feature: '+prohibited)
    if any(v in css for v in ('@import','url(http','url(//')):raise ValueError('Unexpected external asset')
    lint({k:v for k,v in files.items() if k.endswith(('.php','.js'))})
    print('V49_LEARNER_UI_LINT_PASS',len(ids),len(uses),flush=True)
def main():
    files=program()
    verify(files)
    phase=os.environ.get('PHASE','verify')
    if phase=='verify':return
    if phase!='upload':raise ValueError('Unsupported phase')
    ftp=DiagnosticFTPS(context=ssl.create_default_context(),timeout=25)
    ftp.mark('connect');ftp.connect('ftpupload.net',21)
    try:
        ftp.mark('login');ftp.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD']);ftp.prot_p();ftp.set_pasv(True)
        ftp.mark('reader-root');ftp.cwd(REMOTE);root=ftp.pwd().rstrip('/')
        if not root.endswith('/'+REMOTE):raise ValueError('Wrong reader website directory')
        existing=names(ftp)
        if not {'reader-v48.php','reader-api-v48.php','reader-core'}.issubset(existing):raise ValueError('Existing V48 reader missing')
        ftp.mark('preflight-create-only')
        for filename,data in files.items():
            if filename in existing and get(ftp,filename)!=data:raise ValueError('New version file conflicts: '+filename)
        for filename,data in files.items():
            ftp.mark('deploy:'+filename)
            put(ftp,filename,data)
            print('V49_LEARNER_READBACK_PASS',filename,flush=True)
    finally:
        try:ftp.quit()
        except Exception:ftp.close()
if __name__=='__main__':
    try:main()
    except Exception as e:
        code=re.match(r'^[1-5][0-9]{2}',str(e)) if isinstance(e,ftplib.error_perm) else None
        print('V49_LEARNER_STOPPED',type(e).__name__,'ftp_code='+code.group() if code else '',flush=True)
        raise SystemExit(1)
