import re, hashlib, base64, pathlib, sys, os, shutil
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parent
page_bytes=(ROOT/'www'/'index.html').read_bytes()
src=page_bytes.decode()
for tag in ('style','script'):
    body=re.findall('<'+tag+'>(.*?)</'+tag+'>',src,re.S)
    assert len(body)==1,tag
    assert "'sha256-"+base64.b64encode(hashlib.sha256(body[0].encode()).digest()).decode()+"'" in src
assert 'SCRIPTHASH' not in src and 'STYLEHASH' not in src and 'fetch(' not in src
url='https://yra.typical.kk5.uk/'
fake="""(()=>{const en={name:'English local',lang:'en-US',localService:true,default:true,voiceURI:'en_local'},zh={name:'中文女声',lang:'zh-CN',localService:true,default:false,voiceURI:'zh_CN'},third={name:'中文工具',lang:'zh-HK',localService:false,default:false,voiceURI:'zh_remote'}; window.log=[];window.synth=new EventTarget();let voices=__M__;window.synth.getVoices=()=>voices;window.synth.speak=u=>{window.log.push(u);u.onstart?.()};window.synth.cancel=()=>{};window.loadChinese=()=>{voices=[en,zh,third];window.synth.dispatchEvent(new Event('voiceschanged'))};Object.defineProperty(window,'speechSynthesis',{value:synth}); Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {constructor(t){this.text=t}}});})();"""
tests=0
def check(condition,desc):
    global tests
    assert condition,desc
    tests+=1
with sync_playwright() as w:
    browser=w.chromium.launch(executable_path=os.environ.get('CHROME_BIN') or shutil.which('google-chrome') or shutil.which('chromium'),args=['--disable-dev-shm-usage','--disable-gpu'])
    def open_page(locale='en-US',mode='[en,zh,third]',width=1366,height=880):
        p=browser.new_page(viewport={'width':width,'height':height},locale=locale,reduced_motion='reduce')
        p.errors=[];p.unwanted=[]
        p.on('pageerror',lambda e:p.errors.append(str(e)))
        p.on('console',lambda m:p.errors.append(m.text) if m.type=='error' else None)
        def hook(route):
            if route.request.url==url:route.fulfill(status=200,body=page_bytes,content_type='text/html; charset=utf-8')
            else:p.unwanted.append(route.request.url);route.abort()
        p.route('**/*',hook)
        if mode=='off':p.add_init_script("Object.defineProperty(window,'speechSynthesis',{value:undefined});")
        elif mode!='real':p.add_init_script(fake.replace('__M__',mode))
        p.goto(url)
        check(p.locator('.episode').count()==6,'six episodes '+repr(p.errors))
        return p
    def finish(p):
        check(not p.errors and not p.unwanted,repr([p.errors,p.unwanted]))
        p.close()
    for width,height,locale in [(320,640,'en-US'),(375,760,'en-US'),(390,844,'zh-CN'),(768,1024,'zh-CN'),(900,1180,'en-US'),(1280,900,'en-US')]:
        p=open_page(locale,width=width,height=height)
        check(p.evaluate("document.documentElement.scrollWidth<=innerWidth"),f'no overflow {width}')
        check(p.evaluate("document.documentElement.lang") == ('zh-CN' if locale=='zh-CN' else 'en'),'locale')
        check(p.evaluate("window.log.length")==0,'never autoplay')
        if '--shots' in sys.argv:p.screenshot(path=str(ROOT/f'preview-{width}.png'),full_page=True)
        p.click('#openPrefs')
        check(p.evaluate("document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth+1"),'dialog fits')
        p.click('#done')
        finish(p)
    p=open_page('zh-CN','[en]',390,844);check(p.locator('html').get_attribute('lang')=='en','EN fallback when no Chinese voice')
    p.evaluate("loadChinese()")
    check(p.locator('html').get_attribute('lang')=='zh-CN','voice loaded async')
    p.click('#play');check(p.evaluate("log[0].lang==='zh-CN' && log[0].text.includes('窗')"),'chinese voice and text')
    p.evaluate('log[0].onend()');check(p.locator('#seek').input_value()=='2','move to next passage')
    p.click('#play');p.evaluate('log[1].onend()');check(p.locator('#seek').input_value()=='2','stale callback after pause')
    p.click('#save');p.click('#saved');check(p.locator('.episode').count()==1,'saved only')
    p.click('#read');p.locator('.jump').nth(4).click();check(p.evaluate("log.at(-1).text.includes('乌鸫')"),'play from transcript')
    p.click('#speed');check(p.evaluate("log.at(-1).rate===1.15"),'speed')
    p.select_option('#language','en');check(p.locator('#play').get_attribute('aria-label')=='Play','switch language stops')
    p.click('#play');check(p.evaluate("log.at(-1).lang==='en-US'&&log.at(-1).text.includes('blackbird')"),'manual EN')
    p.reload();p.evaluate("loadChinese()");check(p.locator('html').get_attribute('lang')=='en' and p.locator('#seek').input_value()=='5','manual locale and progress persist')
    p.click('#saved');check(p.locator('.episode').count()==1,'saved persisted')
    p.click('#all');p.click('#openPrefs');p.locator('#topics button').nth(1).click();p.click('#done')
    check(p.locator('.choice').first.get_attribute('data-episode')=='spoon','mix sorts by topic')
    p.reload();check(p.locator('.choice').first.get_attribute('data-episode')=='spoon','topic persisted')
    p.click('#read');p.locator('.jump').last.click();p.evaluate("log.at(-1).onend()");check(p.locator('#play').get_attribute('aria-label')=='Play again','end resets')
    p.click('#play');p.click('#next');check(p.evaluate("log.at(-1).text.includes('five words')"),'ordered next while playing')
    p.click('#previous');check(p.evaluate("log.at(-1).text.includes('window')"),'previous')
    p.evaluate("log.at(-1).onerror()");check(p.is_visible('#warn') and p.is_visible('#transcript'),'voice failure surfaces')
    p.select_option('#language','zh');p.evaluate("loadChinese()");p.click('#openPrefs');p.select_option('#voice','zh_remote|zh-HK');p.click('#done');p.click('#play')
    check(p.evaluate("log.at(-1).lang==='zh-HK'"),'manual voice')
    p.click('#openPrefs');p.click('#clear');p.click('#done');check(p.locator('#speed').inner_text()=='1×' and p.locator('.choice').first.get_attribute('data-episode')=='rain','reset')
    finish(p)
    p=open_page('zh-CN','off');check(p.locator('#play').is_disabled() and p.is_visible('#transcript'),'no speech API fallback');p.select_option('#language','zh');check('雨' in p.locator('#lines').inner_text(),'manual transcript fallback');finish(p)
    p=open_page('ja-JP','[en,zh]');check(p.locator('html').get_attribute('lang')=='en','unsupported locale EN fallback');finish(p)
    p=open_page('en-US','real');check(p.locator('#title').inner_text()=='The quiet after rain','real browser renders');print('real_chromium_voice_count',p.evaluate('window.speechSynthesis?.getVoices()?.length ?? -1'));finish(p)
    browser.close()
print('PASS',tests,'sha256',hashlib.sha256(page_bytes).hexdigest())
