<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Cache-Control: no-store, private');header('Referrer-Policy: no-referrer');header('X-Content-Type-Options: nosniff');header('X-Frame-Options: DENY');header('X-Robots-Tag: noindex, nofollow');header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");
function out(array $data,int $status=200):never{http_response_code($status);header('Content-Type: application/json; charset=utf-8');echo json_encode($data,JSON_UNESCAPED_UNICODE|JSON_INVALID_UTF8_SUBSTITUTE);exit;}
try{
 if(strtolower($_SERVER['HTTP_HOST']??'')!=='practice-ave.claua.de'||!in_array($_SERVER['HTTPS']??'',['on','1'],true))out(['ok'=>false,'error'=>'HOST_DENIED'],403);
 $root=realpath($_SERVER['DOCUMENT_ROOT']??'');$core=realpath(__DIR__.'/reader-core');
 if(!$root||$root!==realpath(__DIR__)||$core!==$root.'/reader-core'||is_link(__DIR__.'/reader-core'))throw new RuntimeException('PATH');
 define('AVE_READER_SSO_INTERNAL',true);require $core.'/reader-sso-core-v60.php';
 ini_set('session.use_strict_mode','1');ini_set('session.use_only_cookies','1');
 session_name('AVE_PRIVATE_READER_V60');session_set_cookie_params(['lifetime'=>0,'path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Lax']);session_start();
 $now=time();$method=$_SERVER['REQUEST_METHOD']??'';
 if($method==='GET'&&($_GET['start']??null)==='1'){
  session_regenerate_id(true);$state=bin2hex(random_bytes(32));$_SESSION=['sso_pending'=>['state'=>$state,'until'=>$now+300]];
  header('Location: https://avenqir.bg5.net/reader-authorize-v61.php?state='.$state,true,303);exit;
 }
 if($method!=='POST'||($_SERVER['HTTP_ORIGIN']??'')!==AveReaderSsoV60::AUD||($_SERVER['HTTP_X_AVE_READER_SESSION']??'')!=='v57'||!preg_match('/\Aapplication\/json(?:\s*;|\z)/i',$_SERVER['CONTENT_TYPE']??''))out(['ok'=>false,'error'=>'ORIGIN_OR_METHOD_DENIED'],403);
 $raw=file_get_contents('php://input',false,null,0,262145);if(strlen($raw)>262144)out(['ok'=>false,'error'=>'BODY_TOO_LARGE'],413);
 $d=json_decode($raw,true,64,JSON_THROW_ON_ERROR);if(!is_array($d)||!is_string($d['action']??null))out(['ok'=>false,'error'=>'INVALID_REQUEST'],400);
 $action=$d['action'];
 if($action==='complete'){
  if(!is_string($d['grant']??null))out(['ok'=>false,'error'=>'GRANT_REQUIRED'],400);
  $key=hex2bin(require $core.'/reader-sso-key-v57.php');
  try{AveReaderSsoV60::consume($_SESSION,$key,$d['grant'],$now);}catch(Throwable){out(['ok'=>false,'error'=>'SSO_REJECTED'],401);}
  session_regenerate_id(true);out(['ok'=>true,'data'=>['authenticated'=>true]]);
 }
 if($action==='session'){out(['ok'=>true,'data'=>['authenticated'=>AveReaderSsoV60::valid($_SESSION,$now),'method'=>AveReaderSsoV60::valid($_SESSION,$now)?'ave-authenticated-session':null]]);}
 if($action==='logout'){$_SESSION=[];session_destroy();setcookie(session_name(),'', ['expires'=>1,'path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Lax']);out(['ok'=>true,'data'=>['logged_out'=>true]]);}
 if(!AveReaderSsoV60::valid($_SESSION,$now))out(['ok'=>false,'error'=>'SESSION_EXPIRED'],401);
 $_SESSION['last']=$now;session_write_close();
 define('AVE_READER_INTERNAL',true);require $core.'/Http.php';$cfg=require $core.'/config.php';
 if(($cfg['enabled']??null)!==true||($cfg['origin']??null)!==AveReaderSsoV60::AUD||($cfg['owner']??null)!=='reader-owner')throw new RuntimeException('CONFIG');
 $key=hex2bin($cfg['review_key_hex']);if(!is_string($key)||strlen($key)<32)throw new RuntimeException('CONFIG');
 $actor=['id'=>AveReaderSsoV60::SUBJECT,'role'=>'learner'];
 if($action==='api'){
  $op=$d['op']??null;$data=$d['data']??[];if(!is_string($op)||!AveReaderSsoV60::allowed($op)||!is_array($data))out(['ok'=>false,'error'=>'ROLE_DENIED'],403);
  if($op==='whoami')out(['ok'=>true,'data'=>$actor]);
  $store=new AveReader\MysqlStore(new PDO($cfg['dsn'],$cfg['db_user'],$cfg['db_password']));
  $svc=new AveReader\Service($store,$key,$cfg['owner'],$cfg['timezone']);
  out(['ok'=>true,'data'=>$svc->call($actor,$op,$data)]);
 }
 $store=new AveReader\MysqlStore(new PDO($cfg['dsn'],$cfg['db_user'],$cfg['db_password']));
 if($action==='bank'){require $core.'/DeploymentBankV55.php';$result=AveReader\DeploymentBankV55::execute($store,$key,$cfg['owner'],require $core.'/bank-deployment-v55.php');}
 elseif($action==='review'){require $core.'/DeploymentReviewV56.php';$result=AveReader\DeploymentReviewV56::apply($store,$key,$cfg['owner'],require $core.'/review-deployment-v56.php');}
 elseif($action==='archive'&&is_array($d['archive']??null)){require $core.'/LegacyStatArchiveV56.php';$result=AveReader\LegacyStatArchiveV56::save($store,$cfg['owner'],$d['archive']);}
 else{out(['ok'=>false,'error'=>'ROLE_DENIED'],403);}
 out(['ok'=>true,'data'=>$result]);
}catch(AveReader\Fault $e){out(['ok'=>false,'error'=>$e->getMessage()],$e->status);}catch(Throwable){out(['ok'=>false,'error'=>'SESSION_SERVICE_UNAVAILABLE'],503);}
