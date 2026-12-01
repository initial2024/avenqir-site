<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Content-Type: application/json; charset=utf-8');header('Cache-Control: private, no-store');header('X-Content-Type-Options: nosniff');header('Referrer-Policy: no-referrer');header('X-Frame-Options: DENY');header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");
function stop(int $status,string $error):never{http_response_code($status);echo json_encode(['ok'=>false,'error'=>$error]);exit;}
try{
    if(strtolower($_SERVER['HTTP_HOST']??'')!=='practice-ave.claua.de'||!in_array($_SERVER['HTTPS']??'',['on','1'],true))stop(403,'HOST_INVALID');
    if(($_SERVER['REQUEST_METHOD']??'')!=='POST')stop(405,'POST_REQUIRED');
    if(($_SERVER['HTTP_ORIGIN']??'')!=='https://practice-ave.claua.de')stop(403,'ORIGIN_DENIED');
    if(!preg_match('/\Aapplication\/json(?:\s*;|\z)/i',$_SERVER['CONTENT_TYPE']??''))stop(415,'JSON_REQUIRED');
    $raw=file_get_contents('php://input',false,null,0,257);
    if(strlen($raw)>256||json_decode($raw,true)!==['op'=>'sync_deployed_candidates'])stop(400,'FIXED_OPERATION_REQUIRED');
    $root=realpath($_SERVER['DOCUMENT_ROOT']??'');$core=realpath(__DIR__.'/reader-core');
    if(!$root||$root!==realpath(__DIR__)||$core!==$root.'/reader-core'||is_link(__DIR__.'/reader-core'))stop(503,'PATH_INVALID');
    define('AVE_READER_INTERNAL',true);require $core.'/Http.php';
    $cfg=require $core.'/config.php';
    if(($cfg['enabled']??null)!==true||($cfg['origin']??null)!=='https://practice-ave.claua.de'||($cfg['owner']??null)!=='reader-owner')stop(503,'CONFIG_INVALID');
    $std=$_SERVER['HTTP_AUTHORIZATION']??($_SERVER['REDIRECT_HTTP_AUTHORIZATION']??'');
    $alt=$_SERVER['HTTP_X_AVE_READER_AUTHORIZATION']??'';
    if($std!==''&&$alt!==''&&!hash_equals($std,$alt))stop(401,'AUTH_REQUIRED');
    $actor=AveReader\Http::authenticate($cfg['tokens'],$std!==''?$std:$alt);
    if($actor!==['id'=>'reader-learner','role'=>'learner'])stop(403,'LEARNER_REQUIRED');
    require $core.'/DeploymentBankV55.php';
    $batch=require $core.'/bank-deployment-v55.php';
    $key=hex2bin($cfg['review_key_hex']);
    if($key===false||strlen($key)<32)stop(503,'CONFIG_INVALID');
    $pdo=new PDO($cfg['dsn'],$cfg['db_user'],$cfg['db_password']);
    $r=AveReader\DeploymentBankV55::execute(new AveReader\MysqlStore($pdo),$key,$cfg['owner'],$batch);
    echo json_encode(['ok'=>true,'data'=>$r]);
}catch(AveReader\Fault $e){stop($e->status,$e->getMessage());}
catch(DomainException $e){$allowed=['BATCH_INVALID','BATCH_SIGNATURE_INVALID','BATCH_SCOPE_INVALID','BATCH_PACKET_INVALID','BATCH_DUPLICATE','AUTHORITY_CONFIG_MISMATCH','IMMUTABLE_CONTENT_CONFLICT','IMPORT_RECEIPT_INVALID','BATCH_READBACK_MISMATCH','HISTORY_MUTATION_DENIED'];stop(409,in_array($e->getMessage(),$allowed,true)?$e->getMessage():'SYNC_REJECTED');}
catch(Throwable){stop(503,'SYNC_UNAVAILABLE');}
