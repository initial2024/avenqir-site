<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Cache-Control: private, no-store');header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');header('Referrer-Policy: no-referrer');
header('X-Frame-Options: DENY');header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");
function deviceReply(array $data,int $status=200):never{http_response_code($status);echo json_encode($data,JSON_UNESCAPED_UNICODE);exit;}
function deviceCookie(string $name,string $value,int $expires):void {
 if(!setcookie($name,$value,['expires'=>$expires,'path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Strict']))throw new RuntimeException('COOKIE_WRITE_FAILED');
}
function startReaderSession():void {
 ini_set('session.use_strict_mode','1');ini_set('session.use_only_cookies','1');
 session_name('AVE_PRIVATE_READER_V60');session_set_cookie_params(['lifetime'=>0,'path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Lax']);
 if(!session_start())throw new RuntimeException('SESSION_START_FAILED');
}
function rejectDeviceResume(string $name,bool $expireCookie):never {
 if(isset($_COOKIE['AVE_PRIVATE_READER_V60'])){
  startReaderSession();
  if(($_SESSION['reader_device_v61']??false)===true){
   $_SESSION=[];session_destroy();
   setcookie(session_name(),'', ['expires'=>1,'path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Lax']);
  }else{session_write_close();}
 }
 if($expireCookie)deviceCookie($name,'',1);
 deviceReply(['ok'=>true,'data'=>['remembered'=>false]]);
}
try {
 $host='practice-ave.claua.de';
 if(strtolower($_SERVER['HTTP_HOST']??'')!==$host||!in_array($_SERVER['HTTPS']??'',['on','1'],true)||($_SERVER['REQUEST_METHOD']??'')!=='POST'||($_SERVER['HTTP_ORIGIN']??'')!=='https://'.$host||($_SERVER['HTTP_X_AVE_READER_SESSION']??'')!=='v61-device'||!preg_match('/\Aapplication\/json(?:\s*;|\z)/i',$_SERVER['CONTENT_TYPE']??''))deviceReply(['ok'=>false,'error'=>'ORIGIN_OR_METHOD_DENIED'],403);
 $raw=file_get_contents('php://input',false,null,0,513);
 if(!is_string($raw)||strlen($raw)>512)deviceReply(['ok'=>false,'error'=>'DEVICE_BAD_REQUEST'],400);
 $d=json_decode($raw,true,5,JSON_THROW_ON_ERROR);$action=$d['action']??null;
 if(!is_array($d)||!in_array($action,['enable','resume','forget'],true)||count($d)!==($action==='enable'?2:1))deviceReply(['ok'=>false,'error'=>'DEVICE_BAD_REQUEST'],400);
 $days=$d['days']??null;
 if($action==='enable'&&(!is_int($days)||!in_array($days,[7,30],true)))deviceReply(['ok'=>false,'error'=>'UNSUPPORTED_DEVICE_DURATION'],422);
 $root=realpath($_SERVER['DOCUMENT_ROOT']??'');$core=realpath(__DIR__.'/reader-core');
 if(!$root||$root!==realpath(__DIR__)||$core!==$root.'/reader-core'||is_link(__DIR__.'/reader-core'))throw new RuntimeException('PATH');
 define('AVE_READER_INTERNAL',true);define('AVE_READER_SSO_INTERNAL',true);
 require $core.'/Http.php';require $core.'/ReaderDeviceV61.php';require $core.'/reader-sso-core-v60.php';
 $cookieName=AveReader\ReaderDeviceV61::COOKIE;$cookie=$_COOKIE[$cookieName]??null;
 $now=time();
 if($action==='resume'&&!AveReader\ReaderDeviceV61::validCookie($cookie))rejectDeviceResume($cookieName,false);
 if($action==='forget'&&!AveReader\ReaderDeviceV61::validCookie($cookie))deviceReply(['ok'=>true,'data'=>['forgotten'=>true]]);
 $cfg=require $core.'/config.php';
 if(($cfg['enabled']??null)!==true||($cfg['origin']??null)!=='https://'.$host||($cfg['owner']??null)!=='reader-owner')throw new RuntimeException('CONFIG');
 if($action==='enable'){
  $std=$_SERVER['HTTP_AUTHORIZATION']??($_SERVER['REDIRECT_HTTP_AUTHORIZATION']??'');
  $alt=$_SERVER['HTTP_X_AVE_READER_AUTHORIZATION']??'';
  if($std!==''&&$alt!==''&&!hash_equals($std,$alt))deviceReply(['ok'=>false,'error'=>'AUTH_REQUIRED'],401);
  $actor=AveReader\Http::authenticate($cfg['tokens'],$std!==''?$std:$alt);
  if($actor!==['id'=>'reader-learner','role'=>'learner'])deviceReply(['ok'=>false,'error'=>'ROLE_DENIED'],403);
 }
 $db=new PDO($cfg['dsn'],$cfg['db_user'],$cfg['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
 if($action==='forget'){
  AveReader\ReaderDeviceV61::forget($db,$cookie);
  deviceCookie($cookieName,'',1);deviceReply(['ok'=>true,'data'=>['forgotten'=>true]]);
 }
 try{$tag=AveReader\ReaderDeviceV61::credentialTag($cfg);}
 catch(AveReader\Fault $e){if($action==='resume')rejectDeviceResume($cookieName,true);throw $e;}
 if($action==='enable'){
  [$newCookie,$expiry]=AveReader\ReaderDeviceV61::remember($db,$tag,$now,$cookie,$days);
 }else{
  $expiry=AveReader\ReaderDeviceV61::expiry($db,$cookie,$tag,$now);
  if($expiry===null)rejectDeviceResume($cookieName,true);
 }
 startReaderSession();
 if($action==='enable')deviceCookie($cookieName,$newCookie,$expiry);
 if($action==='resume'&&AveReaderSsoV60::valid($_SESSION,$now)&&($_SESSION['reader_device_v61']??false)!==true){
  session_write_close();deviceReply(['ok'=>true,'data'=>['remembered'=>true,'mode'=>'existing_ave']]);
 }
 if($action==='enable'||!AveReaderSsoV60::valid($_SESSION,$now)){
  if(!session_regenerate_id(true))throw new RuntimeException('SESSION_ROTATION_FAILED');
  $_SESSION=AveReader\ReaderDeviceV61::shortSession($now,$expiry);
 }
 session_write_close();
 deviceReply(['ok'=>true,'data'=>['remembered'=>true,'mode'=>'learner_device','expires_at'=>$expiry]]);
}catch(AveReader\Fault $e){deviceReply(['ok'=>false,'error'=>$e->getMessage()],$e->status);}
catch(JsonException){deviceReply(['ok'=>false,'error'=>'DEVICE_BAD_REQUEST'],400);}
catch(Throwable){deviceReply(['ok'=>false,'error'=>'READER_DEVICE_UNAVAILABLE'],503);}
