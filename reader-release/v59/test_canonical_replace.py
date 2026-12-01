from canonical_replace import replace_canonical
class FTP:
    def __init__(self,old,fail=None):
        self.files={'passkey.php':old};self.fail=fail;self.writes=[]
    def storbinary(self,cmd,b):
        n=cmd.removeprefix('STOR ');v=b.read();self.writes.append(n)
        if self.fail==n:
            self.fail=None;self.files[n]=b'partial';raise OSError('transfer failed')
        self.files[n]=v
    def delete(self,n):del self.files[n]
def get(f,n):return f.files[n]
def names(f):return set(f.files)
def run(f):replace_canonical(f,b'original',b'overlay',get,names)
def reject(f):
    try:run(f)
    except (ValueError,OSError):return
    raise AssertionError('expected rejection')
f=FTP(b'original');run(f);assert f.files=={'passkey.php':b'overlay'}
run(f);assert len(f.writes)==2
f=FTP(b'unknown');reject(f);assert not f.writes
f=FTP(b'original','passkey.php');reject(f);assert f.files=={'passkey.php':b'original'}
f=FTP(b'original','passkey.php.ave-v59-stage.php');reject(f);assert f.files=={'passkey.php':b'original'}
f=FTP(b'original');f.files['passkey.php.ave-v59-stage.php']=b'foreign';reject(f);assert not f.writes
print('V59_CANONICAL_REPLACE_ROLLBACK_CONFLICT_PASS')
