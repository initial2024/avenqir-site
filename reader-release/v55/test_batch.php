<?php
declare(strict_types=1);
define('AVE_READER_INTERNAL',true);
$dir=sys_get_temp_dir().'/ave-bank-test-'.bin2hex(random_bytes(8));mkdir($dir,0700);
function ok(bool $b,string $label):void{if(!$b)throw new RuntimeException($label);}
try{
    $bundle=json_decode(file_get_contents(__DIR__.'/../v4/payload.json'),true,512,JSON_THROW_ON_ERROR);
    foreach($bundle['files'] as $f)if(str_starts_with($f['path'],'ave-reader-private/src/'))file_put_contents($dir.'/'.basename($f['path']),base64_decode($f['base64'],true));
    copy(__DIR__.'/DeploymentBankV55.php',$dir.'/DeploymentBankV55.php');require $dir.'/DeploymentBankV55.php';
    $key=str_repeat('Q',32);$owner='reader-owner';$stateFile=$dir.'/fixture.json';$s=\AveReader\Service::blank($owner);
    file_put_contents($stateFile,json_encode($s));$store=new \AveReader\FixtureStore($stateFile);
    $packets=json_decode(file_get_contents(__DIR__.'/../bank-admin-v2/reader-bank-batch-v2.json'),true,512,JSON_THROW_ON_ERROR)['packets'];
    $raw=json_encode(['batch'=>\AveReader\DeploymentBankV55::BATCH,'purpose'=>'candidate_import_only','owner'=>$owner,'packets'=>$packets],JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
    $env=['payload'=>base64_encode($raw),'signature'=>hash_hmac('sha256',\AveReader\DeploymentBankV55::DOMAIN."\0".$raw,$key)];
    $bad=$env;$bad['signature']=str_repeat('0',64);
    try{\AveReader\DeploymentBankV55::execute($store,$key,$owner,$bad);throw new RuntimeException('Tamper accepted');}catch(DomainException $e){ok($e->getMessage()==='BATCH_SIGNATURE_INVALID','bad signature rejected');}
    ok(json_decode(file_get_contents($stateFile),true)===$s,'tamper write');
    $r=\AveReader\DeploymentBankV55::execute($store,$key,$owner,$env);ok($r['imported']===5&&$r['confirmed']===5,'import');
    $after=json_decode(file_get_contents($stateFile),true);ok(count($after['inventory'])===5&&count($after['audit'])===5,'count/audit');
    foreach($after['inventory'] as $row)ok($row['status']==='candidate'&&$row['reviews']===[]&&$row['author']===\AveReader\DeploymentBankV55::ACTOR,'scope');
    foreach(['history','issued','history_verified','level'] as $field)ok($after[$field]===$s[$field],'history changed');
    $r=\AveReader\DeploymentBankV55::execute($store,$key,$owner,$env);ok($r['imported']===0&&$r['confirmed']===5,'idempotency');ok(json_decode(file_get_contents($stateFile),true)===$after,'duplicate write');
    $broken=$s;$id=$packets[4]['id'];$wrong=$after['inventory'][$id];$wrong['packet']['title'].=' conflict';$broken['inventory'][$id]=$wrong;
    file_put_contents($stateFile,json_encode($broken));
    try{\AveReader\DeploymentBankV55::execute($store,$key,$owner,$env);throw new RuntimeException('Conflict accepted');}catch(DomainException $e){ok($e->getMessage()==='IMMUTABLE_CONTENT_CONFLICT','conflict rejected');}
    ok(json_decode(file_get_contents($stateFile),true)===$broken,'conflict partial write');
    echo "V55_SIGNED_BATCH_ATOMIC_IDEMPOTENT_PASS\n";
}finally{foreach(glob($dir.'/*') as $f)unlink($f);rmdir($dir);}
