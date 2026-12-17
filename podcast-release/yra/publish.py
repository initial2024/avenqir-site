#!/usr/bin/env python3
"""YRA: offline verification, public HTTPS readback, or read-only signed-in FTPS inspection."""
import base64
import ftplib
import hashlib
import http.client
import os
from pathlib import Path
import re
import ssl
import subprocess
import sys

HERE = Path(__file__).resolve().parent
HOST = 'yra.typical.kk5.uk'
ROOT = '/' + HOST + '/htdocs'
EXPECTED = '2b022f8cca86e354a03ab6f599185c4dcffc4570516833bb47026a05c67ae0ef'
FINAL = 'index.html'

class Stop(Exception):
    pass

def check(test, reason):
    if not test:
        raise Stop(reason)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def payload():
    directory = HERE / 'www'
    page = directory / FINAL
    check(not directory.is_symlink() and not page.is_symlink(), 'LOCAL_LINK')
    check(list(directory.iterdir()) == [page] and page.is_file(), 'LOCAL_CONTENT')
    data = page.read_bytes()
    check(sha(data) == EXPECTED, 'PAGE_DIGEST')
    for tag in (b'style', b'script'):
        parts = re.findall(b'<' + tag + b'>(.*?)</' + tag + b'>', data, re.S)
        check(len(parts) == 1, 'PAGE_STRUCTURE')
        digest = base64.b64encode(hashlib.sha256(parts[0]).digest())
        check(b"'sha256-" + digest + b"'" in data, 'CSP_MISMATCH')
    subprocess.run(['node', '--check', '-'], input=parts[0], timeout=20, check=True)
    return data

def gate(env):
    mode = env.get('YRA_ACTION', 'verify')
    check(mode in ('verify','inspect','public-readback'), 'UNKNOWN_ACTION')
    if mode == 'inspect':
        required = {'GITHUB_ACTIONS':'true', 'GITHUB_REPOSITORY':'initial2024/avenqir-site',
                    'GITHUB_ACTOR':'initial2024', 'GITHUB_TRIGGERING_ACTOR':'initial2024',
                    'GITHUB_REF':'refs/heads/main', 'GITHUB_EVENT_NAME':'workflow_dispatch',
                    'GITHUB_WORKFLOW_REF':'initial2024/avenqir-site/.github/workflows/ave-yra.yml@refs/heads/main',
                    'GITHUB_RUN_ATTEMPT':'1'}
        check(all(env.get(k)==v for k,v in required.items()), 'OWNER_GATE')
        check(env.get('AVENQIR_DEPLOY_PAUSED','').strip().lower() in ('','false'), 'PAUSED')
    return mode

def confirm_root(f):
    check(f.pwd() == ROOT, 'WRONG_DIRECTORY')

def inventory(f):
    # Requiring both views is deliberate. No NLST downgrade or unexpected-name logging.
    confirm_root(f)
    seen={}
    for name, facts in f.mlsd():
        typ=facts.get('type','').lower()
        if (name,typ) in {('.','cdir'),('..','pdir'),('.','dir'),('..','dir')}:
            continue
        check(name not in seen and '/' not in name, 'AMBIGUOUS_LIST')
        if name=='.well-known':
            check(typ=='dir', 'UNEXPECTED_TYPE')
        elif name == FINAL:
            check(typ=='file', 'UNEXPECTED_TYPE')
        else:
            check(False, 'EXISTING_ENTRY' if name.lower().startswith(('index.','default.')) else 'OTHER_CONTENT')
        seen[name]=typ
    wide=set()
    def entry(line):
        if re.fullmatch(r'total\s+[0-9]+',line):
            return
        parts=line.split(None,8)
        check(len(parts)==9 and parts[0][:1] in ('d','-'), 'UNSAFE_LIST_A')
        name=parts[-1]
        if name in ('.','..') and parts[0][0]=='d':
            return
        check(name not in wide and name in seen and parts[0][0]==('d' if seen[name]=='dir' else '-'), 'UNEXPECTED_HIDDEN_OR_CHANGED')
        wide.add(name)
    f.retrlines('LIST -a', entry)
    check(wide==set(seen), 'INCONSISTENT_LISTS')
    confirm_root(f)
    return wide

def inspect(f):
    f.cwd(ROOT)
    contents = inventory(f)
    if FINAL in contents:
        # Do not read existing website files using account privileges.
        return 'EXISTING_INDEX_REQUIRES_REVIEW'
    return 'NO_INDEX_DETECTED_NOT_WRITE_AUTHORIZATION'

def public_readback(data, connection=http.client.HTTPSConnection):
    # New unauthenticated connection; no redirect following, no cookie or challenge handling.
    check(sha(data) == EXPECTED, 'UNREVIEWED_INPUT')
    c=connection(HOST,timeout=15,context=ssl.create_default_context())
    try:
        c.request('GET','/',headers={'Accept-Encoding':'identity','Cache-Control':'no-cache'})
        r=c.getresponse()
        check(r.status==200, 'PUBLIC_HTTPS_STATUS')
        check(r.getheader('Content-Type','').split(';')[0].strip().lower()=='text/html', 'PUBLIC_MIME_TYPE')
        check(r.getheader('Content-Encoding','identity').lower()=='identity', 'PUBLIC_ENCODING')
        check(r.read(len(data)+1)==data, 'PUBLIC_BYTES_OR_GATE_DIFFER')
        return 'PUBLIC_HTTPS_SHA256_OK'
    finally:
        c.close()

def main():
    data=payload()
    phase=gate(os.environ)
    if phase=='verify':
        print('YRA_OFFLINE_VERIFIED',EXPECTED)
        return
    if phase=='public-readback':
        print('YRA',public_readback(data),EXPECTED)
        return
    f=ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=25)
    try:
        f.connect('ftpupload.net',21)
        f.login(os.environ['FTPS_USERNAME'],os.environ['FTPS_PASSWORD'])
        f.prot_p()
        f.set_pasv(True)
        result=inspect(f)
        print('YRA',result,EXPECTED)
    finally:
        f.close()

if __name__ == '__main__':
    try:
        main()
    except Stop as exc:
        print('YRA_STOP',exc)
        sys.exit(2)
    except Exception as exc:
        print('YRA_STOP',type(exc).__name__)
        sys.exit(3)
