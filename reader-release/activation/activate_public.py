#!/usr/bin/env python3
"""V4.4 activation. Program and secret phases separate, create-only."""
import os,re,ssl,ftplib,json,base64,hashlib,sys
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'v4'))
from deploy import payload,lint,DiagnosticFTPS,put,get,names,config,REMOTE
from deploy_public import program,CORE,DENY,required_replace
def build():
    p=payload()
    api=p['htdocs/api.php']
    start=api.index(b'    $root=realpath')
    end=api.index(b'    $key=hex2bin')
    api=api[:start]+b"""    $root=realpath($_SERVER['DOCUMENT_ROOT']??'');$private=realpath(__DIR__.'/reader-core');
    if(!$root||$root!==realpath(__DIR__)||$private!==$root.'/reader-core'||is_link(__DIR__.'/reader-core'))throw new RuntimeException('PATH_INVALID');
    if(!is_readable($private.'/config.php'))throw new RuntimeException('NOT_CONFIGURED');
    define('AVE_READER_INTERNAL',true);require $private.'/Http.php';
    $cfg=require $private.'/config.php';
    if(($cfg['origin']??null)!=='https://practice-ave.claua.de'||($cfg['enabled']??null)!==true)throw new RuntimeException('DISABLED');
    try{AveReader\\Http::authenticate($cfg['tokens'],$_SERVER['HTTP_AUTHORIZATION']??'');}
    catch(AveReader\\Fault $e){http_response_code($e->status);echo json_encode(['ok'=>false,'error'=>$e->getMessage()]);exit;}
"""+api[end:]
    index=p['htdocs/index.php']
    index=required_replace(index,b"<?php\n",b"<?php\nif(!in_array($_SERVER['HTTPS']??'', ['on','1'],true)||strtolower($_SERVER['HTTP_HOST']??'')!=='practice-ave.claua.de'){http_response_code(403);exit;}\nheader('X-Robots-Tag: noindex, nofollow');\n")
    index=required_replace(index,b'href="ui.css"',b'href="reader-v44.css"')
    index=required_replace(index,b'src="ui.js"',b'src="reader-v44.js"')
    js=required_replace(p['htdocs/ui.js'],b"fetch('api.php'",b"fetch('reader-api-v44.php'")
    return {'reader-api-v44.php':api,'reader-v44.php':index,'reader-v44.js':js,'reader-v44.css':p['htdocs/ui.css'],'reader-setup-v44.php':(HERE/'setup_public.php').read_bytes()}
class ConfigFormatError(ValueError):
    pass
def check_config_format(raw):
    # Only fixed, non-secret error codes leave this function.
    if not raw or not raw.strip():raise ConfigFormatError('SECRET_MISSING')
    try:v=json.loads(raw)
    except (ValueError,TypeError):raise ConfigFormatError('JSON_INVALID') from None
    if not isinstance(v,dict):raise ConfigFormatError('JSON_OBJECT_REQUIRED')
    required=('db_host','db_name','db_user','db_password','seed')
    for k in required:
        if k not in v:raise ConfigFormatError('MISSING_'+k.upper())
        if not isinstance(v[k],str):raise ConfigFormatError('TYPE_'+k.upper())
    if set(v)!=set(required):raise ConfigFormatError('UNEXPECTED_FIELDS')
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9.-]{0,252}',v['db_host']):raise ConfigFormatError('DB_HOST_FORMAT')
    if v['db_host']!='sql205.web.pfsdns.org':raise ConfigFormatError('DB_HOST_MISMATCH')
    if v['db_name']!='pfsa_43505241_reader':raise ConfigFormatError('DB_NAME_MISMATCH')
    if v['db_user']!='pfsa_43505241':raise ConfigFormatError('DB_USER_MISMATCH')
    if not 1<=len(v['db_password'])<=512 or v['db_password'] in {'你的vPanel密码','替换为你的vPanel密码','你的数据库密码'}:raise ConfigFormatError('DB_PASSWORD_MISSING_OR_PLACEHOLDER')
    if not re.fullmatch(r'[a-f0-9]{64}',v['seed']):raise ConfigFormatError('SEED_NOT_64_LOWERCASE_HEX')
    if len(set(v['seed']))<8:raise ConfigFormatError('SEED_INSUFFICIENT_VARIETY')
    return v

def guarded_config(raw):
    # Existing config validator derives distinct role credentials from a random seed.
    v=json.loads(raw)
    original=config(raw)
    match=re.search(rb'base64_decode\("([A-Za-z0-9+/=]+)"\)',original)
    if not match:raise ValueError('Config encoding')
    c=json.loads(base64.b64decode(match.group(1),validate=True))
    c['setup_sha256']=hashlib.sha256(v['seed'].encode()).hexdigest()
    encoded=base64.b64encode(json.dumps(c,separators=(',',':'),ensure_ascii=True).encode())
    return b"<?php\nif(!defined('AVE_READER_INTERNAL')||AVE_READER_INTERNAL!==true){http_response_code(404);exit;}\nreturn json_decode(base64_decode(\""+encoded+b'"),true,512,JSON_THROW_ON_ERROR);\n'
def main():
    files=build();lint(files)
    fixture=json.dumps({'db_host':'sql.example.invalid','db_name':'reader_test','db_user':'test','db_password':'fixture-only','seed':'ab'*32})
    lint({'config.php':guarded_config(fixture)})
    phase=os.environ.get('PHASE','verify')
    if phase=='verify':print('V44_SYNTAX_PASS',len(files));return
    if phase not in {'program','configure'}:raise ValueError('Phase')
    cfg=None
    if phase=='configure':
        if os.environ.get('PROTECTION_CONFIRMED')!='true':raise ValueError('Owner browser confirmation required')
        check_config_format(os.environ.get('AVE_READER_CONFIG_JSON',''))
        cfg=guarded_config(os.environ['AVE_READER_CONFIG_JSON'])
        print('CONFIG_FORMAT_PASS',flush=True)
    f=DiagnosticFTPS(context=ssl.create_default_context(),timeout=25)
    f.mark('connect');f.connect('ftpupload.net',21)
    try:
        f.mark('login');f.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD']);f.prot_p();f.set_pasv(True)
        f.mark('root');f.cwd(REMOTE);root=f.pwd().rstrip('/')
        if not root.endswith('/'+REMOTE):raise ValueError('Wrong public root')
        f.mark('verify-core')
        for p,b in program().items():
            if p.startswith(CORE+'/'):
                f.cwd(root+'/'+CORE)
                if f.pwd().rstrip('/')!=root+'/'+CORE:raise ValueError('Wrong protected directory')
                if get(f,p.split('/')[1])!=b:raise ValueError('Core integrity: '+p)
        print('PROTECTED_CORE_READBACK_PASS',flush=True)
        f.cwd(root)
        for n,b in files.items():
            if n in names(f):
                if get(f,n)!=b:raise ValueError('Existing file differs: '+n)
            elif phase=='configure':raise ValueError('Program not deployed: '+n)
        if phase=='program':
            for n,b in files.items():
                f.mark('upload:'+n);put(f,n,b);print('PROGRAM_READBACK_PASS',n,flush=True)
        else:
            f.mark('protected-config')
            f.cwd(root+'/'+CORE)
            if f.pwd().rstrip('/')!=root+'/'+CORE or get(f,'.htaccess')!=DENY:raise ValueError('Protection changed')
            put(f,'config.php',cfg)
            print('GUARDED_CONFIGURATION_READBACK_PASS',flush=True)
    finally:
        try:f.quit()
        except Exception:f.close()
if __name__=='__main__':
    try:main()
    except ConfigFormatError as e:
        print('CONFIG_FORMAT_FAIL',str(e),flush=True)
        raise SystemExit(1)
    except Exception as e:
        code=re.match(r'^[1-5][0-9]{2}',str(e)) if isinstance(e,ftplib.error_perm) else None
        print('V44_STOPPED',type(e).__name__,'ftp_code='+code.group() if code else '',flush=True)
        raise SystemExit(1)
