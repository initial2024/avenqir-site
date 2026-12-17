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

MAX_ENTRIES = 4096
SAFE_MODES = {'d': 'dir', '-': 'file', 'l': 'link'}

class Listing:
    """Keep names only in memory, on a single exact root. Never print them."""
    def __init__(self):
        self.entries = {}
        self.invalid = False
        self.lines = 0

    def record(self, name, kind):
        if (not name or name != name.strip() or len(name) > 1024 or
                '/' in name or '\\' in name or
                any(ord(c) < 32 or 127 <= ord(c) <= 159 for c in name) or
                name in self.entries or len(self.entries) >= MAX_ENTRIES):
            self.invalid = True
            return
        self.entries[name] = kind

    def new_line(self):
        self.lines += 1
        if self.lines > MAX_ENTRIES + 4:
            self.invalid = True
            return False
        return True

    def mlsd_line(self, line):
        if not self.new_line():
            return
        facts, sep, name = line.partition(' ')
        if not sep or not facts.endswith(';'):
            self.invalid = True
            return
        fields = {}
        for part in facts[:-1].split(';'):
            key, eq, value = part.partition('=')
            key = key.lower()
            if not eq or not re.fullmatch(r'[a-z0-9._-]+', key) or not value or key in fields:
                self.invalid = True
                return
            fields[key] = value
        kind = fields.get('type','').lower()
        if kind in ('cdir','pdir'):
            # RFC 3659 permits relative or absolute aliases for these
            # metadata records. Neither list nor follow the named directory.
            if not name or any(ord(c) < 32 or 127 <= ord(c) <= 159 for c in name):
                self.invalid = True
            return
        if kind == 'dir' and name in ('.','..'):
            return
        if kind in ('os.unix=slink', 'os.unix=symlink') or kind.startswith(('os.unix=slink:', 'os.unix=symlink:')):
            kind = 'link'
        if name in ('.','..') or kind not in SAFE_MODES.values():
            self.invalid = True
            return
        self.record(name, kind)

    def list_a_line(self, line):
        if not self.new_line():
            return
        if re.fullmatch(r'total\s+[0-9]+', line):
            return
        # Unix LIST -a. Consume the single delimiter BEFORE the filename, so an
        # unusual leading space is rejected consistently rather than aliased.
        match = re.fullmatch(r'([-dl])[rwxStTs-]{9}[+.@]?\s+\d+\s+\S+\s+\S+\s+\d+\s+\S+\s+\d+\s+\S+[ \t](.*)', line)
        if not match:
            self.invalid = True
            return
        kind = SAFE_MODES[match[1]]
        name = match[2]
        if name in ('.','..') and kind == 'dir':
            return
        if kind == 'link':
            if name.count(' -> ') != 1:
                self.invalid = True
                return
            name, _, target = name.partition(' -> ')
            if not target:
                self.invalid = True
                return
        if name in ('.','..'):
            self.invalid = True
            return
        self.record(name, kind)

def inventory(f):
    machine, wide = Listing(), Listing()
    confirm_root(f)
    f.retrlines('MLSD', machine.mlsd_line)
    confirm_root(f)
    f.retrlines('LIST -a', wide.list_a_line)
    confirm_root(f)
    check(not machine.invalid and not wide.invalid, 'UNSAFE_LIST_FORMAT')
    check(machine.entries == wide.entries, 'INCONSISTENT_LISTS')
    return machine.entries

def classify(contents):
    classes = {
        'INDEX_HTML':False, 'OTHER_INDEX_OR_DEFAULT':False, 'HTACCESS':False,
        'WELL_KNOWN':False, 'PODCAST_PATH':False, 'NONREGULAR_MARKER':False,
        'SYMLINKS':False, 'OTHER_CONTENT':False,
    }
    for name, kind in contents.items():
        folded = name.lower()
        if kind == 'link':
            classes['SYMLINKS'] = True
        if name == FINAL:
            label, normal = 'INDEX_HTML', 'file'
        elif folded in ('index', 'index2', 'default', 'home') or folded.startswith(('index.', 'index2.', 'default.', 'home.')):
            label, normal = 'OTHER_INDEX_OR_DEFAULT', 'file'
        elif folded == '.htaccess':
            label, normal = 'HTACCESS', 'file'
        elif folded == '.well-known':
            label, normal = 'WELL_KNOWN', 'dir'
        elif folded == 'podcast':
            label, normal = 'PODCAST_PATH', 'dir'
        else:
            classes['OTHER_CONTENT'] = True
            continue
        classes[label] = True
        classes['NONREGULAR_MARKER'] |= kind != normal
    return ' '.join(f'{name}={int(present)}' for name, present in classes.items())

def inspect(f):
    f.cwd(ROOT)
    # The two views can agree while unfamiliar content still exists. Agreement
    # describes immediate entry names/types only; it never grants write consent.
    return 'INVENTORY_V2 MLSD_AND_LIST_A_AGREE ' + classify(inventory(f)) + ' READ_ONLY'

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
