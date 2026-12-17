#!/usr/bin/env python3
"""Offline fixtures only; no network credentials or real provider traffic."""
import unittest
import ast
import pathlib
from publish import FINAL, HOST, ROOT, Stop, gate, payload, inspect, public_readback

class Desk:
    def __init__(self):
        self.files={}
        self.kinds={'.well-known':'dir'}
        self.calls=[]
        self.hidden=[]
        self.path=ROOT
        self.bad=''
        self.event=None
        self.lists=0
    def cwd(self,root):
        assert root==ROOT
    def pwd(self):
        return self.path
    def mlsd(self):
        self.lists+=1
        if self.event:
            self.event(self)
        return [(n,{'type':t}) for n,t in {**{k:'file' for k in self.files},**self.kinds}.items()]
    def retrlines(self,cmd,cb):
        assert cmd=='LIST -a'
        for n,t in {**{k:'file' for k in self.files},**self.kinds}.items():
            cb(('d' if t=='dir' else '-')+'rwxr-xr-x 2 app app 0 Dec 17 10:10 '+n)
        for n in self.hidden:
            cb('-rw-r--r-- 1 app app 0 Dec 17 10:10 '+n)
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
    def test_inspect_only(self):
        d=Desk()
        self.assertEqual(inspect(d),'NO_INDEX_DETECTED_NOT_WRITE_AUTHORIZATION')
        self.assertEqual(d.calls,[])
    def test_existing_page_untouched(self):
        d=Desk()
        d.files[FINAL]=b'private existing bytes are never accessed'
        self.assertEqual(inspect(d),'EXISTING_INDEX_REQUIRES_REVIEW')
        self.assertEqual(d.calls,[])
    def test_other_contents(self):
        for name in ['unknown-stage.html','index.php','.htaccess','index2.html','default.php','file.txt','site','other/htdocs']:
            d=Desk()
            d.files[name]=b'existing'
            with self.subTest(name=name):
                with self.assertRaises(Stop):
                    inspect(d)
                self.assertEqual(d.calls,[])
    def test_exact_pwd(self):
        for path in ['/',ROOT+'/',ROOT+'/..','/x'+ROOT,'/avenqir.bg5.net/htdocs','/practice-ave.claua.de/htdocs']:
            d=Desk()
            d.path=path
            with self.assertRaises(Stop):
                inspect(d)
            self.assertEqual(d.calls,[])
    def test_hidden_and_symlink(self):
        d=Desk()
        d.hidden=['.htaccess']
        with self.assertRaises(Stop):
            inspect(d)
        for name in ['.well-known',FINAL]:
            d=Desk()
            d.kinds[name]='OS.unix=slink'
            with self.assertRaises(Stop):
                inspect(d)
            self.assertEqual(d.calls,[])
    def test_write_actions_unavailable(self):
        for action in ['create','upload','modify','publish','delete','rename','rollback']:
            with self.assertRaises(Stop):gate({**env(),'YRA_ACTION':action})
        tree=ast.parse((pathlib.Path(__file__).resolve().parent/'publish.py').read_text())
        names={x.attr for x in ast.walk(tree) if isinstance(x,ast.Attribute)}
        self.assertFalse(names.intersection({'rename','delete','storbinary','storlines','rmd','mkd','retrbinary','sendcmd','voidcmd','nlst'}))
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
