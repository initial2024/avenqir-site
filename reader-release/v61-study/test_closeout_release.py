"""No-network rehearsal of the exact production file allowlist and rollback."""
import importlib.util
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
spec=importlib.util.spec_from_file_location('v61_closeout_publish',Path(__file__).with_name('deploy_public.py'))
d=importlib.util.module_from_spec(spec);spec.loader.exec_module(d)
baseline,files=d.build()
root='/fixture/'+d.REMOTE
old_core=b'Synthetic previously deployed core'
old_assets={n:('Fixture prior '+n).encode() for n in d.OLD_ASSETS}
d.OLD_CORE_DIGEST=d.sha(old_core)
d.OLD_ASSETS={n:d.sha(b) for n,b in old_assets.items()}
class Fake:
    def __init__(self):
        base=Path(__file__).resolve().parent
        self.paths={
            root:{
                d.PAGE:baseline,'reader-formal-v61.php':b'formal','reader-sso-v61.php':b'sso',
                **old_assets,
            },
            root+'/reader-core':{
                '.htaccess':d.DENY,
                'Service.php':(base.parent/'v61'/'Service.php').read_bytes(),
                'StudySyncV61.php':old_core,
            },
        }
        self.writes=[]
        self.current=root
    def pwd(self):return self.current
    def cwd(self,p):
        assert p in self.paths
        self.current=p
    def mlsd(self):return [(n,{}) for n in self.paths[self.current]]
    def storbinary(self,cmd,src):
        n=cmd.removeprefix('STOR ')
        self.paths[self.current][n]=src.read()
        self.writes.append((self.current,n))
    def retrbinary(self,cmd,write):write(self.paths[self.current][cmd.removeprefix('RETR ')])
    def rename(self,a,b):self.paths[self.current][b]=self.paths[self.current].pop(a)
    def delete(self,n):del self.paths[self.current][n]

def smoke(f,fail_cutover=False):
    def check(v,digest,staged):
        expected=files[d.PAGE] if v=='closeout' else baseline
        if f.paths[root][d.PAGE]!=expected:raise AssertionError('Entry not expected at smoke')
        if fail_cutover and v=='closeout':raise RuntimeError('Isolated HTTP failure')
        if staged or v=='closeout':
            assert f.paths[root][d.JS]==files[d.JS] and f.paths[root][d.API]==files[d.API]
            assert f.paths[root+'/reader-core'][d.CORE]==files[d.CORE]
    return check

def reject(fn,kind,word):
    try:fn()
    except kind as e:assert word in str(e)
    else:raise AssertionError('Expected refusal')

with redirect_stdout(StringIO()) as trace:
    f=Fake();old=f.paths[root].copy()
    d.install(f,root,baseline,files,smoke(f),restore=False)
    assert f.paths[root][d.PAGE]==files[d.PAGE]
    assert all(f.paths[root][k]==old[k] for k in old if k!=d.PAGE)
    assert f.writes[-1]==(root,d.PAGE) and len(f.writes)==4
    f.writes.clear()
    d.install(f,root,baseline,files,smoke(f),restore=False)
    assert not f.writes
    d.install(f,root,baseline,files,smoke(f),restore=True)
    assert f.writes==[(root,d.PAGE)] and f.paths[root][d.PAGE]==baseline
    for where,n in [(root,d.PAGE),(root,d.JS),(root,d.API),(root+'/reader-core',d.CORE),(root+'/reader-core','.htaccess')]:
        f=Fake();f.paths[where][n]=b'Unexpected'
        reject(lambda:d.install(f,root,baseline,files,smoke(f),restore=False),ValueError,'collision' if n in (d.JS,d.API,d.CORE) else 'mismatch' if n=='.htaccess' else 'Unexpected')
        assert not f.writes
    f=Fake()
    reject(lambda:d.install(f,root,baseline,files,smoke(f,True),restore=False),RuntimeError,'Isolated HTTP failure')
    assert f.paths[root][d.PAGE]==baseline and f.writes[-2:]==[(root,d.PAGE)]*2
    f=Fake()
    def blocked(*_):raise RuntimeError('Preflight unavailable')
    reject(lambda:d.install(f,root,baseline,files,blocked,restore=False),RuntimeError,'Preflight unavailable')
    assert not f.writes
assert 'V61_CLOSEOUT_ENTRY_ROLLBACK_VERIFIED' in trace.getvalue()
print('V61_CLOSEOUT_RELEASE_REHEARSAL_PASS')
