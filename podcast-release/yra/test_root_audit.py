#!/usr/bin/env python3
import ast
import ftplib
import socket
import ssl
from pathlib import Path
import unittest
from publish import EXPECTED
from root_audit import WORKFLOW, MAX_RULES, Stop, at, audit, gate, live_audit, summarize, verify_plan
from test_publish import Desk, env

class FTPS(Desk):
    def __init__(self,raw):
        super().__init__()
        self.kinds={'.htaccess':'file','default.php':'file','another-containing-entry':'dir'}
        self.raw=raw
        self.actions=[]
        self.after=None
    def retrbinary(self,command,cb,blocksize):
        self.actions.append(command)
        assert command=='RETR .htaccess'
        assert blocksize==4096
        for k in range(0,len(self.raw),blocksize):
            cb(self.raw[k:k+blocksize])
        if self.after:
            self.after(self)

class Tests(unittest.TestCase):
    def test_fixed_manifest_and_page(self):
        self.assertGreater(len(verify_plan()),40000)
        self.assertEqual(len(EXPECTED),64)
    def test_gate(self):
        owner={**env(),'GITHUB_WORKFLOW_REF':WORKFLOW}
        gate(owner)
        for k in ('GITHUB_ACTOR','GITHUB_TRIGGERING_ACTOR','GITHUB_REF','GITHUB_EVENT_NAME',
                  'GITHUB_WORKFLOW_REF','GITHUB_RUN_ATTEMPT'):
            with self.subTest(key=k), self.assertRaisesRegex(Stop,r'^OWNER_GATE$'):
                gate({**owner,k:'different'})
        with self.assertRaisesRegex(Stop,r'^PAUSED$'):
            gate({**owner,'AVENQIR_DEPLOY_PAUSED':'true'})
    def test_first_default_and_no_hint(self):
        for rules,status in [(b'# untouched\r\nDirectoryIndex index.html default.php\r\n','INDEX_HTML_FIRST'),
                             (b'DirectoryIndex default.php index.html','INDEX_HTML_LATER'),
                             (b'DirectoryIndex default.php','INDEX_HTML_NOT_LISTED'),
                             (b'DirectoryIndex disabled','DISABLED'),
                             (b'# DirectoryIndex index.html','NOT_DECLARED')]:
            self.assertIn('DIRECTORY_INDEX='+status,summarize(rules))
    def test_edge_cases_and_conditional_context_never_assume_effective_order(self):
        for rules in (b'DirectoryIndex index.html\nDirectoryIndex default.php',
                      b'<IfModule mod_dir.c>\nDirectoryIndex index.html\n</IfModule>',
                      b'DirectoryIndex index.html \\\n default.php',
                      b'DirectoryIndex /index.html default.php',
                      b'DirectoryIndex "unclosed',
                      b'DirectoryIndex index.html\nAddOutputFilterByType FOO',
                      b'DirectoryIndex index.html # inline comment'):
            if b'"unclosed' in rules:
                self.assertIn('COMPLEX_OR_OTHER=1',summarize(rules))
            else:
                self.assertIn('DIRECTORY_INDEX=MANUAL_REVIEW',summarize(rules))
    def test_no_content_policy_or_credentials_in_report(self):
        d=FTPS(b'DirectoryIndex index.html default.php\n'
               b'RewriteRule ^$ https://private.invalid/secret [R=302,L]\n'
               b'Header set Content-Security-Policy "script-src none"\n'
               b'AuthUserFile /private/account-secret\n'
               b'SetEnv DB_PASSWORD secret-test-token\n')
        out=audit(d)
        for token in ('REWRITE=1','HEADER=1','ACCESS=1','COMPLEX_OR_OTHER=1',
                      'INDEX_HTML_ABSENT=1','APACHE_EFFECTIVE_CONFIG_UNPROVEN'):
            self.assertIn(token,out)
        for token in ('DB_PASSWORD','secret','private','default.php','another-containing-entry',
                      'script-src'):
            self.assertNotIn(token,out)
        self.assertEqual(d.actions,['RETR .htaccess'])
        self.assertEqual(d.calls,['MLSD','LIST -a','MLSD','LIST -a'])
    def test_type_size_encoding_or_changed_index_stops(self):
        d=FTPS(b'ok');d.kinds['.htaccess']='link'
        with self.assertRaisesRegex(Stop,r'^RULES_NOT_REGULAR_OR_MISSING$'):audit(d)
        self.assertEqual(d.actions,[])
        for alias in ('index.html','INDEX.HTML'):
            d=FTPS(b'ok');d.kinds[alias]='file'
            with self.assertRaisesRegex(Stop,r'^INDEX_ALREADY_PRESENT$'):audit(d)
            self.assertEqual(d.actions,[])
        d=FTPS(b'x'*(MAX_RULES+1))
        with self.assertRaisesRegex(Stop,r'^RULES_TOO_LARGE$'):audit(d)
        d=FTPS(b'\xff')
        with self.assertRaisesRegex(Stop,r'^RULES_ENCODING$'):audit(d)
        d=FTPS(b'DirectoryIndex index.html')
        d.after=lambda s:s.kinds.update({'index.html':'file'})
        with self.assertRaisesRegex(Stop,r'^DIRECTORY_CHANGED$'):audit(d)
    def test_no_remote_write_calls(self):
        tree=ast.parse((Path(__file__).resolve().parent/'root_audit.py').read_text())
        called={n.attr for n in ast.walk(tree) if isinstance(n,ast.Attribute)}
        self.assertFalse(called & {'storbinary','storlines','mkd','rmd','delete','rename','sendcmd','voidcmd'})
        self.assertEqual([n.value for n in ast.walk(tree) if isinstance(n,ast.Constant) and
                          isinstance(n.value,str) and n.value.startswith('RETR ')],['RETR '])

    def test_only_fixed_phase_and_reason_codes(self):
        variants=[
            ('CONNECT',socket.gaierror('untrusted host/path/secret'),'DNS'),
            ('CONTROL_TLS',ssl.SSLCertVerificationError('untrusted certificate details'),'TLS_CERTIFICATE'),
            ('LOGIN',ftplib.error_perm('530 untrusted private credentials text'),'FTP_530'),
            ('DATA_TLS',ssl.SSLError('untrusted details'),'TLS_PROTOCOL'),
            ('FIRST_LIST',ftplib.error_temp('450 private directory'),'FTP_TEMPORARY'),
            ('RETR_BINARY',ftplib.error_perm('550 private dotfile details'),'FTP_550'),
            ('SECOND_LIST',TimeoutError('untrusted timeout details'),'TIMEOUT'),
            ('PARSE',ValueError('untrusted private rule'),'UNEXPECTED'),
        ]
        for phase,error,category in variants:
            def bad():
                raise error
            with self.subTest(phase=phase),self.assertRaisesRegex(Stop,r'^AUDIT_'+phase+'_'+category+'$'):
                at(phase,bad)
        with self.assertRaisesRegex(Stop,r'^INTERNAL_PHASE$'):
            at('untrusted phase',lambda:None)

    def test_actual_read_only_sequence_matches_provider_protocol(self):
        wire=[]
        class Connected(FTPS):
            def connect(self, host, port):
                assert (host,port)==('ftpupload.net',21);wire.append('CONNECT')
            def auth(self):
                wire.append('AUTH_TLS')
            def login(self,user,password):
                assert (user,password)==('fake-test-user','fake-test-password');wire.append('LOGIN')
            def prot_p(self):
                wire.append('PROTECT_DATA_TLS')
            def set_pasv(self,p):
                assert p is True;wire.append('PASSIVE')
            def close(self):
                wire.append('CLOSE')
        owner={**env(),'GITHUB_WORKFLOW_REF':WORKFLOW,'FTPS_USERNAME':'fake-test-user','FTPS_PASSWORD':'fake-test-password'}
        for phase in ('normal','blocked_retr','blocked_list'):
            f=Connected(b'DirectoryIndex index.html')
            wire.clear()
            def connect_factory(context,timeout):
                self.assertTrue(context.check_hostname)
                self.assertEqual(timeout,25)
                return f
            def blocked(*_,**__):
                raise ftplib.error_perm('550 emitted once with raw sensitive text')
            if phase=='blocked_retr':
                f.retrbinary=blocked
                with self.assertRaisesRegex(Stop,r'^AUDIT_RETR_BINARY_FTP_550$'):
                    live_audit(owner,connect_factory)
                self.assertEqual(f.calls,['MLSD','LIST -a'])
            elif phase=='blocked_list':
                f.retrlines=blocked
                with self.assertRaisesRegex(Stop,r'^AUDIT_FIRST_LIST_FTP_550$'):
                    live_audit(owner,connect_factory)
                self.assertEqual(f.actions,[])
            else:
                self.assertIn('DIRECTORY_INDEX=INDEX_HTML_FIRST',live_audit(owner,connect_factory))
                self.assertEqual(f.actions,['RETR .htaccess'])
                self.assertEqual(f.calls,['MLSD','LIST -a','MLSD','LIST -a'])
            self.assertEqual(wire,['CONNECT','AUTH_TLS','LOGIN','PROTECT_DATA_TLS','PASSIVE','CLOSE'])
        with self.assertRaisesRegex(Stop,r'^AUDIT_CREDENTIAL_CONFIG_CONFIGURATION_MISSING$'):
            live_audit({**env(),'GITHUB_WORKFLOW_REF':WORKFLOW},lambda **_:self.fail('network on missing credentials'))

if __name__=='__main__':
    unittest.main(verbosity=2)
