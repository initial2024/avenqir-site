"""Only the canonical passkey.php may be replaced. All other files stay create-only."""
import io
def replace_canonical(f,original,overlay,get,names):
    name='passkey.php'
    scratch='passkey.php.ave-v59-stage.php'
    old=get(f,name)
    if old==overlay:return
    if old!=original:raise ValueError('Unexpected canonical entry; no write')
    if scratch in names(f):raise ValueError('Existing stage file; no write')
    owned=False
    try:
        owned=True
        f.storbinary('STOR '+scratch,io.BytesIO(overlay))
        if get(f,scratch)!=overlay:raise ValueError('Stage integrity failure')
        if get(f,name)!=original:raise ValueError('Canonical changed before publish')
        try:
            f.storbinary('STOR '+name,io.BytesIO(overlay))
            if get(f,name)!=overlay:raise ValueError('Canonical readback mismatch')
        except Exception as e:
            f.storbinary('STOR '+name,io.BytesIO(original))
            if get(f,name)!=original:raise RuntimeError('CANONICAL_ROLLBACK_FAILED') from e
            print('V59_CANONICAL_ROLLBACK_PASS',flush=True)
            raise
    finally:
        if owned and scratch in names(f):f.delete(scratch)
