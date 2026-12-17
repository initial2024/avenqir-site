#!/usr/bin/env python3
"""Noviq-only preflight: no redirect install, config download, or DNS writes."""
import argparse
import ftplib
import hashlib
import os
from pathlib import Path
import ssl

from publish import Listing, Stop, check
from redirects.check import (ACME, NONROOT, QUERY, guard_result, request, root_result)

SOURCE='noviq.wwxx.uk'
EXPECTED_ROOT='/noviq.wwxx.uk/htdocs'
TARGET='https://yra.typical.kk5.uk/'
FRAGMENT_SHA='57e9e5f72c1a903fe6bfdb2d39615e1ed8c2bb690ef70a72957d24798815acd2'
WORKFLOW='initial2024/avenqir-site/.github/workflows/ave-noviq-preflight.yml@refs/heads/main'

def validate_fragment():
    p=Path(__file__).resolve().parent/'redirects'/f'{SOURCE}.conf'
    check(not p.is_symlink() and p.is_file() and not p.parent.is_symlink(),'FRAGMENT_LOCATION')
    check(hashlib.sha256(p.read_bytes()).hexdigest()==FRAGMENT_SHA,'FRAGMENT_MISMATCH')

def owner_guard(env):
    expected={'GITHUB_ACTIONS':'true','GITHUB_REPOSITORY':'initial2024/avenqir-site',
              'GITHUB_ACTOR':'initial2024','GITHUB_TRIGGERING_ACTOR':'initial2024',
              'GITHUB_REF':'refs/heads/main','GITHUB_EVENT_NAME':'workflow_dispatch',
              'GITHUB_WORKFLOW_REF':WORKFLOW,'GITHUB_RUN_ATTEMPT':'1'}
    check(all(env.get(k)==v for k,v in expected.items()),'OWNER_GATE')
    check(env.get('AVENQIR_DEPLOY_PAUSED','').strip().lower() in ('','false'),'PAUSED')

def safe_pwd(f):
    check(f.pwd()==EXPECTED_ROOT,'SOURCE_ROOT_MISMATCH')

def inspect_source(f):
    # A successful exact CWD establishes an account path, not public routing.
    # Never list its parent or any other website; names stay in memory.
    f.cwd(EXPECTED_ROOT)
    safe_pwd(f)
    ml, ls=Listing(), Listing()
    f.retrlines('MLSD',ml.mlsd_line)
    safe_pwd(f)
    f.retrlines('LIST -a',ls.list_a_line)
    safe_pwd(f)
    check(not ml.invalid and not ls.invalid,'UNSAFE_LIST_FORMAT')
    check(ml.entries==ls.entries,'INCONSISTENT_LISTS')
    entries=ls.entries
    names={n.casefold() for n in entries}
    exact=entries.get('.htaccess')
    alias=any(n.casefold()=='.htaccess' and n!='.htaccess' for n in entries)
    flags=dict(HTACCESS_PRESENT=int(exact is not None),HTACCESS_CASE_ALIAS=int(alias),
               HTACCESS_REGULAR=int(exact=='file'),
               DEFAULT_CANDIDATE=int(any(n.startswith(('index.','index2.','default.','home.')) or n in
                                         ('index','index2','default','home') for n in names)),
               WELL_KNOWN=int('.well-known' in names),SYMLINKS=int('link' in entries.values()))
    if exact is not None or alias:
        guard='EXISTING_CONFIG_DO_NOT_CREATE'
    elif flags['SYMLINKS']:
        guard='NONREGULAR_ROOT_DO_NOT_CREATE'
    else:
        guard='ABSENCE_OBSERVED_NOT_WRITE_AUTHORIZATION'
    return 'SOURCE_ACCOUNT_ROOT_CONFIRMED MLSD_AND_LIST_A_AGREE '+' '.join(f'{k}={v}' for k,v in flags.items())+' '+guard

def public_source(probe=request):
    root=probe(SOURCE,'GET','/')
    transport='TLS_VALIDATED_HTTP_RESPONSE' if root[0]=='RESPONSE' else root[0]
    result=root_result(root,TARGET)
    if root[0]=='RESPONSE' and root[1] in (200,404):
        result='HTTPS_200_NO_EXACT_REDIRECT' if root[1]==200 else 'HTTPS_404_NO_EXACT_REDIRECT'
    query_probe=probe(SOURCE,'GET',QUERY)
    head_probe=probe(SOURCE,'HEAD','/')
    query=root_result(query_probe,TARGET)
    head=root_result(head_probe,TARGET)
    nonroot=guard_result(probe(SOURCE,'GET',NONROOT),TARGET)
    acme=guard_result(probe(SOURCE,'GET',ACME),TARGET)
    if result==query==head=='EXACT_302' and nonroot==acme=='NO_TARGET_REDIRECT':
        plan='NOVIQ_PUBLIC_REDIRECT_VERIFIED_DO_NOT_INSTALL_AGAIN'
    elif (transport=='TLS_VALIDATED_HTTP_RESPONSE' and result in ('HTTPS_200_NO_EXACT_REDIRECT','HTTPS_404_NO_EXACT_REDIRECT')
          and all(p[0]=='RESPONSE' and p[1] in (200,404) for p in (query_probe,head_probe))
          and nonroot==acme=='NO_TARGET_REDIRECT'):
        plan='PUBLIC_HTTPS_REACHABLE_BINDING_UNPROVEN'
    else:
        plan='PUBLIC_SOURCE_AMBIGUOUS_DO_NOT_WRITE'
    return f'{transport} HTTPS_ROOT={result} QUERY={query} HEAD={head} NONROOT={nonroot} ACME={acme} {plan}'

def main():
    p=argparse.ArgumentParser()
    p.add_argument('mode',nargs='?',choices=('verify','public-preflight','inspect-noviq'),default='verify')
    mode=p.parse_args().mode
    validate_fragment()
    if mode=='verify':
        print('NOVIQ_CONFIG_FRAGMENT_OK',FRAGMENT_SHA)
        return 0
    if mode=='public-preflight':
        print('NOVIQ_PUBLIC',public_source())
        return 0
    owner_guard(os.environ)
    f=ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=25)
    try:
        f.connect('ftpupload.net',21)
        f.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD'])
        f.prot_p()
        f.set_pasv(True)
        print('NOVIQ',inspect_source(f))
    finally:
        f.close()
    return 0

if __name__=='__main__':
    try:
        raise SystemExit(main())
    except Stop as err:
        print('NOVIQ_STOP',err)
        raise SystemExit(2) from None
    except Exception:
        print('NOVIQ_STOP SOURCE_INSPECTION_UNAVAILABLE')
        raise SystemExit(3) from None
