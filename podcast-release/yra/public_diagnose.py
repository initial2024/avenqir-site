#!/usr/bin/env python3
"""Credential-free YRA precondition observations only; no response content."""
import http.client
import socket
import ssl

HOST='yra.typical.kk5.uk'
PATHS=('/', '/index.html')
PORT=443
SNI_TIMEOUT=15

def resolver_family(resolve=socket.getaddrinfo):
    try:
        addrs=resolve(HOST,PORT,socket.AF_UNSPEC,socket.SOCK_STREAM)
    except socket.gaierror as err:
        if err.errno==socket.EAI_AGAIN:
            return 'TEMPORARY_LOOKUP_ERROR'
        if err.errno in (socket.EAI_NONAME,getattr(socket,'EAI_NODATA',socket.EAI_NONAME)):
            return 'NO_NAME_OR_ADDRESS'
        return 'LOOKUP_ERROR'
    except OSError:
        return 'LOOKUP_ERROR'
    v4=any(a[0]==socket.AF_INET for a in addrs)
    v6=any(a[0]==socket.AF_INET6 for a in addrs)
    return 'IPV4_AND_IPV6' if v4 and v6 else 'IPV4_ONLY' if v4 else 'IPV6_ONLY' if v6 else 'NO_ADDRESS'

def cert_class(error):
    # OpenSSL verification codes, not raw issuer/name/certificate text.
    code=getattr(error,'verify_code',None)
    if code in (62,64):
        return 'TLS_CERT_NAME_MISMATCH'
    if code in (9,10):
        return 'TLS_CERT_TIME_INVALID'
    if code in (18,19,20,21,27,28):
        return 'TLS_CERT_TRUST_FAILURE'
    return 'TLS_CERT_INVALID'

def https_path(path, connection=http.client.HTTPSConnection):
    if path not in PATHS:
        return ('OUT_OF_SCOPE',None)
    c=None
    connected=False
    try:
        c=connection(HOST,port=PORT,timeout=SNI_TIMEOUT,context=ssl.create_default_context())
        c.connect()
        connected=True
        c.request('GET',path,headers={'Accept-Encoding':'identity','Cache-Control':'no-cache'})
        r=c.getresponse()
        # HTTPResponse parses the protocol in Python; never retrieve, print
        # or follow its fields/Location, reason phrase, or body.
        return ('TLS_OK',r.status) if type(r.status) is int and 100<=r.status<=599 else ('HTTP_PROTOCOL_ERROR',None)
    except ssl.SSLCertVerificationError as err:
        return (cert_class(err),None)
    except ssl.SSLError:
        return ('TLS_PROTOCOL_ERROR',None)
    except socket.gaierror:
        return ('CONNECT_DNS_ERROR',None)
    except ConnectionRefusedError:
        return ('HTTP_EXECUTION_ERROR' if connected else 'CONNECT_REFUSED',None)
    except TimeoutError:
        return ('HTTP_TIMEOUT' if connected else 'CONNECT_OR_TLS_TIMEOUT',None)
    except http.client.HTTPException:
        return ('HTTP_PROTOCOL_ERROR',None)
    except OSError:
        return ('HTTP_EXECUTION_ERROR' if connected else 'CONNECT_ERROR',None)
    finally:
        if c is not None:
            try:
                c.close()
            except OSError:
                pass

def summarize(resolve=resolver_family,probe=https_path):
    dns=resolve()
    rt,rs=probe('/')
    it,is_=probe('/index.html')
    if rt!='TLS_OK' or it!='TLS_OK':
        verdict='TRANSPORT_INCOMPLETE'
    elif rs==200 and is_==404:
        verdict='PUBLIC_PRECONDITION_MATCH_RECHECK_BEFORE_RELEASE'
    elif rs!=200 and is_!=404:
        verdict='BOTH_STATUS_UNEXPECTED'
    elif rs!=200:
        verdict='ROOT_STATUS_UNEXPECTED'
    else:
        verdict='INDEX_STATUS_UNEXPECTED'
    return ('YRA_PUBLIC_DIAGNOSTIC DNS='+dns+' ROOT_PHASE='+rt+' ROOT_HTTP='+str(rs or 'NA')+
            ' INDEX_PHASE='+it+' INDEX_HTTP='+str(is_ or 'NA')+' VERDICT='+verdict)

if __name__=='__main__':
    try:
        print(summarize())
    except Exception:
        print('YRA_PUBLIC_DIAGNOSTIC REPORT_UNAVAILABLE')
        raise SystemExit(2) from None
