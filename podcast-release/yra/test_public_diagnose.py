#!/usr/bin/env python3
"""Fixtures only; no DNS or HTTPS transactions to the public site."""
import http.client
import socket
import ssl
import unittest
from public_diagnose import HOST, resolver_family, https_path, summarize

class Tests(unittest.TestCase):
    def test_resolver_families_without_addresses_in_output(self):
        def resolve(h,p,af,st):
            self.assertEqual((h,p,af,st),(HOST,443,socket.AF_UNSPEC,socket.SOCK_STREAM))
            return [(socket.AF_INET,0,0,'',('192.0.2.2',443)),
                    (socket.AF_INET6,0,0,'',('2001:db8::2',443))]
        self.assertEqual(resolver_family(resolve),'IPV4_AND_IPV6')
        self.assertEqual(resolver_family(lambda *_:[(socket.AF_INET,)]),'IPV4_ONLY')
        self.assertEqual(resolver_family(lambda *_:[(socket.AF_INET6,)]),'IPV6_ONLY')
        self.assertEqual(resolver_family(lambda *_:[]),'NO_ADDRESS')
        def fail(*_): raise socket.gaierror(socket.EAI_AGAIN,'private reason')
        def absent(*_): raise socket.gaierror(socket.EAI_NONAME,'private reason')
        self.assertEqual(resolver_family(fail),'TEMPORARY_LOOKUP_ERROR')
        self.assertEqual(resolver_family(absent),'NO_NAME_OR_ADDRESS')
    def connection(self,path,status=200,connect_error=None,http_error=None):
        case=self
        trace=[]
        class Mock:
            def __init__(self,host,port,timeout,context):
                case.assertEqual(host,HOST)
                case.assertEqual(port,443)
                case.assertEqual(timeout,15)
                case.assertTrue(context.check_hostname)
                case.assertEqual(context.verify_mode,ssl.CERT_REQUIRED)
                self.status=status
                trace.append('opened')
            def connect(self):
                trace.append('connected')
                if connect_error:
                    raise connect_error
            def request(self,method,uri,headers):
                case.assertEqual((method,uri),('GET',path))
                case.assertEqual(set(headers),{'Cache-Control','Accept-Encoding'})
                trace.append('request')
            def getresponse(self):
                trace.append('response')
                if http_error:
                    raise http_error
                return self
            def getheader(self,*_): raise AssertionError('headers must not be returned or followed')
            def getheaders(self,*_): raise AssertionError('headers must not be returned or followed')
            def read(self,*_): raise AssertionError('body must not be fetched')
            def close(self): trace.append('closed')
        return https_path(path,Mock), trace
    def test_verified_https_only_fixed_paths_one_connection_no_follow(self):
        self.assertEqual(self.connection('/',302),(('TLS_OK',302),['opened','connected','request','response','closed']))
        self.assertEqual(self.connection('/index.html',404),(('TLS_OK',404),['opened','connected','request','response','closed']))
        self.assertEqual(self.connection('/admin/'),(('OUT_OF_SCOPE',None),[]))
    def test_error_codes_not_raw_exception_text(self):
        for code,expected in [(62,'TLS_CERT_NAME_MISMATCH'),(10,'TLS_CERT_TIME_INVALID'),
                              (20,'TLS_CERT_TRUST_FAILURE'),(41,'TLS_CERT_INVALID')]:
            err=ssl.SSLCertVerificationError(1,'example secret name and certificate')
            err.verify_code=code
            result,trace=self.connection('/',connect_error=err)
            self.assertEqual(result,(expected,None))
            self.assertNotIn('request',trace)
            self.assertNotIn('secret',str(result))
        for err,label in (
            (ssl.SSLError('secret'),'TLS_PROTOCOL_ERROR'),(socket.gaierror('secret'),'CONNECT_DNS_ERROR'),
            (ConnectionRefusedError('secret'),'CONNECT_REFUSED'),(TimeoutError('secret'),'CONNECT_OR_TLS_TIMEOUT'),
        ):
            self.assertEqual(self.connection('/',connect_error=err)[0],(label,None))
        for err,label in [(TimeoutError('secret'),'HTTP_TIMEOUT'),(http.client.BadStatusLine('secret'),'HTTP_PROTOCOL_ERROR'),
                          (ConnectionResetError('secret'),'HTTP_EXECUTION_ERROR')]:
            self.assertEqual(self.connection('/',http_error=err)[0],(label,None))
    def test_preserves_existing_release_precondition_and_returns_exact_failure_layer(self):
        desc=[((200,404),'PUBLIC_PRECONDITION_MATCH_RECHECK_BEFORE_RELEASE'),
              ((403,404),'ROOT_STATUS_UNEXPECTED'),((200,200),'INDEX_STATUS_UNEXPECTED'),
              ((503,503),'BOTH_STATUS_UNEXPECTED'),((302,401),'BOTH_STATUS_UNEXPECTED')]
        for (a,b),expected in desc:
            got=summarize(lambda:'IPV4_ONLY',lambda p:('TLS_OK',a if p=='/' else b))
            self.assertIn('ROOT_HTTP='+str(a),got)
            self.assertIn('INDEX_HTTP='+str(b),got)
            self.assertTrue(got.endswith(expected))
        got=summarize(lambda:'IPV4_AND_IPV6',lambda p:('TLS_OK',404) if p=='/index.html' else ('TLS_CERT_NAME_MISMATCH',None))
        self.assertIn('ROOT_PHASE=TLS_CERT_NAME_MISMATCH ROOT_HTTP=NA',got)
        self.assertTrue(got.endswith('TRANSPORT_INCOMPLETE'))

if __name__=='__main__':
    unittest.main(verbosity=2)
