<?php
declare(strict_types=1);
ini_set('display_errors','0');
if(!defined('AVE_READER_CANONICAL_ENTRY_V59')||AVE_READER_CANONICAL_ENTRY_V59!==true){http_response_code(404);exit;}
if(strtolower($_SERVER['HTTP_HOST']??'')!=='avenqir.bg5.net'||(!in_array($_SERVER['HTTPS']??'',['on','1'],true)&&(string)($_SERVER['SERVER_PORT']??'')!=='443')){http_response_code(403);exit;}
require __DIR__.'/server-core.php';require __DIR__.'/admin-security.php';require __DIR__.'/passkey-core.php';
define('AVE_READER_SSO_INTERNAL',true);require __DIR__.'/_store/reader-sso-core-v57.php';
ini_set('session.use_strict_mode','1');ini_set('session.use_only_cookies','1');
session_name('AVE_READER_IDP_V59');session_set_cookie_params(['lifetime'=>0,'path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Lax']);session_start();
header('Cache-Control: no-store, private');header('Referrer-Policy: no-referrer');header('X-Content-Type-Options: nosniff');header('X-Frame-Options: DENY');header('X-Robots-Tag: noindex, nofollow');
header("Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
header('Permissions-Policy: publickey-credentials-get=(self), publickey-credentials-create=(self)');
function reply(array $x,int $code=200):never{http_response_code($code);header('Content-Type: application/json; charset=utf-8');echo json_encode($x,JSON_THROW_ON_ERROR);exit;}
$method=$_SERVER['REQUEST_METHOD']??'';
if($method==='POST'){
 $stage='REQUEST';
 try{
  aq_pk_require(($_SERVER['HTTP_ORIGIN']??'')===AQ_PK_ORIGIN&&is_string($_SESSION['csrf']??null)&&hash_equals($_SESSION['csrf'],$_SERVER['HTTP_X_CSRF_TOKEN']??'')&&preg_match('/\Aapplication\/json(?:\s*;|\z)/i',$_SERVER['CONTENT_TYPE']??'')===1);
  $raw=file_get_contents('php://input',false,null,0,32769);aq_pk_require(is_string($raw)&&strlen($raw)<=32768);$in=json_decode($raw,true,16,JSON_THROW_ON_ERROR);
  $state=$_SESSION['state']??null;$now=time();$stage='STATE';aq_pk_require(AveReaderSsoV57::hex($state)&&is_int($_SESSION['until']??null)&&$_SESSION['until']>$now);
  $auth=stored_read('auth');$s=aq_pk_record($auth,stored_read('passkeys'));$rev=aq_auth_tag($auth);
  $stage='READY';aq_pk_require(is_array($auth)&&aq_mfa_enabled($auth)&&function_exists('openssl_verify')&&function_exists('mb_strlen')&&count($s['keys'])>0&&is_string($s['user']??null));
  $_SESSION['attempts']=(int)($_SESSION['attempts']??0)+1;$stage='RATE';aq_pk_require($_SESSION['attempts']<=8);
  if(($in['action']??null)==='begin'){
   $stage='BEGIN';$engine=aq_pk_engine();$ids=array_values(array_map(fn($k)=>aq_pk_decode($k['id'],1024),$s['keys']));
   $args=$engine->getGetArgs($ids,AQ_PK_TTL,true,true,true,true,true,true);
   aq_pk_challenge($_SESSION,'get',$rev,$engine->getChallenge()->getBinaryString());$_SESSION['pk_pending']['user']=$s['user'];
   reply(['ok'=>true,'options'=>$args]);
  }
  if(($in['action']??null)==='finish'){
   $stage='ASSERTION';$pending=$_SESSION['pk_pending']??[];$challenge=aq_pk_take($_SESSION,'get',$rev);
   $client=json_decode(aq_pk_decode($in['clientDataJSON']??null,4096),true,16,JSON_THROW_ON_ERROR);aq_pk_require(in_array($client['origin']??null,aq_pk_origins(),true));
   aq_pk_lock(function()use($rev,$in,$challenge,$pending){
    $latest=stored_read('auth');aq_pk_require(is_array($latest)&&hash_equals($rev,aq_auth_tag($latest)));
    $s=aq_pk_record($latest,stored_read('passkeys'));$id=aq_pk_encode(aq_pk_decode($in['id']??null,1024));
    aq_pk_require(isset($s['keys'][$id],$s['user'])&&hash_equals($s['user'],(string)($pending['user']??'')));
    $s['keys'][$id]['counter']=aq_pk_assertion($in,$s['keys'][$id],$s['user'],$challenge);
    aq_pk_require(stored_write('passkeys',$s));
   });
   $latest=stored_read('auth');aq_pk_require(is_array($latest)&&hash_equals($rev,aq_auth_tag($latest)));
   $stage='GRANT';$key=hex2bin(require __DIR__.'/_store/reader-sso-key-v57.php');aq_pk_require(is_string($key)&&strlen($key)===32);
   $grant=AveReaderSsoV57::mint($key,$state,time());
   $_SESSION=[];session_destroy();
   reply(['ok'=>true,'grant'=>$grant]);
  }
  throw new RuntimeException('Action denied');
 }catch(Throwable){unset($_SESSION['pk_pending']);reply(['ok'=>false,'stage'=>$stage],403);}
}
if($method!=='GET'||!AveReaderSsoV57::hex($_GET['state']??null)){http_response_code(400);exit('Invalid reader login request');}
session_regenerate_id(true);$_SESSION=['state'=>$_GET['state'],'until'=>time()+300,'csrf'=>bin2hex(random_bytes(24)),'attempts'=>0];
?><!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AVE · 阅读器通行密钥认证</title><link rel="stylesheet" href="/common.css"><script defer src="/reader-passkey-v59.js"></script></head><body><main class="wrap"><section class="hero"><h1>使用 AVE 通行密钥</h1><p>仅授权登录私人英语阅读器，不登录管理员后台。</p></section><section class="panel stack" id="pk-panel" data-csrf="<?=htmlspecialchars($_SESSION['csrf'],ENT_QUOTES,'UTF-8')?>"><label id="route-label" hidden>凭证通道<select id="route"><option value="web">标准 WebAuthn</option><option value="native">Orbit 原生凭证</option></select></label><p id="capabilities" class="hint" role="status"></p><button class="btn ghost" id="recheck" type="button">重新检测凭证通道</button><button class="btn primary" id="prepare" type="button" disabled>准备通行密钥验证</button><button class="btn primary" id="verify" type="button" disabled>使用系统指纹 / PIN</button><p id="status" role="status">请在当前 AVENQIR 域名验证已登记的凭证。</p><a href="https://practice-ave.claua.de/reader-learn-v59.php">取消并返回阅读器</a></section></main></body></html>
