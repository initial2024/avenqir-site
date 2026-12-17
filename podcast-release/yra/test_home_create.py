#!/usr/bin/env python3
import contextlib
import io
import ssl
import unittest
from publish import EXPECTED, ROOT, Stop, payload
from test_publish import Desk, env
from home_create import (REVIEW_TOKEN, WORKFLOW, assert_owner, public_preflight, run_create)

NONCE='0123456789abcdef0123456789abcdef'
STAGE='yra-home-pending-'+NONCE+'.part'
DATA=payload()

class Disk(Desk):
    def __init__(self):
        super().__init__()
        self.kinds={'.htaccess':'file','default.php':'file','unrelated-data':'dir'}
        self.files={'.htaccess':b'DirectoryIndex index.html default.php','default.php':b'old bytes intact'}
        self.audit=[]
        self.hook=lambda when,host:None
    def retrbinary(self,command,cb,blocksize):
        assert command in ('RETR .htaccess','RETR '+STAGE)
        self.audit.append(command)
        self.hook('retr',self)
        for i in range(0,len(self.files[command[5:]]),blocksize):
            cb(self.files[command[5:]][i:i+blocksize])
    def storbinary(self,command,stream,blocksize):
        assert command=='STOR '+STAGE and STAGE not in self.files
        self.audit.append(command)
        self.files[STAGE]=stream.read()
        self.kinds[STAGE]='file'
        self.hook('staged',self)
    def rename(self,stage,final):
        assert stage==STAGE and final=='index.html'
        self.audit.append('RENAME')
        self.hook('rename',self)
        self.files[final]=self.files.pop(stage)
        self.kinds[final]=self.kinds.pop(stage)
    def retrlines(self,cmd,cb):
        if cmd=='LIST -a':
            self.hook('list_a',self)
        super().retrlines(cmd,cb)

class Tests(unittest.TestCase):
    def perform(self,f,**kw):
        return run_create(f,kw.get('data',DATA),mark=kw.get('mark',lambda x:None),make_nonce=lambda _:NONCE)
    def test_owner_manual_first_and_pinned_scope_ack(self):
        sha='1'*40
        ok={**env(),'GITHUB_WORKFLOW_REF':WORKFLOW,'GITHUB_SHA':sha,
            'YRA_WINDOW_ACK':f'{REVIEW_TOKEN}:{sha}:{EXPECTED}'}
        assert_owner(ok)
        for k in ('GITHUB_SHA','GITHUB_ACTOR','GITHUB_TRIGGERING_ACTOR','GITHUB_REF','GITHUB_EVENT_NAME',
                  'GITHUB_WORKFLOW_REF','GITHUB_RUN_ATTEMPT','YRA_WINDOW_ACK'):
            with self.subTest(var=k),self.assertRaises(Stop):
                assert_owner({**ok,k:'wrong'})
        with self.assertRaises(Stop):
            assert_owner({**ok,'AVENQIR_DEPLOY_PAUSED':'true'})
        with self.assertRaises(Stop):
            assert_owner({**ok,'GITHUB_SHA':'2'*40})
    def test_public_preflight_verify_tls_fixed_200_404_first(self):
        audit=[]
        class Mock:
            def __init__(self,host,timeout,context):
                assert host=='yra.typical.kk5.uk' and context.check_hostname and context.verify_mode==ssl.CERT_REQUIRED
            def request(self,method,path,headers):
                assert set(headers)=={'Accept-Encoding','Cache-Control'}
                audit.append((method,path))
                self.status=200 if path=='/' else 404
            def getresponse(self):return self
            def close(self):pass
        public_preflight(Mock)
        self.assertEqual(audit,[('GET','/'),('GET','/index.html')])
        class Denied(Mock):
            def getresponse(self):
                self.status=503
                return self
        audit.clear()
        with self.assertRaisesRegex(Stop,r'^PUBLIC_PRECONDITION$'):
            public_preflight(Denied)
        self.assertEqual(audit,[('GET','/')])
    def test_scope_preserves_everything_except_one_new_index(self):
        d=Disk();old=d.files.copy();marks=[]
        self.perform(d,mark=marks.append)
        self.assertEqual(d.files,{**old,'index.html':DATA})
        self.assertEqual(d.audit.count('STOR '+STAGE),1)
        self.assertEqual(d.audit.count('RENAME'),1)
        self.assertNotIn('RETR default.php',d.audit)
        self.assertNotIn(STAGE,' '.join(marks))
        self.assertIn('YRA_ROOT_FINAL_PRESENT_ORIGINAL_NAMES_TYPES_AND_RULES_UNCHANGED',marks)
    def test_prior_case_variant_payload_and_root_fail_before_staging(self):
        for name in ('index.html','INDEX.HTML','Index.Html',STAGE,STAGE.upper()):
            d=Disk();d.kinds[name]='file'
            with self.assertRaises(Stop):
                self.perform(d)
            self.assertFalse(any(s.startswith('STOR ') for s in d.audit))
        d=Disk();d.path='/'
        with self.assertRaises(Stop):
            self.perform(d)
        self.assertEqual(d.audit,[])
        d=Disk()
        with self.assertRaises(Stop):
            self.perform(d,data=b'wrong')
        self.assertEqual(d.audit,[])
    def test_ambiguous_rules_including_conflicting_access_and_redirect_do_not_write(self):
        for rule in (b'DirectoryIndex default.php index.html', b'',b'DirectoryIndex index.html\nOptions -Indexes',
                     b'DirectoryIndex index.html\nRewriteRule ^$ default.php [L]',
                     b'DirectoryIndex index.html\nRequire valid-user',
                     b'DirectoryIndex index.html\nHeader always set Referrer-Policy no-referrer',
                     b'DirectoryIndex index.html\nRedirect 302 / https://other.invalid/',
                     b'<IfModule mod_dir.c>\nDirectoryIndex index.html\n</IfModule>'):
            d=Disk();d.files['.htaccess']=rule
            with self.subTest(case=rule),self.assertRaisesRegex(Stop,r'^RULES_REQUIRE_REVIEW$'):
                self.perform(d)
            self.assertEqual(d.audit,['RETR .htaccess'])
    def test_concurrent_target_detected_staged_file_never_deleted(self):
        d=Disk()
        def race(when,host):
            if when=='staged':
                host.kinds['INDEX.HTML']='file';host.files['INDEX.HTML']=b'concurrent'
        d.hook=race
        with self.assertRaisesRegex(Stop,r'^AFTER_STAGE_INVENTORY_AMBIGUOUS$'):
            self.perform(d)
        self.assertEqual(d.files[STAGE],DATA)
        self.assertEqual(d.files['INDEX.HTML'],b'concurrent')
        self.assertNotIn('RENAME',d.audit)
    def test_stage_hash_or_rules_change_or_extra_file_prevents_rename(self):
        for variation in ('bytes','rules','new','missing'):
            d=Disk()
            def race(when,host):
                if when=='staged':
                    if variation=='bytes':host.files[STAGE]=b'wrong bytes'
                    if variation=='rules':host.files['.htaccess']+=b'\n# locally changed during staging'
                    if variation=='new':host.kinds['other-new']='file'
                    if variation=='missing':host.kinds.pop('default.php')
            d.hook=race
            with self.subTest(case=variation),self.assertRaises(Stop):
                self.perform(d)
            self.assertNotIn('RENAME',d.audit)
            self.assertIn(STAGE,d.files)
    def test_rename_error_is_ambiguous_and_not_retried(self):
        d=Disk();marks=[]
        def race(when,host):
            if when=='rename':raise OSError('provider message must not be printed by main')
        d.hook=race
        with self.assertRaises(OSError):
            self.perform(d,mark=marks.append)
        self.assertEqual(d.audit.count('RENAME'),1)
        self.assertIn(STAGE,d.files)
        self.assertIn('YRA_ROOT_PROMOTION_ATTEMPT_FINAL_OUTCOME_MAY_BE_UNKNOWN',marks)
        self.assertNotIn('YRA_ROOT_PROMOTION_REPLIED_SUCCESS_CHECKING',marks)
    def test_late_existing_target_cannot_be_claimed_safe_with_ftp(self):
        # A typical RNTO may overwrite a file appearing after the final listing.
        # Demonstrates why the exact owner acknowledgment/exclusive window is mandatory.
        d=Disk(); did_race=[]
        def race(when,host):
            if when=='rename':
                did_race.append(True)
                host.files['index.html']=b'late unrelated writer'
                host.kinds['index.html']='file'
        d.hook=race
        self.perform(d)
        self.assertEqual(did_race,[True])
        self.assertEqual(d.files['index.html'],DATA)

if __name__=='__main__':
    unittest.main(verbosity=2)
