#!/usr/bin/env python3
import ast
import unittest
from pathlib import Path
from publish import Stop
from test_publish import Desk, env
from noviq_preflight import (EXPECTED_ROOT, SOURCE, TARGET, WORKFLOW, inspect_source,
                             owner_guard, public_source, validate_fragment)
from redirects.check import ACME, NONROOT, QUERY

class Source(Desk):
    def __init__(self):
        super().__init__()
        self.path=self.path_after_mlsd=EXPECTED_ROOT
        self.kinds={'source-index.php':'file','.well-known':'dir','private-marker-name':'file'}
    def cwd(self,root):
        assert root==EXPECTED_ROOT
        self.dirs+=1

class Tests(unittest.TestCase):
    def test_pinned_fragment(self):
        validate_fragment()
    def test_only_owner_manual_main_first_attempt(self):
        args={**env(),'GITHUB_WORKFLOW_REF':WORKFLOW}
        owner_guard(args)
        for k in ('GITHUB_ACTOR','GITHUB_TRIGGERING_ACTOR','GITHUB_REF','GITHUB_EVENT_NAME',
                  'GITHUB_RUN_ATTEMPT','GITHUB_WORKFLOW_REF'):
            with self.subTest(key=k),self.assertRaises(Stop):
                owner_guard({**args,k:'not-authorized'})
        with self.assertRaisesRegex(Stop,r'^PAUSED$'):
            owner_guard({**args,'AVENQIR_DEPLOY_PAUSED':'yes'})
    def test_absence_is_not_a_write_approval_and_does_not_print_names(self):
        f=Source()
        result=inspect_source(f)
        self.assertEqual(f.calls,['MLSD','LIST -a'])
        self.assertNotIn('private-marker-name',result)
        self.assertIn('ABSENCE_OBSERVED_NOT_WRITE_AUTHORIZATION',result)
    def test_reject_existing_config_case_variants_or_link(self):
        for n,kind in (('.htaccess','file'),('.HTACCESS','dir'),('.htaccess','link')):
            f=Source();f.kinds[n]=kind
            result=inspect_source(f)
            self.assertIn('EXISTING_CONFIG_DO_NOT_CREATE',result)
        f=Source();f.kinds['another-entry']='link'
        self.assertIn('NONREGULAR_ROOT_DO_NOT_CREATE',inspect_source(f))
    def test_no_listing_of_wrong_site_and_never_hide_inconsistent_list(self):
        for root in ('/','/yra.typical.kk5.uk/htdocs','/typical.kk5.uk/htdocs',EXPECTED_ROOT+'/'):
            f=Source();f.path=root
            with self.assertRaisesRegex(Stop,r'^SOURCE_ROOT_MISMATCH$'):inspect_source(f)
            self.assertEqual(f.calls,[])
            f=Source();f.path_after_mlsd=root
            with self.assertRaisesRegex(Stop,r'^SOURCE_ROOT_MISMATCH$'):inspect_source(f)
            self.assertEqual(f.calls,['MLSD'])
        f=Source();f.list_extra=['-rw-r--r-- 1 synthetic synthetic 0 Dec 17 10:10 .htaccess']
        with self.assertRaisesRegex(Stop,r'^INCONSISTENT_LISTS$'):inspect_source(f)
        self.assertEqual(f.calls,['MLSD','LIST -a'])
    def test_public_tests_only_exact_source_and_preserve_acme(self):
        calls=[]
        def probe(host,method,path):
            calls.append((host,method,path))
            if path in ('/',QUERY):return ('RESPONSE',302,TARGET)
            return ('RESPONSE',404,'')
        out=public_source(probe)
        self.assertEqual(set(h for h,_,_ in calls),{SOURCE})
        self.assertEqual({p for _,_,p in calls},{'/',QUERY,NONROOT,ACME})
        self.assertIn('NOVIQ_PUBLIC_REDIRECT_VERIFIED_DO_NOT_INSTALL_AGAIN',out)
        self.assertNotIn(TARGET,out)
        self.assertIn('PUBLIC_SOURCE_AMBIGUOUS_DO_NOT_WRITE',public_source(lambda *_:('RESPONSE',302,TARGET)))
    def test_tls_readiness_cannot_prove_vhost(self):
        self.assertIn('PUBLIC_HTTPS_REACHABLE_BINDING_UNPROVEN',
                      public_source(lambda *_:('RESPONSE',200,'')))
        for reply in (('TLS_ERROR',0,''),('RESPONSE',503,''),('RESPONSE',302,'https://unknown.test/not-logged')):
            result=public_source(lambda *_:reply)
            self.assertIn('PUBLIC_SOURCE_AMBIGUOUS_DO_NOT_WRITE',result)
            self.assertNotIn('not-logged',result)
        def probe(host,method,path):
            return ('RESPONSE',200,'') if path!='/' or method!='HEAD' else ('RESPONSE',403,'')
        self.assertIn('PUBLIC_SOURCE_AMBIGUOUS_DO_NOT_WRITE',public_source(probe))
    def test_no_retrieve_or_write_ftps_methods(self):
        source=Path(__file__).with_name('noviq_preflight.py').read_text()
        calls={n.attr for n in ast.walk(ast.parse(source)) if isinstance(n,ast.Attribute)}
        self.assertFalse(calls & {'storbinary','storlines','mkd','rmd','delete','rename','retrbinary','sendcmd','voidcmd'})

if __name__=='__main__':
    unittest.main(verbosity=2)
