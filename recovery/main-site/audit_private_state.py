#!/usr/bin/env python3
"""Read-only AVENQIR primary-site recovery inventory. Never print private contents."""
import ftplib, ssl, os, io, json, re, sys, hashlib
from pathlib import PurePosixPath
ROOT='avenqir.bg5.net/htdocs'
def listing(f):
    return {PurePosixPath(x.rstrip('/')).name for x in f.nlst()}
def read(f,name):
    data=io.BytesIO()
    f.retrbinary('RETR '+name,data.write)
    return data.getvalue()
def guarded_json(raw):
    prefix=b'<?php http_response_code(404); exit; __halt_compiler();'
    if not raw.startswith(prefix+b'\n'):return None
    obj=json.loads(raw.split(b'\n',1)[1])
    return obj if isinstance(obj,dict) else None
def yes(x):return 'YES' if x else 'NO'
def emit(k,v):print(k+'='+str(v),flush=True)
def main():
    with ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=25) as f:
        f.connect('ftpupload.net',21)
        f.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD'])
        f.prot_p();f.set_pasv(True);f.cwd(ROOT)
        root=f.pwd()
        if not root.rstrip('/').endswith('/'+ROOT):raise RuntimeError('ROOT_MISMATCH')
        files=listing(f)
        for name in ('feedback.php','feedback-core.php','feedback-admin.php','admin.php','passkey.php','passkey-core.php','passkey.js','admin-security.php','server-core.php','webauthn'):
            emit('PUBLIC_'+name.replace('-','_').replace('.','_').upper(),yes(name in files))
        for d in ('_private','_store','webauthn'):
            if d not in files:emit(d.upper()+'_DIRECTORY','MISSING');continue
            f.cwd(root+'/'+d);items=listing(f)
            emit(d.upper()+'_DIRECTORY','PRESENT')
            if d=='webauthn':
                if 'src' in items:
                    f.cwd('src');emit('WEBAUTHN_ENGINE',yes('WebAuthn.php' in listing(f)))
                else:emit('WEBAUTHN_ENGINE','NO')
                continue
            if '.htaccess' in items:
                try:
                    raw=read(f,'.htaccess')
                    emit(d.upper()+'_DENY_RULE',yes(b'Require all denied' in raw or b'Deny from all' in raw))
                except Exception:emit(d.upper()+'_DENY_RULE','UNREADABLE')
            else:emit(d.upper()+'_DENY_RULE','MISSING_OR_HIDDEN')
            targets=('feedback-config.php',) if d=='_private' else ('auth.php','passkeys.php','links.php')
            auth_tag=None
            for n in targets:
                key=n.replace('-','_').replace('.php','').upper()
                if n not in items:emit(key,'MISSING');continue
                emit(key,'PRESENT')
                try:
                    raw=read(f,n)
                    if d=='_private':
                        required=(b'db_host',b'db_name',b'db_user',b'db_password',b'ip_hmac_secret')
                        emit('FEEDBACK_CONFIG_FIELDS_PRESENT',yes(all(k in raw for k in required)))
                        emit('FEEDBACK_CONFIG_PLACEHOLDER_PRESENT',yes(b'REPLACE_' in raw))
                    else:
                        obj=guarded_json(raw)
                        emit(key+'_STRUCTURE', 'VALID' if obj is not None else 'INVALID')
                        if obj is not None and n=='auth.php':
                            emit('AUTH_PASSWORD_HASH_PRESENT',yes(isinstance(obj.get('password_hash'),str) and bool(obj['password_hash'])))
                            emit('AUTH_TOTP_PRESENT',yes(isinstance(obj.get('totp_secret'),str) and re.fullmatch(r'[A-Z2-7]{32}',obj['totp_secret']) is not None))
                            base=obj.get('password_hash','');rev=obj.get('security_rev','')
                            if isinstance(base,str) and isinstance(rev,str):auth_tag=hashlib.sha256((base+('|' + rev if rev else '')).encode()).hexdigest()
                        if obj is not None and n=='passkeys.php':
                            emit('PASSKEY_RECORDS_PRESENT',yes(isinstance(obj.get('keys'),(dict,list)) and bool(obj['keys'])))
                            emit('PASSKEY_REV_PRESENT',yes(isinstance(obj.get('rev'),str) and bool(obj['rev'])))
                            emit('PASSKEY_AUTH_REV_MATCH',yes(auth_tag is not None and obj.get('rev')==auth_tag))
                            emit('PASSKEY_USER_PRESENT',yes(isinstance(obj.get('user'),str) and bool(obj['user'])))
                except Exception:emit(key+'_READ','UNAVAILABLE')
            # Candidate backup names are counted only, not downloaded or disclosed.
            emit(d.upper()+'_POSSIBLE_BACKUP_COUNT',sum(1 for n in items if re.search(r'backup|\.bak(?:\.|$)|\.old(?:\.|$)',n,re.I)))
        emit('AUDIT_READ_ONLY','PASS')
if __name__=='__main__':
    try:main()
    except Exception as e:
        emit('AUDIT_STOPPED',type(e).__name__);sys.exit(1)
