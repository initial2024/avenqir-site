<?php
declare(strict_types=1);
define('AVE_READER_INTERNAL',true);
$d=sys_get_temp_dir().'/ave61-'.bin2hex(random_bytes(6));mkdir($d);
function check(bool $ok,string $label):void{if(!$ok)throw new RuntimeException($label);}
try{
 $b=json_decode(file_get_contents(__DIR__.'/../v4/payload.json'),true);
 foreach($b['files'] as $f)if(str_starts_with($f['path'],'ave-reader-private/src/'))file_put_contents($d.'/'.basename($f['path']),base64_decode($f['base64'],true));
 foreach(['Service.php','FormalTrainingV61.php'] as $n)copy(__DIR__.'/'.$n,$d.'/'.$n);
 copy(__DIR__.'/../v55/DeploymentBankV55.php',$d.'/DeploymentBankV55.php');
 copy(__DIR__.'/../v56/DeploymentReviewV56.php',$d.'/DeploymentReviewV56.php');
 require $d.'/FormalTrainingV61.php';require $d.'/DeploymentReviewV56.php';
 $key=str_repeat('Q',32);$owner='reader-owner';$path=$d.'/state.json';$initial=\AveReader\Service::blank($owner);file_put_contents($path,json_encode($initial));$store=new \AveReader\FixtureStore($path);
 $p=json_decode(file_get_contents(__DIR__.'/../review-work/eng1-20261130-literacy-02.json'),true);
 $a=json_decode(file_get_contents(__DIR__.'/../review-work/eng1-20261130-literacy-02-audit.json'),true);
 $raw=json_encode(['batch'=>\AveReader\DeploymentReviewV56::BATCH,'purpose'=>'reviewed_candidate_publish_only','owner'=>$owner,'packet'=>$p,'records'=>$a['records']],JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
 \AveReader\DeploymentReviewV56::apply($store,$key,$owner,['payload'=>base64_encode($raw),'signature'=>hash_hmac('sha256',\AveReader\DeploymentReviewV56::DOMAIN."\0".$raw,$key)]);
 $actor=\AveReader\FormalTrainingV61::OWNER;$claim=['action'=>'claim'];$now=strtotime('2026-12-01T20:00:00+08:00');
 $run=fn($request,$at)=>\AveReader\FormalTrainingV61::run($store,$key,$owner,'Asia/Shanghai',$actor,$request,$at);
 check($run($claim,$now)['receipt']['reason']==='AUTHORITATIVE_HISTORY_UNVERIFIED','unverified lock');
 $base=['action'=>'baseline','consent'=>\AveReader\FormalTrainingV61::CONSENT,'last_practice_date'=>'2026-11-30'];
 $r=$run($base,$now);check($r['receipt']['reason']==='HOLD_COOLDOWN'&&$r['legacy_complete']===false,'baseline cooldown');
 try{$run($base,$now);throw new RuntimeException('repeat accepted');}catch(\AveReader\Fault $e){check($e->getMessage()==='BASELINE_ALREADY_PRESENT','repeat reject');}
 $svc=new \AveReader\Service($store,$key,$owner,'Asia/Shanghai');$issuer=\AveReader\FormalTrainingV61::ACTOR;
 check($svc->call($issuer,'issue',[],'2026-12-02',strtotime('2026-12-02T20:00:00+08:00'))['reason']==='HOLD_COOLDOWN','native API cooldown');
 $at=strtotime('2026-12-03T00:00:00+08:00');$r=$run($claim,$at);check($r['receipt']['action']==='ISSUED'&&$r['status']['latest']['state']==='issued','formal issue');
 $s=json_decode(file_get_contents($path),true);check(count($s['history'])===1&&count($s['issued'])===1&&$s['history'][0]['issued_at']===$at,'single snapshot');
 check($run($claim,$at)['receipt']['action']==='CONTINUE','duplicate issue');
 $exercise=$svc->call($actor,'exercise',['id'=>$p['id']],'2026-12-03',$at);foreach($exercise['packet']['questions'] as $q)check(!isset($q['answer'])&&!isset($q['analysis']),'answer isolation');
 try{\AveReader\FormalTrainingV61::run($store,$key,$owner,'Asia/Shanghai',['id'=>'other','role'=>'publisher'],$claim,$at);throw new RuntimeException('role accepted');}catch(\AveReader\Fault $e){check($e->status===403,'role denied');}
 // Test weekly cap with reviewed fixture rows, no fabricated production records.
 $later=strtotime('2026-12-09T00:00:00+08:00');
 $quota=$s;$quota['history']=[];$quota['issued']=[];
 foreach(['2026-12-03','2026-12-05','2026-12-07'] as $i=>$day){
  $quota['history'][]=['id'=>'fixture-previous-'.$i,'issued_date'=>$day,'issued_at'=>strtotime($day.'T00:00:01+08:00'),'state'=>'reviewed','difficulty'=>'L4','score'=>4,'digest'=>hash('sha256','packet'.$i),'article_digest'=>hash('sha256','article'.$i)];
 }
 file_put_contents($path,json_encode($quota));
 check($run($claim,$later+2)['receipt']['reason']==='HOLD_QUOTA','weekly quota');
 echo "V61_NATIVE_APPROVAL_BASELINE_COOLDOWN_REAL_ISSUE_DEDUP_PASS\n";
 echo "V61_ROLLING_QUOTA_PASS\n";
}finally{foreach(glob($d.'/*') as $f)unlink($f);rmdir($d);}
