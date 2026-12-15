from contextlib import redirect_stdout
from io import StringIO
import deploy_device as d
old,files,digest,sql=d.payload()
class Fake:
    root='/fixture/'+d.REMOTE
    def __init__(self):
        r=self.root
        self.state={r:{d.PAGE:old,'reader-adapter-v61-closeout.js':b'Fixture old JS','reader-study-v61-closeout.php':b'Fixture old API'},
                    r+'/reader-core':{'.htaccess':d.DENY,'StudySyncV61Closeout.php':b'Fixture core'}}
        self.path=r;self.writes=[]
    def pwd(self):return self.path
    def cwd(self,p):assert p in self.state;self.path=p
    def mlsd(self):return [(n,{}) for n in self.state[self.path]]
    def storbinary(self,cmd,buf):
        n=cmd.removeprefix('STOR ');self.state[self.path][n]=buf.read();self.writes.append((self.path,n))
    def retrbinary(self,cmd,write):write(self.state[self.path][cmd.removeprefix('RETR ')])
    def delete(self,n):del self.state[self.path][n]
    def rename(self,a,b):self.state[self.path][b]=self.state[self.path].pop(a)
seed=Fake()
d.OLD_JS=d.sha(seed.state[seed.root]['reader-adapter-v61-closeout.js'])
d.OLD_API=d.sha(seed.state[seed.root]['reader-study-v61-closeout.php'])
d.OLD_CORE=d.sha(seed.state[seed.root+'/reader-core']['StudySyncV61Closeout.php'])
def check_http(f,interruption=False):
    def check(mode,js,stage):
        root=f.state[f.root]
        assert root[d.PAGE]==(old if mode=='closeout' else files[d.PAGE])
        if stage or mode=='device':
            assert root[d.JS]==files[d.JS] and root[d.API] in [d.DISABLED,files[d.API]]
        if mode=='device':
            assert root[d.API]==files[d.API]
            if interruption:raise ValueError('Isolated HTTP failure')
    return check
def fails(fn,word):
    try:fn()
    except ValueError as e:assert word in str(e)
    else:raise AssertionError('Expected refusal')
env={'GITHUB_ACTIONS':'true','GITHUB_REPOSITORY':'initial2024/avenqir-site','GITHUB_ACTOR':'initial2024','GITHUB_REF':'refs/heads/main'}
fails(lambda:d.preflight('upload',digest,sql,{}),'Protected')
fails(lambda:d.preflight('upload',digest,sql,env),'SCHEMA_APPROVAL_MISSING')
d.preflight('upload',digest,sql,env|{'AVE_READER_DEVICE_SCHEMA_RECEIPT':digest+':'+sql})
with redirect_stdout(StringIO()) as trace:
    f=Fake();r=f.root
    d.install(f,r,old,files,check_http(f))
    assert f.state[r][d.PAGE]==files[d.PAGE] and f.state[r][d.API]==files[d.API]
    f.writes.clear();d.install(f,r,old,files,check_http(f));assert not f.writes
    d.install(f,r,old,files,check_http(f),restore=True)
    assert f.state[r][d.PAGE]==old and f.state[r][d.API]==d.DISABLED and f.writes==[(r,d.API),(r,d.PAGE)]
    f=Fake();fails(lambda:d.install(f,r,old,files,check_http(f,True)),'Isolated HTTP failure')
    assert f.state[r][d.PAGE]==old and f.state[r][d.API]==d.DISABLED
    f=Fake();f.state[r][d.API]=b'Unexpected'
    fails(lambda:d.install(f,r,old,files,check_http(f)),'Collision')
    assert not f.writes
    f=Fake()
    def blocked(*_):raise ValueError('Preflight unavailable')
    fails(lambda:d.install(f,r,old,files,blocked),'Preflight unavailable')
    assert not f.writes
assert 'V61_DEVICE_ROLLBACK_VERIFIED' in trace.getvalue()
print('V61_DEVICE_RELEASE_REHEARSAL_PASS')
