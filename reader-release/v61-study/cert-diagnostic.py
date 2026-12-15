import json,re,socket,subprocess as sp
HOST='practice-ave.claua.de'
try:
    a=sorted({(r[0].name, r[4][0]) for r in socket.getaddrinfo(HOST, 443, type=socket.SOCK_STREAM)})
except OSError as e:
    print('READER_TLS_DNS_ERROR',type(e).__name__); raise SystemExit(1)
print('READER_TLS_DNS',json.dumps(a))
common=['openssl','s_client','-connect',HOST+':443','-servername',HOST,'-verify_hostname',HOST,'-showcerts','-verify','8']
def invoke(args):
    return sp.run(args,input='',capture_output=True,text=True,timeout=18)
def summary(result):
    lines=(result.stdout+'\n'+result.stderr).splitlines()
    return dict(code=result.returncode,verification=[l.strip()[:240] for l in lines if re.search(r'verify error|Verification error|Verification:|Verify return code|depth=',l,re.I)])
strict=invoke(common+['-verify_return_error'])
print('READER_TLS_STRICT',json.dumps(summary(strict)))
# A separate metadata-only handshake records the peer certificate and OpenSSL's
# normal verify warnings. It sends no HTTP request/application bytes.
meta=invoke(common)
print('READER_TLS_INSPECTION',json.dumps(summary(meta)))
certs=re.findall(r'-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----',meta.stdout)
print('READER_TLS_PEER_CERT_COUNT',len(certs))
for i,pem in enumerate(certs):
    r=sp.run(['openssl','x509','-noout','-subject','-issuer','-startdate','-enddate','-fingerprint','-sha256','-ext','subjectAltName'],input=pem+'\n',capture_output=True,text=True,check=True)
    print('READER_TLS_PEER_CERT',i,json.dumps([l.strip()[:400] for l in r.stdout.splitlines() if l.strip()]));
