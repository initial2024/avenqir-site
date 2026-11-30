#!/usr/bin/env python3
"""Publish only the isolated V4.5 read-only browser self-check page."""
import ftplib,ssl,re,os,subprocess,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'v4'))
from deploy import DiagnosticFTPS,put,get,names,REMOTE
NAME='reader-check-v45.php'
def main():
    payload=(ROOT/NAME).read_bytes()
    if not payload.startswith(b'<?php') or b'reader-api-v44.php' not in payload:raise ValueError('Self-check payload unexpected')
    if subprocess.run(['php','-l',str(ROOT/NAME)],capture_output=True).returncode:raise ValueError('PHP syntax')
    if os.environ.get('PHASE','verify')=='verify':
        print('V45_LOCAL_SYNTAX_PASS');return
    if os.environ.get('PHASE')!='upload':raise ValueError('Invalid phase')
    f=DiagnosticFTPS(context=ssl.create_default_context(),timeout=25)
    f.mark('connect');f.connect('ftpupload.net',21)
    try:
        f.mark('login');f.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD']);f.prot_p();f.set_pasv(True)
        f.mark('public-root');f.cwd(REMOTE)
        root=f.pwd().rstrip('/')
        if not root.endswith('/'+REMOTE):raise ValueError('Wrong public root')
        f.mark('verify-api-preflight')
        if not {'reader-api-v44.php','reader-v44.php'}.issubset(names(f)):raise ValueError('Expected reader deployment missing')
        f.mark('deploy-v45-selfcheck')
        put(f,NAME,payload)
        print('V45_SELFCHECK_READBACK_PASS',flush=True)
    finally:
        try:f.quit()
        except Exception:f.close()
if __name__=='__main__':
    try:main()
    except Exception as e:
        code=re.match(r'^[1-5][0-9]{2}',str(e)) if isinstance(e,ftplib.error_perm) else None
        print('V45_SELFCHECK_STOPPED',type(e).__name__, 'ftp_code='+code.group() if code else '',flush=True)
        raise SystemExit(1)
