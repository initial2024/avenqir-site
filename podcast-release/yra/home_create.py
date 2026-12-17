#!/usr/bin/env python3
"""Prepared candidate: one owner-controlled YRA homepage creation attempt."""
import argparse
import ftplib
import hashlib
import http.client
import io
import os
import re
import secrets
import ssl

from publish import (EXPECTED, FINAL, HOST, ROOT, Stop, check, confirm_root,
                     inventory, public_readback)
from root_audit import MAX_RULES, ROUTE_NAME, summarize, verify_plan

WORKFLOW='initial2024/avenqir-site/.github/workflows/ave-yra-home-create.yml@refs/heads/main'
REVIEW_TOKEN='YRA-ONLY-EXCLUSIVE-WINDOW-FTP-RACE-ACCEPTED'
STATIC_HINT=('DIRECTORY_INDEX=INDEX_HTML_FIRST REWRITE=0 REDIRECT=0 FALLBACK=0 '
             'HEADER=0 ACCESS=0 HANDLER=0 INDEX_OPTIONS=0 BLOCKS=0 COMPLEX_OR_OTHER=0')
# Renaming over a concurrently created target is not proven safe on AVE FTPS.
# The owner must stop every independent writer; no protocol-level guarantee.
def assert_owner(env):
    required={'GITHUB_ACTIONS':'true','GITHUB_REPOSITORY':'initial2024/avenqir-site',
              'GITHUB_ACTOR':'initial2024','GITHUB_TRIGGERING_ACTOR':'initial2024',
              'GITHUB_REF':'refs/heads/main','GITHUB_EVENT_NAME':'workflow_dispatch',
              'GITHUB_WORKFLOW_REF':WORKFLOW,'GITHUB_RUN_ATTEMPT':'1'}
    check(all(env.get(k)==v for k,v in required.items()),'OWNER_GATE')
    check(env.get('AVENQIR_DEPLOY_PAUSED','').strip().lower() in ('','false'),'PAUSED')
    sha=env.get('GITHUB_SHA','')
    check(bool(re.fullmatch(r'[0-9a-f]{40}',sha)),'COMMIT_PIN')
    check(env.get('YRA_WINDOW_ACK')==f'{REVIEW_TOKEN}:{sha}:{EXPECTED}','WINDOW_ACK_MISMATCH')

def public_preflight(connection=http.client.HTTPSConnection):
    # Fixed direct root and exact not-yet-present file, no redirect or existing body retrieval.
    for path,status in (('/',200),('/index.html',404)):
        c=None
        try:
            c=connection(HOST,timeout=15,context=ssl.create_default_context())
            c.request('GET',path,headers={'Accept-Encoding':'identity','Cache-Control':'no-cache'})
            r=c.getresponse()
            check(r.status==status,'PUBLIC_PRECONDITION')
        except Stop:
            raise
        except (OSError,http.client.HTTPException):
            raise Stop('PUBLIC_PRECONDITION') from None
        finally:
            if c is not None:
                c.close()

def assert_absent(entries):
    check(not any(name.casefold()==FINAL for name in entries),'INDEX_NAME_OCCUPIED')

def rules_fingerprint(f, entries):
    check(entries.get(ROUTE_NAME)=='file','RULES_FILE_UNCONFIRMED')
    raw=bytearray()
    def bounded(block):
        check(len(raw)+len(block)<=MAX_RULES,'RULES_TOO_LARGE')
        raw.extend(block)
    f.retrbinary('RETR '+ROUTE_NAME,bounded,blocksize=4096)
    confirm_root(f)
    try:
        check(summarize(raw)==STATIC_HINT,'RULES_REQUIRE_REVIEW')
        return hashlib.sha256(raw).digest()
    finally:
        raw.clear()

def compare_stage(f, stage, data):
    count=0
    dig=hashlib.sha256()
    def bounded(block):
        nonlocal count
        count+=len(block)
        check(count<=len(data),'STAGE_MISMATCH')
        dig.update(block)
    f.retrbinary('RETR '+stage,bounded,blocksize=4096)
    confirm_root(f)
    check(count==len(data) and dig.hexdigest()==EXPECTED,'STAGE_MISMATCH')

def run_create(f,data,mark=print,make_nonce=secrets.token_hex):
    check(hashlib.sha256(data).hexdigest()==EXPECTED,'PAGE_DIGEST')
    f.cwd(ROOT)
    before=inventory(f)
    assert_absent(before)
    old_rules=rules_fingerprint(f,before)
    check(inventory(f)==before,'SITE_CHANGED_BEFORE_STAGE')
    suffix=make_nonce(16)
    check(bool(re.fullmatch(r'[a-f0-9]{32}',suffix)),'NONCE_INVALID')
    stage='yra-home-pending-'+suffix+'.part'
    check(not any(n.casefold()==stage for n in before),'STAGE_NAME_OCCUPIED')
    staged_only=dict(before)
    staged_only[stage]='file'

    # From this point on even a failed connection can leave our staging file.
    mark('YRA_ROOT_STAGE_ATTEMPT_ORIGINALS_NOT_TARGETED')
    confirm_root(f)
    f.storbinary('STOR '+stage,io.BytesIO(data),blocksize=4096)
    mark('YRA_ROOT_STAGE_WRITTEN_FINAL_NOT_ATTEMPTED')
    check(inventory(f)==staged_only,'AFTER_STAGE_INVENTORY_AMBIGUOUS')
    compare_stage(f,stage,data)
    check(rules_fingerprint(f,staged_only)==old_rules,'RULES_CHANGED')
    immediately_before=inventory(f)
    assert_absent(immediately_before)
    check(immediately_before==staged_only,'BEFORE_CREATE_INVENTORY_AMBIGUOUS')

    # Server RNFR/RNTO might replace a competing file after the preceding
    # listing. No read-only probe can provide that atomic guarantee.
    mark('YRA_ROOT_PROMOTION_ATTEMPT_FINAL_OUTCOME_MAY_BE_UNKNOWN')
    f.rename(stage,FINAL)
    mark('YRA_ROOT_PROMOTION_REPLIED_SUCCESS_CHECKING')
    expected={**before,FINAL:'file'}
    check(inventory(f)==expected,'AFTER_CREATE_INVENTORY_AMBIGUOUS')
    check(rules_fingerprint(f,expected)==old_rules,'AFTER_CREATE_RULES_CHANGED')
    check(inventory(f)==expected,'AFTER_CREATE_INVENTORY_CHANGED')
    mark('YRA_ROOT_FINAL_PRESENT_ORIGINAL_NAMES_TYPES_AND_RULES_UNCHANGED')

def main():
    p=argparse.ArgumentParser()
    p.add_argument('mode',nargs='?',choices=('verify','create-only'),default='verify')
    args=p.parse_args()
    data=verify_plan()
    if args.mode=='verify':
        print('YRA_ROOT_CREATE_PLAN_OFFLINE',EXPECTED)
        return 0
    assert_owner(os.environ)
    try:
        public_preflight()
    except Stop:
        print('YRA_ROOT_NO_HOST_WRITE_PUBLIC_PRECONDITION')
        return 2
    f=ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=25)
    try:
        f.connect('ftpupload.net',21)
        f.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD'])
        f.prot_p()
        f.set_pasv(True)
        run_create(f,data)
    finally:
        f.close()
    # Separate unauthenticated TLS connection; no FTP or hosting gate bypass.
    result=public_readback(data)
    check(result=='PUBLIC_HTTPS_SHA256_OK','PUBLIC_READBACK_INCOMPLETE')
    print('YRA_ROOT_PUBLIC_HTTPS_BYTES_OK_BROWSER_PLAYBACK_PENDING',EXPECTED)
    return 0

if __name__=='__main__':
    try:
        raise SystemExit(main())
    except Stop as err:
        print('YRA_ROOT_STOP',err,'NO_RETRY_OR_DELETE')
        raise SystemExit(2) from None
    except Exception:
        print('YRA_ROOT_STOP SERVER_OR_TRANSPORT_AMBIGUOUS NO_RETRY_OR_DELETE')
        raise SystemExit(3) from None
