<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Cache-Control: private, no-store');header('Content-Type: application/json; charset=utf-8');header('X-Content-Type-Options: nosniff');header('Referrer-Policy: no-referrer');header('X-Frame-Options: DENY');header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");
function send(array $data,int $code=200):never{http_response_code($code);echo json_encode($data,JSON_UNESCAPED_UNICODE|JSON_INVALID_UTF8_SUBSTITUTE);exit;}
try{
 if(strtolower($_SERVER['HTTP_HOST']??'')!=='practice-ave.claua.de'||!in_array($_SERVER['HTTPS']??'',['on','1'],true)||($_SERVER['REQUEST_METHOD']??'')!=='POST'||($_SERVER['HTTP_ORIGIN']??'')!=='https://practice-ave.claua.de'||($_SERVER['HTTP_X_AVE_READER_SESSION']??'')!=='v61'||!preg_match('/\Aapplication\/json(?:\s*;|\z)/i',$_SERVER['CONTENT_TYPE']??''))send(['ok'=>false,'error'=>'ORIGIN_OR_METHOD_DENIED'],403);
 $root=realpath($_SERVER['DOCUMENT_ROOT']??'');$core=realpath(__DIR__.'/reader-core');if(!$root||$root!==realpath(__DIR__)||$core!==$root.'/reader-core'||is_link(__DIR__.'/reader-core'))throw new RuntimeException('PATH');
 $raw=file_get_contents('php://input',false,null,0,1025);if(strlen($raw)>1024)send(['ok'=>false,'error'=>'BODY_TOO_LARGE'],413);
 $d=json_decode($raw,true,8,JSON_THROW_ON_ERROR);if($d!==['action'=>'sync_second_review'])send(['ok'=>false,'error'=>'FIXED_OPERATION_REQUIRED'],400);
 define('AVE_READER_INTERNAL',true);require $core.'/Http.php';$cfg=require $core.'/config.php';
 if(($cfg['enabled']??null)!==true||($cfg['origin']??null)!=='https://practice-ave.claua.de'||($cfg['owner']??null)!=='reader-owner')throw new RuntimeException('CONFIG');
 $std=$_SERVER['HTTP_AUTHORIZATION']??($_SERVER['REDIRECT_HTTP_AUTHORIZATION']??'');$alt=$_SERVER['HTTP_X_AVE_READER_AUTHORIZATION']??'';
 if($std!==''&&$alt!==''&&!hash_equals($std,$alt))send(['ok'=>false,'error'=>'AUTH_REQUIRED'],401);
 if($std!==''||$alt!=='')$actor=AveReader\Http::authenticate($cfg['tokens'],$std!==''?$std:$alt);
 else{
  define('AVE_READER_SSO_INTERNAL',true);require $core.'/reader-sso-core-v60.php';
  ini_set('session.use_strict_mode','1');ini_set('session.use_only_cookies','1');
  session_name('AVE_PRIVATE_READER_V60');session_set_cookie_params(['lifetime'=>0,'path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Lax']);session_start();
  if(!AveReaderSsoV60::valid($_SESSION,time()))send(['ok'=>false,'error'=>'AUTH_REQUIRED'],401);
  $_SESSION['last']=time();session_write_close();$actor=['id'=>'reader-learner','role'=>'learner'];
 }
 $key=hex2bin($cfg['review_key_hex']);if(!is_string($key)||strlen($key)<32)throw new RuntimeException('CONFIG');
 if($actor!==['id'=>'reader-learner','role'=>'learner'])send(['ok'=>false,'error'=>'ROLE_DENIED'],403);
 require $core.'/DeploymentReviewV61R2.php';
 $store=new AveReader\MysqlStore(new PDO($cfg['dsn'],$cfg['db_user'],$cfg['db_password']));
 send(['ok'=>true,'data'=>AveReader\DeploymentReviewV61R2::apply($store,$key,$cfg['owner'],require $core.'/review-deployment-v61-r2.php')]);
}catch(AveReader\Fault $e){send(['ok'=>false,'error'=>$e->getMessage()],$e->status);}catch(Throwable){send(['ok'=>false,'error'=>'SECOND_REVIEW_SYNC_UNAVAILABLE'],503);}
