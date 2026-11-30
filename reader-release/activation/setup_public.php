<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Cache-Control: no-store, private');header('X-Content-Type-Options: nosniff');header('Referrer-Policy: same-origin');header('X-Frame-Options: DENY');header('X-Robots-Tag: noindex,nofollow');
header("Content-Security-Policy: default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
header('Content-Type: text/html; charset=utf-8');
function stop(string $s,int $n=503):never{http_response_code($n);exit($s);}
if(PHP_VERSION_ID<80100||!in_array($_SERVER['HTTPS']??'', ['on','1'],true)||strtolower($_SERVER['HTTP_HOST']??'')!=='practice-ave.claua.de')stop('Host or PHP unavailable',403);
$root=realpath($_SERVER['DOCUMENT_ROOT']??'');$core=realpath(__DIR__.'/reader-core');
if(!$root||$root!==realpath(__DIR__)||$core!==$root.'/reader-core'||is_link(__DIR__.'/reader-core'))stop('Protected path unavailable');
if(!is_readable($core.'/config.php'))stop('等待 GitHub 私密配置部署。');
define('AVE_READER_INTERNAL',true);
require $core.'/Install.php';
use AveReader\Install;
use AveReader\Service;
try{$cfg=require $core.'/config.php';if(($cfg['enabled']??false)!==true||($cfg['origin']??'')!==Install::ORIGIN||!is_string($cfg['setup_sha256']??null))stop('Configuration unavailable');}catch(Throwable){stop('Configuration unavailable');}
$method=$_SERVER['REQUEST_METHOD']??'';
if($method==='POST'){
 if(isset($_SERVER['HTTP_ORIGIN'])&&!in_array($_SERVER['HTTP_ORIGIN'],[Install::ORIGIN,'null'],true))stop('来源错误',403);
 if(isset($_SERVER['HTTP_SEC_FETCH_SITE'])&&!in_array($_SERVER['HTTP_SEC_FETCH_SITE'],['same-origin','none'],true))stop('跨站请求拒绝',403);
 $seed=$_POST['setup_token']??null;
 if(!is_string($seed)||!Install::tokenValid($seed,$cfg['setup_sha256']))stop('授权失败',403);
 if(($_POST['confirm']??null)!=='yes')stop('请确认空数据库',400);
 try{
  $pdo=new PDO($cfg['dsn'],$cfg['db_user'],$cfg['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
  $lock='ave4-'.substr(hash('sha256',$cfg['dsn']),0,48);
  $q=$pdo->prepare('SELECT GET_LOCK(?, 5)');$q->execute([$lock]);if((int)$q->fetchColumn()!==1)stop('数据库初始化锁不可用',409);
  try{Install::initialize($pdo,$cfg['owner']);}
  finally{$q=$pdo->prepare('SELECT RELEASE_LOCK(?)');$q->execute([$lock]);}
 }catch(Throwable $e){if($e instanceof RuntimeException&&$e->getMessage()==='DATABASE_NOT_EMPTY')stop('数据库非空，拒绝再次初始化。',409);stop('数据库初始化未确认。不要删除已有表，先核查。');}
 echo '<h1>初始化成功</h1><p>历史数据尚未核验，正式发卷仍禁止。请保存角色令牌，不要分享。</p><pre>';
 foreach(Service::ROLES as $role){$token=hash_hmac('sha256','ave-reader-v4:role:'.$role,hex2bin($seed));echo htmlspecialchars($role.': '.$token,ENT_QUOTES,'UTF-8')."\n";}
 exit('</pre><a href="reader-v44.php">进入工作台</a>');
}
if($method!=='GET')stop('Method denied',405);
?><!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AVE 数据库初始化</title><h1>AVE 数据库初始化</h1><p>配置只读，初始化仅写独立 MySQL。</p><form method="post" autocomplete="off"><label>你在 GitHub Secret 中保存的 seed <input type="password" name="setup_token" minlength="64" maxlength="64" required></label><p><label><input type="checkbox" name="confirm" value="yes" required> 确认为专门新建空数据库</label></p><button>初始化</button></form></html>
