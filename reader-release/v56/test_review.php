<?php
declare(strict_types=1);
define('AVE_READER_INTERNAL',true);
$dir=sys_get_temp_dir().'/ave-review-test-'.bin2hex(random_bytes(8));mkdir($dir,0700);
function ok(bool $b,string $label):void{if(!$b)throw new RuntimeException($label);}
try{
 $bundle=json_decode(file_get_contents(__DIR__.'/../v4/payload.json'),true,512,JSON_THROW_ON_ERROR);
 foreach($bundle['files'] as $f)if(str_starts_with($f['path'],'ave-reader-private/src/'))file_put_contents($dir.'/'.basename($f['path']),base64_decode($f['base64'],true));
 copy(__DIR__.'/../v55/DeploymentBankV55.php',$dir.'/DeploymentBankV55.php');copy(__DIR__.'/DeploymentReviewV56.php',$dir.'/DeploymentReviewV56.php');copy(__DIR__.'/LegacyStatArchiveV56.php',$dir.'/LegacyStatArchiveV56.php');require $dir.'/DeploymentReviewV56.php';require $dir.'/LegacyStatArchiveV56.php';
 $p=json_decode(file_get_contents(__DIR__.'/../review-work/eng1-20261130-literacy-02.json'),true,512,JSON_THROW_ON_ERROR);$a=json_decode(file_get_contents(__DIR__.'/../review-work/eng1-20261130-literacy-02-audit.json'),true,512,JSON_THROW_ON_ERROR);
 $key=str_repeat('Q',32);$owner='reader-owner';$f=$dir.'/state.json';$initial=\AveReader\Service::blank($owner);file_put_contents($f,json_encode($initial));$store=new \AveReader\FixtureStore($f);
 $raw=json_encode(['batch'=>\AveReader\DeploymentReviewV56::BATCH,'purpose'=>'reviewed_candidate_publish_only','owner'=>$owner,'packet'=>$p,'records'=>$a['records']],JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
 $env=['payload'=>base64_encode($raw),'signature'=>hash_hmac('sha256',\AveReader\DeploymentReviewV56::DOMAIN."\0".$raw,$key)];$bad=$env;$bad['signature']=str_repeat('0',64);
 try{\AveReader\DeploymentReviewV56::apply($store,$key,$owner,$bad);throw new RuntimeException('Tamper accepted');}catch(DomainException $e){ok($e->getMessage()==='REVIEW_GRANT_SIGNATURE','signature');}
 ok(json_decode(file_get_contents($f),true)===$initial,'tamper write');
 $r=\AveReader\DeploymentReviewV56::apply($store,$key,$owner,$env);ok($r['approved']===1&&$r['newly_published']===1,'publish');
 $after=json_decode(file_get_contents($f),true);$row=$after['inventory'][$p['id']];ok($row['status']==='approved'&&count($row['reviews'])===3&&\AveReader\Quality::approved($p,$row['author'],$row['reviews'],$key),'native gate');
 foreach(['history','issued','history_verified','level'] as $k)ok($after[$k]===$initial[$k],'history changed');
 $r=\AveReader\DeploymentReviewV56::apply($store,$key,$owner,$env);ok($r['newly_published']===0&&json_decode(file_get_contents($f),true)===$after,'idempotent');
 $svc=new \AveReader\Service($store,$key,$owner);$status=$svc->call(['id'=>'reader-learner','role'=>'learner'],'status',[],'2026-12-01');ok($status['inventory']['L4']===1&&$status['decision']['reason']==='AUTHORITATIVE_HISTORY_UNVERIFIED','history gate');
 $archive=['schema'=>'ave-legacy-stat-archive-v1','source'=>'https://english.claua.de','completeKeyListing'=>true,'recordCount'=>2,'stats'=>[['exerciseId'=>'synthetic-test','exerciseType'=>'reading','objectiveTotal'=>1,'objectiveScore'=>1,'questionCount'=>1,'perQuestion'=>[['index'=>1,'isCorrect'=>true,'selectedOption'=>'A','correctOption'=>'A']]]],'snapshots'=>[['exerciseId'=>'synthetic-test','questionCount'=>1]]];
 $res=\AveReader\LegacyStatArchiveV56::save($store,$owner,$archive);ok($res['stored']===true&&$res['history_verified']===false,'archive');$saved=json_decode(file_get_contents($f),true);
 ok($saved['legacy_stat_archive']['archive']===$archive,'archive readback');foreach(['history','issued','history_verified','level','inventory'] as $k)ok($saved[$k]===$after[$k],'archive mutation');
 $res=\AveReader\LegacyStatArchiveV56::save($store,$owner,$archive);ok(json_decode(file_get_contents($f),true)===$saved,'archive idempotent');
 echo "V56_NATIVE_REVIEW_GATE_AND_ARCHIVE_PASS\n";
}finally{foreach(glob($dir.'/*') as $f)unlink($f);rmdir($dir);}
