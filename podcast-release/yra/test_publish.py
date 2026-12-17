#!/usr/bin/env python3
"""Offline fixtures only; no network credentials or real provider traffic."""
import unittest
import ast
import pathlib
from publish import FINAL, HOST, ROOT, Stop, gate, payload, inspect, public_readback

class Desk:
    def __init__(self):
        self.kinds={'.well-known':'dir'}
        self.calls=[]
        self.mlsd_extra=[]
        self.list_extra=[]
        self.path=ROOT
        self.path_after_mlsd=ROOT
        self.dirs=0
    def cwd(self, root):
        assert root == ROOT
        self.dirs += 1
    def pwd(self):
        return self.path
    def retrlines(self, cmd, cb):
        self.calls.append(cmd)
        if cmd=='MLSD':
            cb('modify=20261217100100;TYPE=cdir; .')
            cb('type=pdir; ..')
            cb('type=cdir; '+ROOT)
            cb('type=pdir; /'+HOST)
            cb('type=cdir; htdocs')
            for n,k in self.kinds.items():
                typ='OS.unix=slink:/fixture/never-read' if k=='link' else k
                cb(f'modify=20261217100000;type={typ};perm=el;UNIX.mode=0755; '+n)
            for line in self.mlsd_extra:
                cb(line)
            self.path = self.path_after_mlsd
        elif cmd=='LIST -a':
            cb('total 0')
            cb('drwxr-xr-x 2 synthetic synthetic 0 Dec 17 10:10 .')
            cb('drwxr-xr-x 2 synthetic synthetic 0 Dec 17 10:10 ..')
            for n,k in self.kinds.items():
                name=n+' -> /fixture/never-read' if k=='link' else n
                cb({'dir':'d','file':'-','link':'l'}.get(k,'?')+'rwxr-xr-x 2 synthetic synthetic 0 Dec 17 10:10 '+name)
            for line in self.list_extra:
                cb(line)
        else:
            raise AssertionError('unexpected command')

def env():
    return {'GITHUB_ACTIONS':'true','GITHUB_REPOSITORY':'initial2024/avenqir-site',
            'GITHUB_ACTOR':'initial2024','GITHUB_TRIGGERING_ACTOR':'initial2024',
            'GITHUB_REF':'refs/heads/main','GITHUB_EVENT_NAME':'workflow_dispatch',
            'GITHUB_RUN_ATTEMPT':'1','YRA_ACTION':'inspect',
            'GITHUB_WORKFLOW_REF':'initial2024/avenqir-site/.github/workflows/ave-yra.yml@refs/heads/main'}

class Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data=payload()
    def test_owner_guard(self):
        self.assertEqual(gate({}),'verify')
        self.assertEqual(gate(env()),'inspect')
        self.assertEqual(gate({'YRA_ACTION':'public-readback'}),'public-readback')
        for k in env():
            with self.subTest(key=k):
                with self.assertRaises(Stop):
                    gate({**env(),k:'wrong'})
        for flag in ['true','TRUE','yes','1','unknown']:
            with self.assertRaises(Stop):
                gate({**env(),'AVENQIR_DEPLOY_PAUSED':flag})
    def assert_scan(self, desk, labels):
        value=inspect(desk)
        self.assertEqual(desk.dirs,1)
        self.assertEqual(desk.calls,['MLSD','LIST -a'])
        self.assertTrue(value.startswith('INVENTORY_V2 MLSD_AND_LIST_A_AGREE '))
        self.assertTrue(value.endswith(' READ_ONLY'))
        got={k for k,v in (word.split('=') for word in value.split()[2:-1]) if v=='1'}
        self.assertEqual(got,set(labels))
        return value
    def test_empty_and_acme_only(self):
        self.assert_scan(Desk(),{'WELL_KNOWN'})
        d=Desk();d.kinds={}
        self.assert_scan(d,set())
    def test_preserves_root_page_and_config(self):
        d=Desk();d.kinds.update({'index.html':'file','default':'file','.htaccess':'file',
            'podcast':'dir','assets':'dir'})
        value=self.assert_scan(d,{'WELL_KNOWN','INDEX_HTML','OTHER_INDEX_OR_DEFAULT','HTACCESS','PODCAST_PATH','OTHER_CONTENT'})
        self.assertNotIn('assets',value)
    def test_unfamiliar_content_is_not_mistaken_for_write_authority(self):
        for name in ('my login notes.txt','a:b-c_0','研究稿--拟定.csv','.env','invoice_0000000.xlsx','sample.txt -> old'):
            d=Desk();d.kinds[name]='file'
            with self.subTest(name=name):
                value=self.assert_scan(d,{'WELL_KNOWN','OTHER_CONTENT'})
                self.assertNotIn(name,value)
                self.assertNotIn('ALLOW',value)
    def test_default_case_and_types(self):
        d=Desk()
        d.kinds.update({'INDEX.HTML':'file','PODCAST':'file','INDEX.PHP':'dir','.htaccess':'link'})
        self.assert_scan(d,{'WELL_KNOWN','OTHER_INDEX_OR_DEFAULT','PODCAST_PATH','HTACCESS','SYMLINKS','NONREGULAR_MARKER'})
        d=Desk()
        d.kinds.update({'index.html':'link','.well-known':'file','file.txt':'link'})
        self.assert_scan(d,{'WELL_KNOWN','INDEX_HTML','SYMLINKS','OTHER_CONTENT','NONREGULAR_MARKER'})
    def test_two_views_required(self):
        fixtures = [
            (['type=file; synthetic-M'], []),
            ([], ['-rw-r--r-- 1 a b 0 Dec 17 10:10 synthetic-L']),
            (['type=file; synthetic-M'], ['-rw-r--r-- 1 a b 0 Dec 17 10:10 synthetic-L']),
            (['type=dir; same-name'], ['-rw-r--r-- 1 a b 0 Dec 17 10:10 same-name']),
        ]
        for one,two in fixtures:
            d=Desk()
            d.mlsd_extra=one;d.list_extra=two
            with self.subTest(one=one,two=two):
                with self.assertRaisesRegex(Stop,r'^INCONSISTENT_LISTS$'):
                    inspect(d)
                self.assertEqual(d.calls,['MLSD','LIST -a'])
    def test_malformed_input_does_not_skip_second_view(self):
        fixtures = [
            (['type=file; ../not-the-root'], []),
            (['type=file;  leading-space'], []),
            (['type=file; tab\tin-name'], []),
            (['type=file; null\x00in-name'], []),
            (['type=file; control\x1b[1A'], []),
            (['type=file; bad\\name'], []),
            (['type=file; .well-known'], []),
            (['type=file;type=dir; ambiguous'], []),
            (['type=OS.unix=socket; unsupported'], []),
            (['type=file nofence'], []),
            (['type=cdir; one\x1bname'], []),
            (['TYPE=dir; dotdot','TYPE=file; ..'], []),
            (['type=file; first','type=file; first'], []),
            ([], ['bad-parsing /root/password']),
            ([], ['-rw-r--r-- 1 a b 0 Dec 17 10:10 .well-known']),
            ([], ['crw-r--r-- 1 a b 0 Dec 17 10:10 unsupported']),
            ([], ['lrw-r--r-- 1 a b 0 Dec 17 10:10 x -> y -> z']),
        ]
        for left,right in fixtures:
            d=Desk();d.mlsd_extra=left;d.list_extra=right
            with self.subTest(case=(left,right)):
                with self.assertRaisesRegex(Stop,r'^UNSAFE_LIST_FORMAT$'):
                    inspect(d)
                self.assertEqual(d.calls,['MLSD','LIST -a'])
    def test_bounded_inventory(self):
        d=Desk()
        d.kinds={f'unique-fragment-{i}':'file' for i in range(4100)}
        with self.assertRaisesRegex(Stop,r'^UNSAFE_LIST_FORMAT$'):
            inspect(d)
        self.assertEqual(d.calls,['MLSD','LIST -a'])
    def test_exact_pwd(self):
        for path in ['/',ROOT+'/',ROOT+'/..','/x'+ROOT,'/avenqir.bg5.net/htdocs','/practice-ave.claua.de/htdocs']:
            d=Desk()
            d.path=path
            with self.assertRaisesRegex(Stop,r'^WRONG_DIRECTORY$'):
                inspect(d)
            self.assertEqual(d.calls,[])
            shifted=Desk()
            shifted.path_after_mlsd=path
            with self.assertRaisesRegex(Stop,r'^WRONG_DIRECTORY$'):
                inspect(shifted)
            self.assertEqual(shifted.calls,['MLSD'])
    def test_write_actions_unavailable(self):
        for action in ['create','upload','modify','publish','delete','rename','rollback']:
            with self.assertRaises(Stop):gate({**env(),'YRA_ACTION':action})
        tree=ast.parse((pathlib.Path(__file__).resolve().parent/'publish.py').read_text())
        names={x.attr for x in ast.walk(tree) if isinstance(x,ast.Attribute)}
        self.assertFalse(names.intersection({'rename','delete','storbinary','storlines','rmd','mkd','retrbinary','sendcmd','voidcmd','nlst','mlsd','site','chmod'}))
    def web(self,status=200,ctype='text/html; charset=utf-8',encoding='identity',body=None):
        test=self
        class Request:
            def __init__(self,host,timeout,context):
                test.assertEqual(host,HOST)
                test.assertTrue(context.check_hostname)
                self.status=status
                self.closed=False
            def request(self,method,path,headers):
                test.assertEqual((method,path),('GET','/'))
                test.assertEqual(set(headers),{'Accept-Encoding','Cache-Control'})
            def getresponse(self):return self
            def getheader(self,name,default):return {'Content-Type':ctype,'Content-Encoding':encoding}.get(name,default)
            def read(self,n):return (test.data if body is None else body)[:n]
            def close(self):self.closed=True
        return public_readback(self.data,Request)
    def test_public_hash(self):
        self.assertEqual(self.web(),'PUBLIC_HTTPS_SHA256_OK')
    def test_block_redirect_status(self):
        for status in (301,302,303,307,308,403,404,500,503):
            with self.assertRaises(Stop):self.web(status=status)
    def test_reject_bot_gate_or_truncated_body(self):
        for body in (b'<script src="aes.js"></script>',self.data[:-1],self.data+b'x',b''):
            with self.assertRaises(Stop):self.web(body=body)
        with self.assertRaises(Stop):self.web(ctype='text/plain')
        with self.assertRaises(Stop):self.web(encoding='gzip')

if __name__=='__main__':
    unittest.main()
