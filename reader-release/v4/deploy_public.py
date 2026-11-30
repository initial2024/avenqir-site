#!/usr/bin/env python3
"""V4.3: public program only. No database credentials or private data are deployed."""
import os,re,ssl,ftplib
from deploy import payload,lint,DiagnosticFTPS,put,get,names,sha,REMOTE,DOMAIN,HERE
CORE='reader-core'
DENY=b'DirectoryIndex index.php\n<IfModule mod_authz_core.c>\nRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\nDeny from all\n</IfModule>\n'
MARKER=b'AVE_V43_STATIC_DENY_CANARY_20261130\n'
PHP_MARKER=b'<?php header("Content-Type: text/plain"); echo "AVE_V43_PHP_DENY_CANARY_20261130";\n'
CAP=b'''<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, private');header('X-Robots-Tag: noindex,nofollow');
header('X-Content-Type-Options: nosniff');
if(!in_array($_SERVER['HTTPS']??'', ['on','1'],true)||strtolower($_SERVER['HTTP_HOST']??'')!=='practice-ave.claua.de'||($_SERVER['REQUEST_METHOD']??'')!=='GET'){http_response_code(403);exit;}
$dir=__DIR__.'/reader-core';$root=realpath($_SERVER['DOCUMENT_ROOT']??'');
$ok=$root===realpath(__DIR__)&&realpath($dir)===$root.'/reader-core'&&!is_link($dir);
$modules=['Quality','Store','Scheduler','History','Install','Service','Http'];
$read=$ok;foreach($modules as $m)$read=$read&&is_readable($dir.'/'.$m.'.php');
$deny="DirectoryIndex index.php\\n<IfModule mod_authz_core.c>\\nRequire all denied\\n</IfModule>\\n<IfModule !mod_authz_core.c>\\nDeny from all\\n</IfModule>\\n";
echo json_encode(['version'=>'ave-ftps-v43','php_8_1'=>PHP_VERSION_ID>=80100,'pdo_mysql'=>class_exists('PDO')&&in_array('mysql',PDO::getAvailableDrivers(),true),'program_read'=>$read,'deny_file'=>$ok&&@file_get_contents($dir.'/.htaccess')===$deny,'static_canary'=>$ok&&@file_get_contents($dir.'/deny-check.txt')==="AVE_V43_STATIC_DENY_CANARY_20261130\\n",'php_canary'=>$ok&&is_readable($dir.'/deny-check.php'),'configuration_uploaded'=>false]);
'''
def required_replace(b,old,new):
    if b.count(old)!=1:raise ValueError('Unexpected source anchor')
    return b.replace(old,new,1)
def program():
    old=payload();out={}
    # Program code is public in GitHub; no CLI, SQL, bootstrap or config is copied.
    for p,b in old.items():
        if p.startswith('ave-reader-private/src/'):
            b=required_replace(b,b'namespace AveReader;',b"namespace AveReader;\nif(!defined('AVE_READER_INTERNAL')||AVE_READER_INTERNAL!==true){http_response_code(404);exit;}")
            out[CORE+'/'+p.rsplit('/',1)[-1]]=b
    out[CORE+'/.htaccess']=DENY
    out[CORE+'/index.php']=b'<?php http_response_code(404); exit;\n'
    out[CORE+'/deny-check.txt']=MARKER
    out[CORE+'/deny-check.php']=PHP_MARKER
    out['ave-reader-capability-v43.php']=CAP
    # Keep the front door closed until configuration is independently verified.
    out['reader-v43.php']=b'''<?php
header('Cache-Control: no-store, private');header('X-Robots-Tag: noindex,nofollow');
http_response_code(503);
header('Content-Type: text/plain; charset=utf-8');
echo 'AVE Reader: configuration and authentication pending.';
'''
    assert len(out)==13
    for p in out:
        if p.startswith(CORE+'/'):
            if p.count('/')!=1:raise ValueError('Unexpected subdirectory')
        elif p not in {'ave-reader-capability-v43.php','reader-v43.php'}:raise ValueError('Unexpected path')
    return out
def list_safe(f):
    return names(f)
def direct_deny(f,b):
    # .htaccess is harmless, but extension-sensitive FTP servers may reject a temp suffix.
    # Only create when absent, then require exact FTP readback.
    n='.htaccess'
    if n in list_safe(f):
        if get(f,n)!=b:raise ValueError('Existing protection differs')
        return
    # MLSD implementations may omit dotfiles. Probe RETR before any write.
    try:existing=get(f,n)
    except ftplib.error_perm as e:
        if str(e)[:3]!='550':raise
    else:
        if existing!=b:raise ValueError('Existing hidden protection differs')
        return
    # Do not overwrite a hidden file if the server reports that it exists via SIZE.
    try:size=f.size(n)
    except ftplib.error_perm as e:
        if str(e)[:3]!='550':raise
    else:
        if size is not None:raise ValueError('Hidden protection exists but unreadable')
    f.storbinary('STOR '+n,__import__('io').BytesIO(b))
    if get(f,n)!=b:raise ValueError('Protection readback mismatch')
def main():
    files=program();lint(files)
    phase=os.environ.get('PHASE','verify')
    if phase=='verify':
        print('V43_PROGRAM_SYNTAX_PASS',len(files));return
    if phase!='program':raise ValueError('Configuration blocked pending HTTP denial test')
    f=DiagnosticFTPS(context=ssl.create_default_context(),timeout=25)
    f.mark('connect');f.connect('ftpupload.net',21)
    try:
        f.mark('login');f.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD']);f.prot_p();f.set_pasv(True)
        f.mark('public-root');f.cwd(REMOTE);root=f.pwd().rstrip('/')
        if not root.endswith('/'+REMOTE):raise ValueError('Wrong public root')
        f.mark('create-public-code-directory')
        if CORE not in names(f):f.mkd(CORE)
        f.cwd(CORE)
        if f.pwd().rstrip('/')!=root+'/'+CORE:raise ValueError('Wrong code directory')
        f.mark('deny-protection')
        direct_deny(f,DENY)
        print('DENY_FILE_READBACK_PASS',flush=True)
        for p,b in sorted(files.items()):
            if p==CORE+'/.htaccess':continue
            f.mark('upload:'+p)
            if p.startswith(CORE+'/'):
                f.cwd(root+'/'+CORE);n=p.split('/')[1]
            else:f.cwd(root);n=p
            put(f,n,b);print('PROGRAM_READBACK_PASS',p,flush=True)
        print('V43_PROGRAM_ONLY_COMPLETE; CONFIGURATION_NOT_UPLOADED',flush=True)
    finally:
        try:f.quit()
        except Exception:f.close()
if __name__=='__main__':
    try:main()
    except Exception as e:
        code=re.match(r'^[1-5][0-9]{2}',str(e)) if isinstance(e,ftplib.error_perm) else None
        print('AVE_READER_RELEASE_STOPPED',type(e).__name__,'ftp_code='+code.group() if code else (str(e) if isinstance(e,ValueError) else ''),flush=True)
        raise SystemExit(1)
