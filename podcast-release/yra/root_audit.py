#!/usr/bin/env python3
"""Restricted YRA root routing audit. No deployment or configuration write mode."""
import argparse
import ftplib
import json
import os
from pathlib import Path
import re
import shlex
import socket
import ssl
from publish import EXPECTED, ROOT, Stop, check, confirm_root, inventory, payload

PLAN = {
    'site': 'https://yra.typical.kk5.uk/',
    'directory': '/yra.typical.kk5.uk/htdocs',
    'only_candidate': 'index.html',
    'sha256': '2b022f8cca86e354a03ab6f599185c4dcffc4570516833bb47026a05c67ae0ef',
    'create_policy': 'exclusive-create-if-absent-required-not-verified',
    'existing_files': 'untouched',
    'existing_routing': 'read-only-review-no-change',
}
PLAN_PATH=Path(__file__).resolve().parent/'root-release-plan.json'
MAX_RULES=32768
ROUTE_NAME='.htaccess'
WORKFLOW='initial2024/avenqir-site/.github/workflows/ave-yra-root-audit.yml@refs/heads/main'
KNOWN={'directoryindex','directoryindexredirect','directorycheckhandler','directoryslash',
       'rewriteengine','rewriterule','rewritecond','rewritebase','redirect','redirectmatch','redirecttemp',
       'redirectpermanent','fallbackresource','errordocument','options','header','addtype','sethandler',
       'addhandler','forcetype','setenv','setenvif','unsetenv','require','allow','deny','order','satisfy',
       'authtype','authname','authuserfile','authgroupfile','authbasicprovider'}

def verify_plan():
    value=json.loads(PLAN_PATH.read_text(encoding='utf8'))
    check(value==PLAN and value['sha256']==EXPECTED and value['directory']==ROOT,'PLAN_MISMATCH')
    return payload()

def gate(env):
    expected={'GITHUB_ACTIONS':'true','GITHUB_REPOSITORY':'initial2024/avenqir-site',
              'GITHUB_ACTOR':'initial2024','GITHUB_TRIGGERING_ACTOR':'initial2024',
              'GITHUB_REF':'refs/heads/main','GITHUB_EVENT_NAME':'workflow_dispatch',
              'GITHUB_WORKFLOW_REF':WORKFLOW,'GITHUB_RUN_ATTEMPT':'1'}
    check(all(env.get(k)==v for k,v in expected.items()), 'OWNER_GATE')
    check(env.get('AVENQIR_DEPLOY_PAUSED','').strip().lower() in ('','false'),'PAUSED')

def summarize(raw):
    flags=dict(REWRITE=0,REDIRECT=0,FALLBACK=0,HEADER=0,ACCESS=0,HANDLER=0,
               INDEX_OPTIONS=0,BLOCKS=0,COMPLEX_OR_OTHER=0)
    if len(raw)>MAX_RULES:
        raise Stop('RULES_TOO_LARGE')
    try:
        lines=raw.decode('utf-8-sig').split('\n')
    except UnicodeError:
        raise Stop('RULES_ENCODING') from None
    index=[]
    for line in lines:
        line=line.removesuffix('\r').strip(' \t')
        if any(ord(c)<32 and c!='\t' or 127<=ord(c)<=159 for c in line):
            flags['COMPLEX_OR_OTHER']=1
            continue
        if not line or line.startswith('#'):
            continue
        if line.startswith('<'):
            flags['BLOCKS']=1
            continue
        if line.endswith('\\'):
            flags['COMPLEX_OR_OTHER']=1
        try:
            words=shlex.split(line,comments=False)
        except ValueError:
            flags['COMPLEX_OR_OTHER']=1
            continue
        name=words[0].lower()
        if name not in KNOWN:
            flags['COMPLEX_OR_OTHER']=1
        elif name=='directoryindex':
            index.append(words[1:])
        elif name.startswith('rewrite'):
            flags['REWRITE']=1
        elif name.startswith('redirect'):
            flags['REDIRECT']=1
        elif name in ('fallbackresource','errordocument'):
            flags['FALLBACK']=1
        elif name=='header':
            flags['HEADER']=1
        elif name.startswith('auth') or name in ('require','allow','deny','order','satisfy'):
            flags['ACCESS']=1
        elif name in ('addtype','sethandler','addhandler','forcetype'):
            flags['HANDLER']=1
        elif name in ('directoryindexredirect','directorycheckhandler','directoryslash','options'):
            flags['INDEX_OPTIONS']=1
        else:
            flags['COMPLEX_OR_OTHER']=1
    if len(index)>1 or flags['BLOCKS'] or flags['COMPLEX_OR_OTHER']:
        order='MANUAL_REVIEW'
    elif not index:
        order='NOT_DECLARED'
    else:
        values=index[0]
        if values==['disabled']:
            order='DISABLED'
        elif not values or any(not re.fullmatch(r'[a-zA-Z0-9._-]+',v) for v in values):
            order='MANUAL_REVIEW'
        elif values[0]=='index.html':
            order='INDEX_HTML_FIRST'
        elif 'index.html' in values:
            order='INDEX_HTML_LATER'
        else:
            order='INDEX_HTML_NOT_LISTED'
    return 'DIRECTORY_INDEX=' + order + ' ' + ' '.join(k+'='+str(v) for k,v in flags.items())

PHASES=frozenset({'OFFLINE_PLAN','CLIENT_INIT','CONNECT','CONTROL_TLS','CREDENTIAL_CONFIG','LOGIN',
                  'DATA_TLS','PASSIVE_CONFIG','CWD','FIRST_LIST','RETR_BINARY','POST_RETR_PWD',
                  'SECOND_LIST','PARSE'})

def at(phase, operation, *args, **kwargs):
    check(phase in PHASES, 'INTERNAL_PHASE')
    try:
        return operation(*args, **kwargs)
    except Stop:
        raise
    except Exception as error:
        # Only an allowlisted semantic bucket escapes. Never interpolate a
        # server message, exception string, pathname, certificate or value.
        if isinstance(error, ftplib.error_perm):
            reply=error.args[0] if error.args and isinstance(error.args[0],str) else ''
            prefix=reply[:3]
            reason='FTP_'+prefix if prefix in {'530','550','553'} else 'FTP_PERMANENT'
        elif isinstance(error, ftplib.error_temp):
            reason='FTP_TEMPORARY'
        elif isinstance(error, (ftplib.error_reply, ftplib.error_proto)):
            reason='FTP_PROTOCOL'
        elif isinstance(error, ssl.SSLCertVerificationError):
            reason='TLS_CERTIFICATE'
        elif isinstance(error, ssl.SSLError):
            reason='TLS_PROTOCOL'
        elif isinstance(error, socket.gaierror):
            reason='DNS'
        elif isinstance(error, TimeoutError):
            reason='TIMEOUT'
        elif isinstance(error, EOFError):
            reason='CONNECTION_CLOSED'
        elif isinstance(error, OSError):
            reason='NETWORK_OR_IO'
        elif isinstance(error, KeyError) and phase=='CREDENTIAL_CONFIG':
            reason='CONFIGURATION_MISSING'
        else:
            reason='UNEXPECTED'
        raise Stop('AUDIT_'+phase+'_'+reason) from None

def audit(f):
    at('CWD', f.cwd, ROOT)
    before=at('FIRST_LIST', inventory, f)
    check(not any(k.casefold()=='index.html' for k in before),'INDEX_ALREADY_PRESENT')
    check(before.get(ROUTE_NAME)=='file','RULES_NOT_REGULAR_OR_MISSING')
    raw=bytearray()
    def bounded(block):
        if len(raw)+len(block)>MAX_RULES:
            raise Stop('RULES_TOO_LARGE')
        raw.extend(block)
    try:
        # retrbinary includes TYPE I. No fallback to another retrieval
        # mechanism, filename or root if it is refused.
        at('RETR_BINARY', f.retrbinary,'RETR '+ROUTE_NAME,bounded,blocksize=4096)
        at('POST_RETR_PWD', confirm_root, f)
        check(at('SECOND_LIST', inventory, f)==before,'DIRECTORY_CHANGED')
        result=at('PARSE', summarize, raw)
        return 'ROUTING_AUDIT INDEX_HTML_ABSENT=1 '+result+' APACHE_EFFECTIVE_CONFIG_UNPROVEN'
    finally:
        raw.clear()

def credentials(env):
    return env['FTPS_USERNAME'],env['FTPS_PASSWORD']

def live_audit(env, factory=ftplib.FTP_TLS):
    gate(env)
    user,password=at('CREDENTIAL_CONFIG',credentials,env)
    f=at('CLIENT_INIT',factory,context=ssl.create_default_context(),timeout=25)
    try:
        at('CONNECT',f.connect,'ftpupload.net',21)
        # FTP_TLS.login would issue AUTH itself. Calling it directly splits
        # control TLS from authentication without adding any FTP command.
        at('CONTROL_TLS', f.auth)
        at('LOGIN',f.login,user,password)
        at('DATA_TLS',f.prot_p)
        at('PASSIVE_CONFIG',f.set_pasv,True)
        return audit(f)
    finally:
        try:
            f.close()
        except Exception:
            # Closing cannot retract a result or obscure its fixed failure.
            pass

def main():
    args=argparse.ArgumentParser()
    args.add_argument('mode',nargs='?',choices=('verify','audit-existing-routing'),default='verify')
    mode=args.parse_args().mode
    at('OFFLINE_PLAN',verify_plan)
    if mode=='verify':
        print('YRA_ROOT_PLAN VERIFIED_NO_WRITE_MODE',EXPECTED)
        return 0
    print('YRA_ROOT',live_audit(os.environ))
    return 0

if __name__=='__main__':
    try:
        raise SystemExit(main())
    except Stop as error:
        print('YRA_ROOT_STOP',error)
        raise SystemExit(2) from None
    except Exception:
        # Never expose names, response strings, snippets, or exception details.
        print('YRA_ROOT_STOP AUDIT_UNAVAILABLE')
        raise SystemExit(3) from None
