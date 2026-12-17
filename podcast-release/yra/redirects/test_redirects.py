#!/usr/bin/env python3
"""Synthetic redirect checks: these tests do not access the network."""
import contextlib
import http.client
import io
from pathlib import Path
import ssl
import tempfile
import unittest

from check import (ACME, HERE, NONROOT, QUERY, ROUTES, guard_result,
                   inspect_public, request, root_result, verify_configs)

class Tests(unittest.TestCase):
    def test_known_fragment_digests(self):
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertTrue(verify_configs())
            with tempfile.TemporaryDirectory() as d:
                p=Path(d)
                for _,source,_,_ in ROUTES:
                    name=source+'.conf'
                    (p/name).write_bytes((HERE/name).read_bytes())
                self.assertTrue(verify_configs(p))
                (p/(ROUTES[0][1]+'.conf')).write_text('unexpected')
                self.assertFalse(verify_configs(p))

    def test_exact_root_location(self):
        for _,source,target,_ in ROUTES:
            with self.subTest(source=source):
                self.assertEqual(root_result(('RESPONSE',302,target),target),'EXACT_302')
                self.assertEqual(root_result(('RESPONSE',301,target),target),'WRONG_STATUS')
                for different in ('http://'+target[8:], target[:-1], target+'?private=fake',
                                  target+'anything', target+'#anything', '//'+target[8:]):
                    self.assertEqual(root_result(('RESPONSE',302,different),target),'WRONG_LOCATION')
                self.assertEqual(root_result(('RESPONSE',503,''),target),'SERVER_ERROR')

    def test_http_can_canonicalize_source_only(self):
        for _,source,target,_ in ROUTES:
            canonical='https://'+source+'/'
            for code in (301,302,307,308):
                self.assertEqual(root_result(('RESPONSE',code,canonical),target,canonical),'SOURCE_HTTPS')
                self.assertNotEqual(root_result(('RESPONSE',code,canonical+'bad'),target,canonical),'SOURCE_HTTPS')
                self.assertNotEqual(root_result(('RESPONSE',code,'https://evil.test/'),target,canonical),'SOURCE_HTTPS')
            self.assertEqual(root_result(('RESPONSE',302,target),target,canonical),'EXACT_302')

    def test_nonroot_and_acme_are_guard_probes(self):
        t=ROUTES[0][2]
        for status in (200,204,401,403,404):
            self.assertEqual(guard_result(('RESPONSE',status,''),t),'NO_TARGET_REDIRECT')
        for alternate in (t, t+'keep', 'http://claua.de/other', 'https://CLAUA.DE./', '//claua.de/'):
            self.assertEqual(guard_result(('RESPONSE',302,alternate),t),'UNEXPECTED_TARGET_REDIRECT')
        for loc in ('', '//', '///example.test/', '\t/foo', r'https:\claua.de\\', 'javascript:void(0)', 'http://[bad'):
            self.assertEqual(guard_result(('RESPONSE',301,loc),t),'AMBIGUOUS_LOCATION')
        self.assertEqual(guard_result(('RESPONSE',302,'/original-local'),t),'NO_TARGET_REDIRECT')
        self.assertEqual(guard_result(('RESPONSE',503,''),t),'INCONCLUSIVE')

    def test_https_context_fixed_root_and_no_follow_or_body(self):
        source=ROUTES[0][1]
        trace=[]
        class Fake:
            def __init__(self,host,timeout,context):
                self.status=302
                trace.append(('connection',host,timeout,context.check_hostname,context.verify_mode))
            def request(self,method,path,headers):
                trace.append(('request', method,path,headers))
            def getresponse(self):
                return self
            def getheaders(self):
                return [('Location', 'https://different.example/never-follow'), ('Set-Cookie', 'secret=fake')]
            def read(self,n=-1):
                raise AssertionError('must not read body')
            def close(self):
                trace.append(('close',))
        self.assertEqual(request(source,'GET',QUERY,https=Fake),
                         ('RESPONSE',302,'https://different.example/never-follow'))
        self.assertEqual(trace,[('connection',source,8,True,ssl.CERT_REQUIRED),
                                ('request','GET',QUERY,{'Cache-Control':'no-cache'}),('close',)])

    def test_nonpublic_targets_or_other_paths_cannot_be_passed(self):
        def must_not_connect(*_,**__): raise AssertionError('unexpected connection')
        for host,method,path in (('localhost','GET','/'),('claua.de','GET','/'),
                                 (ROUTES[0][1],'POST','/'),(ROUTES[0][1],'GET','/admin/')):
            self.assertEqual(request(host,method,path,https=must_not_connect),('OUT_OF_SCOPE',0,''))

    def test_multiple_headers_are_not_collapsed(self):
        class Fake:
            def __init__(self,host,timeout): self.status=302
            def request(self,method,path,headers): pass
            def getresponse(self): return self
            def getheaders(self): return [('Location','https://one.test/'),('location','https://two.test/')]
            def close(self): pass
        self.assertEqual(request(ROUTES[0][1],'GET','/',tls=False,plain_http=Fake),('MULTIPLE_LOCATION',0,''))

    def test_ssl_and_network_errors_are_fixed_codes(self):
        for exc,label in ((ssl.SSLError('secret'),'TLS_ERROR'),(TimeoutError('secret'),'TIMEOUT'),
                          (ConnectionError('secret'),'UNREACHABLE'),(http.client.BadStatusLine('secret'),'UNREACHABLE')):
            def fake(*_,**__): raise exc
            self.assertEqual(request(ROUTES[0][1],'GET','/',https=fake),(label,0,''))

    def test_public_yes_and_no_with_redaction(self):
        mapping={r[1]:r[2] for r in ROUTES}
        calls=[]
        def synth(host,method,path,tls=True):
            calls.append((host,method,path,tls))
            if path == '/' and not tls:
                return ('RESPONSE',301,'https://'+host+'/')
            if path in ('/',QUERY):
                return ('RESPONSE',302,mapping[host])
            return ('RESPONSE',404,'')
        with contextlib.redirect_stdout(io.StringIO()) as out:
            self.assertTrue(inspect_public(synth))
        self.assertEqual(len(calls),12)
        self.assertEqual(set(host for host,_,_,_ in calls),set(mapping))
        self.assertEqual({p for _,_,p,_ in calls},{'/',QUERY,NONROOT,ACME})
        self.assertLess(out.getvalue().find('TYPICAL'),out.getvalue().find('NOVIQ'))
        def leak(host,method,path,tls=True):
            return ('RESPONSE',302,'https://revealing.example/sensitive-test-result')
        with contextlib.redirect_stdout(io.StringIO()) as out:
            self.assertFalse(inspect_public(leak))
        self.assertNotIn('revealing',out.getvalue())
        self.assertNotIn('sensitive-test-result',out.getvalue())

if __name__=='__main__':
    unittest.main()
