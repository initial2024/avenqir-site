#!/usr/bin/env python3
"""Recovery stage 1: restore only missing directory guards; no secrets or account data."""
import ftplib,ssl,os,io,re,sys
from pathlib import PurePosixPath
DOMAIN='avenqir.bg5.net'
ROOT=DOMAIN+'/htdocs'
DENY=b'DirectoryIndex index.php\n<IfModule mod_authz_core.c>\nRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\nDeny from all\n</IfModule>\n'
INDEX=b'<?php http_response_code(404); exit;\n'
CANARY=b'AVENQIR_RECOVERY_DENY_CANARY_20261201\n'
def names(f):return {PurePosixPath(x.rstrip('/')).name for x in f.nlst()}
def get(f,n):
    buf=io.BytesIO();f.retrbinary('RETR '+n,buf.write);return buf.getvalue()
def ensure(f,n,data):
    if n in names(f):
        if get(f,n)!=data:raise RuntimeError('EXISTING_GUARD_DIFFERS')
        print('GUARD_EXISTING_VERIFIED',n,flush=True);return
    # No overwrite of a differing file. Only public, non-secret guard bytes.
    f.storbinary('STOR '+n,io.BytesIO(data))
    if get(f,n)!=data:raise RuntimeError('GUARD_READBACK_MISMATCH')
    print('GUARD_CREATED_VERIFIED',n,flush=True)
def main():
    with ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=25) as f:
        f.connect('ftpupload.net',21)
        f.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD'])
        f.prot_p();f.set_pasv(True);f.cwd(ROOT)
        root=f.pwd().rstrip('/')
        if not root.endswith('/'+ROOT):raise RuntimeError('ROOT_MISMATCH')
        domain=root.rsplit('/',1)[0]
        f.cwd(domain)
        dnames=names(f)
        def possible(x):return bool(re.search(r'backup|restore|\.bak(?:\.|$)|\.old(?:\.|$)|\.zip$|\.tar(?:\.gz)?$',x,re.I))
        print('DOMAIN_BACKUP_CANDIDATES='+str(sum(possible(x) for x in dnames)),flush=True)
        f.cwd(root);rootnames=names(f)
        print('HTDOCS_BACKUP_CANDIDATES='+str(sum(possible(x) for x in rootnames)),flush=True)
        print('EXISTING_ADMIN_SETUP_FILE='+('PRESENT' if 'private-settings.php' in rootnames else 'MISSING'),flush=True)
        for d in ('_private','_store'):
            f.cwd(root)
            if d in names(f):
                f.cwd(d)
                # Existing runtime directories are outside this create-only repair.
                if any(x in names(f) for x in ('feedback-config.php','auth.php','passkeys.php','links.php')):
                    print('EXISTING_RUNTIME_DIRECTORY_PRESERVED='+d,flush=True)
                    continue
            else:
                f.mkd(d);f.cwd(d)
            if f.pwd().rstrip('/')!=root+'/'+d:raise RuntimeError('GUARD_PATH_MISMATCH')
            for n,data in (('.htaccess',DENY),('index.php',INDEX),('recovery-deny-check.txt',CANARY)):
                ensure(f,n,data)
            print('PROTECTED_DIRECTORY_PREPARED='+d,flush=True)
        print('RECOVERY_GUARDS_PASS',flush=True)
if __name__=='__main__':
    try:main()
    except Exception as e:
        print('RECOVERY_GUARDS_STOPPED',type(e).__name__,flush=True);sys.exit(1)
