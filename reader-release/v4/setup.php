<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Cache-Control: no-store, private');header('X-Content-Type-Options: nosniff');header('Referrer-Policy: same-origin');header('X-Frame-Options: DENY');header('X-Robots-Tag: noindex,nofollow');header("Content-Security-Policy: default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
header('Content-Type: text/html; charset=utf-8');
function stop(string $s,int $n=503):never{http_response_code($n);exit($s);}
if(PHP_VERSION_ID<80100||!in_array($_SERVER['HTTPS']??'', ['on','1'],true)||strtolower($_SERVER['HTTP_HOST']??'')!=='practice-ave.claua.de')stop('Host or PHP unavailable',403);
$root=realpath($_SERVER['DOCUMENT_ROOT']??'');$here=realpath(__DIR__);$private=realpath(dirname(__DIR__).'/ave-reader-private');
if(!$root||$root!==$here||!$private||dirname($private)!==dirname($root)||$private===$root||str_starts_with($private,$root.DIRECTORY_SEPARATOR))stop('Private path unavailable');
if(!is_readable($private.'/config.php'))stop('等待 FTPS 配置阶段；无需 PHP 写文件。');
require $private.'/src/Install.php';
use AveReader\Install;
try{$cfg=require $private.'/config.php';if(($cfg['enabled']??false)!==true||($cfg['origin']??'')!==Install::ORIGIN||!is_string($cfg['setup_sha256']??null))stop('Configuration unavailable');}catch(Throwable){stop('Configuration unavailable');}
$method=$_SERVER['REQUEST_METHOD']??'';
if($method==='POST'){
 if(isset($_SERVER['HTTP_ORIGIN'])&&!in_array($_SERVER['HTTP_ORIGIN'],[Install::ORIGIN,'null'],true))stop('来源错误',403);
 if(isset($_SERVER['HTTP_SEC_FETCH_SITE'])&&!in_array($_SERVER['HTTP_SEC_FETCH_SITE'],['same-origin','none'],true))stop('跨站请求拒绝',403);
 $token=$_POST['setup_token']??null;
 if(!is_string($token)||!Install::tokenValid($token,$cfg['setup_sha256']))stop('授权失败',403);
 if(($_POST['confirm']??null)!=='yes')stop('请确认空数据库',400);
 try{
  $pdo=new PDO($cfg['dsn'],$cfg['db_user'],$cfg['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
  $lock='ave4-'.substr(hash('sha256',$cfg['dsn']),0,48);
  $q=$pdo->prepare('SELECT GET_LOCK(?, 5)');$q->execute([$lock]);if((int)$q->fetchColumn()!==1)stop('数据库初始化锁不可用',409);
  try{Install::initialize($pdo,$cfg['owner']);}
  finally{$q=$pdo->prepare('SELECT RELEASE_LOCK(?)');$q->execute([$lock]);}
 }catch(Throwable $e){if($e instanceof RuntimeException&&$e->getMessage()==='DATABASE_NOT_EMPTY')stop('数据库非空，拒绝再次初始化。',409);stop('数据库初始化未确认。不要删除已有表，先核查。');}
 exit('<h1>初始化成功</h1><p>历史数据尚未核验，正式发卷仍禁止。</p><a href="index.php">进入工作台</a>');
}
if($method!=='GET')stop('Method denied',405);
?><!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AVE 数据库初始化</title><h1>AVE 数据库初始化</h1><p>配置只读，初始化仅写独立 MySQL。</p><form method="post" autocomplete="off"><label>新安装令牌 <input type="password" name="setup_token" minlength="64" maxlength="64" required></label><p><label><input type="checkbox" name="confirm" value="yes" required> 确认为专门新建空数据库</label></p><button>初始化</button></form></html>
