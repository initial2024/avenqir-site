<?php
declare(strict_types=1);
ini_set('display_errors','0');
if(strtolower($_SERVER['HTTP_HOST']??'')!=='avenqir.bg5.net'||(!in_array($_SERVER['HTTPS']??'',['on','1'],true)&&(string)($_SERVER['SERVER_PORT']??'')!=='443')){http_response_code(403);exit;}
require __DIR__.'/server-core.php';require __DIR__.'/admin-security.php';
define('AVE_READER_SSO_INTERNAL',true);require __DIR__.'/_store/reader-sso-core-v60.php';
ini_set('session.use_strict_mode','1');ini_set('session.use_only_cookies','1');
session_name('AVENQIR_ADMIN');session_set_cookie_params(['lifetime'=>0,'path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Lax']);session_start();
header('Content-Type: text/html; charset=utf-8');header('Cache-Control: no-store, private, max-age=0');header('Referrer-Policy: no-referrer');header('X-Content-Type-Options: nosniff');header('X-Frame-Options: DENY');header('X-Robots-Tag: noindex, nofollow');
header("Content-Security-Policy: default-src 'none'; style-src 'self'; script-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
function esc(string $s):string{return htmlspecialchars($s,ENT_QUOTES,'UTF-8');}
function stop(int $code,string $message):never{http_response_code($code);echo '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><p>'.esc($message).'</p><p><a href="https://practice-ave.claua.de/reader-learn-v61.php">返回私人阅读器重新开始</a></p>';exit;}
$now=time();$auth=stored_read('auth');$logged=is_array($auth)&&aq_mfa_enabled($auth)&&aq_shared_adm_logged($auth,$_SESSION,$now);
$method=$_SERVER['REQUEST_METHOD']??'';
if($method==='POST'){
 if(($_SERVER['HTTP_ORIGIN']??'')!==AveReaderSsoV60::ISS||($_POST['action']??null)!=='authorize'||!AveReaderSsoV60::hex($_POST['state']??null)||!is_string($_POST['csrf']??null))stop(403,'授权请求无效。');
 $p=$_SESSION['reader_consent_v60']??null;
 if(!$logged||!is_array($p)||!is_int($p['until']??null)||$p['until']<=$now||!is_string($p['state']??null)||!is_string($p['csrf']??null)||!hash_equals($p['state'],$_POST['state'])||!hash_equals($p['csrf'],$_POST['csrf']))stop(403,'原 AVE 登录或授权已过期，请重新开始。');
 unset($_SESSION['reader_consent_v60']);
 // Recheck current owner revision immediately before signing. Do not extend admin session.
 $latest=stored_read('auth');
 if(!is_array($latest)||!aq_mfa_enabled($latest)||!aq_shared_adm_logged($latest,$_SESSION,time()))stop(403,'原 AVE 登录已失效。');
 try{$key=hex2bin(require __DIR__.'/_store/reader-sso-key-v57.php');$grant=AveReaderSsoV60::mint($key,$p['state'],time());}
 catch(Throwable){stop(503,'授权服务暂不可用。');}
 session_write_close();
 header('Location: https://practice-ave.claua.de/reader-learn-v61.php#ave-grant='.rawurlencode($grant),true,303);exit;
}
if($method!=='GET'||!AveReaderSsoV60::hex($_GET['state']??null))stop(400,'请从私人阅读器发起登录。');
$state=$_GET['state'];
if($logged){
 $p=$_SESSION['reader_consent_v60']??null;
 if(!is_array($p)||($p['state']??null)!==$state||($p['until']??0)<=$now){
  $p=['state'=>$state,'csrf'=>bin2hex(random_bytes(32)),'until'=>$now+180];$_SESSION['reader_consent_v60']=$p;
 }
}
session_write_close();
?><!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AVE · 授权私人阅读器</title><link rel="stylesheet" href="/common.css"></head><body><main class="wrap"><section class="hero"><h1>使用原 AVE 登录</h1><p>只向私人英语阅读器授予学习者会话，不传递管理员 Cookie、长期令牌或通行密钥。</p></section><section class="panel stack">
<?php if($logged):?><h2>原 AVE 登录有效</h2><p>可以直接确认授权，无需再次调用指纹。这是已有登录会话的授权，不代表本页面完成了新的 Passkey 验证。</p><form method="post" action="/reader-authorize-v61.php"><input type="hidden" name="action" value="authorize"><input type="hidden" name="state" value="<?=esc($state)?>"><input type="hidden" name="csrf" value="<?=esc($p['csrf'])?>"><button class="btn primary" type="submit">确认授权并进入私人阅读器</button></form>
<?php else:?><h2>尚未检测到有效的原 AVE 登录</h2><p>请在本浏览器中打开原来的通行密钥页面，使用之前成功的登录方式。完成后返回本页并核对登录状态。若原页面也不能调用系统凭证，则需要使用支持的浏览器，或在原 AVE 通过密码和双重验证登录。</p><a class="btn primary" href="/passkey.php" target="_blank" rel="noopener noreferrer">打开原 AVE 通行密钥页面</a><a class="btn ghost" href="/admin.php" target="_blank" rel="noopener noreferrer">原 AVE 密码登录入口</a><a class="btn primary" href="/reader-authorize-v61.php?state=<?=esc($state)?>">已登录，核对并继续</a><p>若更换浏览器，请在该浏览器从私人阅读器首页重新发起授权，不能跨浏览器传递登录会话。</p><?php endif;?>
<a class="btn ghost" href="https://practice-ave.claua.de/reader-learn-v61.php">取消并返回私人阅读器</a></section></main></body></html>
