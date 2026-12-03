<?php
declare(strict_types=1);
define('AVE_READER_INTERNAL',true);
$dir=sys_get_temp_dir().'/ave-r2-'.bin2hex(random_bytes(6));mkdir($dir,0700);
function ok(bool $b,string $m):void{if(!$b)throw new RuntimeException($m);}
try{
 $bundle=json_decode(file_get_contents(__DIR__.'/../v4/payload.json'),true);
 foreach($bundle['files'] as $f)if(str_starts_with($f['path'],'ave-reader-private/src/'))file_put_contents($dir.'/'.basename($f['path']),base64_decode($f['base64'],true));
 copy(__DIR__.'/../v61/Service.php',$dir.'/Service.php');
 copy(__DIR__.'/../v55/DeploymentBankV55.php',$dir.'/DeploymentBankV55.php');
 copy(__DIR__.'/../v56/DeploymentReviewV56.php',$dir.'/DeploymentReviewV56.php');
 copy(__DIR__.'/DeploymentReviewV61R2.php',$dir.'/DeploymentReviewV61R2.php');
 require $dir.'/DeploymentReviewV61R2.php';require $dir.'/DeploymentReviewV56.php';
 $key=str_repeat('Q',32);$owner='reader-owner';$f=$dir.'/state.json';$initial=\AveReader\Service::blank($owner);file_put_contents($f,json_encode($initial));$store=new \AveReader\FixtureStore($f);
 $p=json_decode(file_get_contents(__DIR__.'/../bank/packets/eng1-20261124-biodiversity-01.json'),true);
 $a=json_decode(file_get_contents(__DIR__.'/../review-work/eng1-20261124-biodiversity-01-audit-20261203.json'),true);
 $envelope=function(string $class,array $p,array $a)use($key,$owner){$raw=json_encode(['batch'=>$class::BATCH,'purpose'=>'reviewed_candidate_publish_only','owner'=>$owner,'packet'=>$p,'records'=>$a['records']],JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);return ['payload'=>base64_encode($raw),'signature'=>hash_hmac('sha256',$class::DOMAIN."\0".$raw,$key)];};
 $grant=$envelope(\AveReader\DeploymentReviewV61R2::class,$p,$a);
 try{\AveReader\DeploymentReviewV61R2::apply($store,$key,$owner,$grant);throw new RuntimeException('Missing candidate created');}catch(DomainException $e){ok($e->getMessage()==='REVIEW_IMMUTABLE_CONFLICT','missing candidate');}
 $svc=new \AveReader\Service($store,$key,$owner,'Asia/Shanghai');
 $svc->call(['id'=>'reader-bank-deployer-v55','role'=>'author'],'import',['packet'=>$p]);
 $first=json_decode(file_get_contents(__DIR__.'/../review-work/eng1-20261130-literacy-02.json'),true);
 $firstAudit=json_decode(file_get_contents(__DIR__.'/../review-work/eng1-20261130-literacy-02-audit.json'),true);
 \AveReader\DeploymentReviewV56::apply($store,$key,$owner,$envelope(\AveReader\DeploymentReviewV56::class,$first,$firstAudit));
 $before=json_decode(file_get_contents($f),true);
 $bad=$grant;$bad['signature']=str_repeat('0',64);
 try{\AveReader\DeploymentReviewV61R2::apply($store,$key,$owner,$bad);throw new RuntimeException('Tampering accepted');}catch(DomainException $e){ok($e->getMessage()==='REVIEW_GRANT_SIGNATURE','signature');}
 ok(json_decode(file_get_contents($f),true)===$before,'tamper write');
 $r=\AveReader\DeploymentReviewV61R2::apply($store,$key,$owner,$grant);ok($r['approved']===1&&$r['newly_published']===1,'native publication');
 $after=json_decode(file_get_contents($f),true);ok($after['inventory'][$p['id']]['status']==='approved','approved');
 foreach(['history','issued','history_verified','level'] as $k)ok($after[$k]===$before[$k],'history mutation');
 ok($after['inventory'][$first['id']]===$before['inventory'][$first['id']],'first packet changed');
 $status=$svc->call(['id'=>'reader-learner','role'=>'learner'],'status',[],'2026-12-03');
 ok($status['inventory']['L4']===2&&$status['decision']['reason']==='AUTHORITATIVE_HISTORY_UNVERIFIED','stock or history gate');
 $r=\AveReader\DeploymentReviewV61R2::apply($store,$key,$owner,$grant);ok($r['newly_published']===0&&json_decode(file_get_contents($f),true)===$after,'idempotent');
 $withdrawn=$before;$withdrawn['inventory'][$p['id']]['status']='withdrawn';file_put_contents($f,json_encode($withdrawn));
 try{\AveReader\DeploymentReviewV61R2::apply($store,$key,$owner,$grant);throw new RuntimeException('Withdrawn published');}catch(DomainException $e){ok($e->getMessage()==='REVIEW_ALREADY_ASSIGNED_OR_WITHDRAWN','withdrawn denied');}
 ok(json_decode(file_get_contents($f),true)===$withdrawn,'withdrawal mutation');
 echo "V61_R2_NATIVE_TWO_APPROVED_HISTORY_UNCHANGED_REPLAY_WITHDRAWAL_PASS\n";
}finally{foreach(glob($dir.'/*') as $f)unlink($f);rmdir($dir);}
