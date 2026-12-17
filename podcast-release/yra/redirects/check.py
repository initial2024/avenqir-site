#!/usr/bin/env python3
"""Read-only public verification of the two fixed YRA-related web redirects."""
import argparse
import hashlib
import http.client
from pathlib import Path
import ssl
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent
ROUTES = (
    ('TYPICAL', 'typical.kk5.uk', 'https://claua.de/',
     'abb0ddb095a3cfc6396577f053af9ff8ccc3706af989ed23439b3c0754164de6'),
    ('NOVIQ', 'noviq.wwxx.uk', 'https://yra.typical.kk5.uk/',
     '57e9e5f72c1a903fe6bfdb2d39615e1ed8c2bb690ef70a72957d24798815acd2'),
)
ACME = '/.well-known/acme-challenge/ave-public-redirect-check-nonexistent'
NONROOT = '/ave-public-redirect-check-nonexistent'
QUERY = '/?ave_redirect_check=synthetic'
REDIRECTS = {301, 302, 303, 307, 308}

def verify_configs(directory=HERE):
    for label, source, _, expected in ROUTES:
        path = directory / (source + '.conf')
        try:
            ok = (not directory.is_symlink() and not path.is_symlink() and path.is_file() and
                  hashlib.sha256(path.read_bytes()).hexdigest() == expected)
        except OSError:
            ok = False
        if not ok:
            print('YRA_REDIRECT_CONFIG', label, 'DIGEST_MISMATCH')
            return False
    print('YRA_REDIRECT_CONFIG BOTH_DIGESTS_OK')
    return True

def request(source, method, path, tls=True, https=http.client.HTTPSConnection,
            plain_http=http.client.HTTPConnection):
    """Only contact the fixed sources. Never follow, read body, or print headers."""
    if source not in {route[1] for route in ROUTES} or method not in ('GET','HEAD') or path not in ('/', QUERY, NONROOT, ACME):
        return ('OUT_OF_SCOPE', 0, '')
    c = None
    try:
        if tls:
            c = https(source, timeout=8, context=ssl.create_default_context())
        else:
            c = plain_http(source, timeout=8)
        c.request(method, path, headers={'Cache-Control': 'no-cache'})
        response = c.getresponse()
        locations = [v for k, v in response.getheaders() if k.lower() == 'location']
        if len(locations) > 1:
            return ('MULTIPLE_LOCATION', 0, '')
        return ('RESPONSE', response.status, locations[0] if locations else '')
    except ssl.SSLError:
        return ('TLS_ERROR', 0, '')
    except TimeoutError:
        return ('TIMEOUT', 0, '')
    except (OSError, http.client.HTTPException):
        return ('UNREACHABLE', 0, '')
    finally:
        if c is not None:
            c.close()

def root_result(probe, target, canonical=None):
    tag, status, location = probe
    if tag != 'RESPONSE':
        return tag
    if status == 302 and location == target:
        return 'EXACT_302'
    if canonical and status in (301, 302, 307, 308) and location == canonical:
        return 'SOURCE_HTTPS'
    if status >= 500:
        return 'SERVER_ERROR'
    return 'WRONG_LOCATION' if status == 302 else 'WRONG_STATUS'

def guard_result(probe, target):
    tag, status, location = probe
    if tag != 'RESPONSE':
        return tag
    if status in REDIRECTS:
        if not location or any(ord(c) < 33 or 127 <= ord(c) <= 159 or c == '\\' for c in location):
            return 'AMBIGUOUS_LOCATION'
        try:
            uri = urlsplit(location)
            candidate = uri.hostname
        except ValueError:
            return 'AMBIGUOUS_LOCATION'
        if (uri.scheme and (uri.scheme not in ('http', 'https') or not candidate) or
                location.startswith('//') and not candidate):
            return 'AMBIGUOUS_LOCATION'
        if candidate and candidate.rstrip('.') == urlsplit(target).hostname:
            return 'UNEXPECTED_TARGET_REDIRECT'
        return 'NO_TARGET_REDIRECT'
    if 200 <= status < 300 or 400 <= status < 500:
        return 'NO_TARGET_REDIRECT'
    return 'INCONCLUSIVE'

def inspect_public(probe=request):
    ready = True
    for label, source, target, _ in ROUTES:
        tests = {
            'HTTPS_GET':root_result(probe(source, 'GET', '/'), target),
            'HTTPS_QUERY':root_result(probe(source, 'GET', QUERY), target),
            'HTTPS_HEAD':root_result(probe(source, 'HEAD', '/'), target),
            'HTTP_GET':root_result(probe(source, 'GET', '/', tls=False), target, 'https://' + source + '/'),
            'NONROOT':guard_result(probe(source, 'GET', NONROOT), target),
            'ACME':guard_result(probe(source, 'GET', ACME), target),
        }
        print('YRA_REDIRECT_PUBLIC', label, ' '.join(k + '=' + v for k, v in tests.items()))
        ready &= all(tests[k] == 'EXACT_302' for k in ('HTTPS_GET','HTTPS_QUERY','HTTPS_HEAD'))
        ready &= tests['HTTP_GET'] in ('EXACT_302','SOURCE_HTTPS')
        ready &= tests['NONROOT'] == tests['ACME'] == 'NO_TARGET_REDIRECT'
    return ready

def main():
    p = argparse.ArgumentParser()
    p.add_argument('operation', nargs='?', default='verify', choices=('verify', 'public-check'))
    args = p.parse_args()
    if not verify_configs():
        return 2
    if args.operation == 'public-check':
        return 0 if inspect_public() else 3
    return 0

if __name__ == '__main__':
    raise SystemExit(main())
