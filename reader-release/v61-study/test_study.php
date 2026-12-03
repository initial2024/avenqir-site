<?php
declare(strict_types=1);
define('AVE_READER_INTERNAL',true);
$d=sys_get_temp_dir().'/ave-study-'.bin2hex(random_bytes(6));mkdir($d,0700);
function ok(bool $v,string $m):void{if(!$v)throw new RuntimeException($m);}
try{
 $b=json_decode(file_get_contents(__DIR__.'/../v4/payload.json'),true);
 foreach($b['files'] as $f)if(str_starts_with($f['path'],'ave-reader-private/src/'))file_put_contents($d.'/'.basename($f['path']),base64_decode($f['base64'],true));
 foreach(['../v61/Service.php','../v55/DeploymentBankV55.php','StudySyncV61.php'] as $f)copy(__DIR__.'/'.$f,$d.'/'.basename($f));
 require $d.'/StudySyncV61.php';$p=json_decode(file_get_contents(__DIR__.'/../review-work/eng1-20261130-literacy-02.json'),true);
 $id=$p['id'];$key=str_repeat('Q',32);$owner='reader-owner';$s=\AveReader\Service::blank($owner);$s['history_verified']=true;$s['issued'][$id]=$p;
 $s['history'][]=['id'=>$id,'state'=>'issued','issued_date'=>'2026-12-03','difficulty'=>'L4','digest'=>\AveReader\Quality::digest($p),'article_digest'=>hash('sha256',$p['article'])];
 $f=$d.'/state.json';file_put_contents($f,json_encode($s));$store=new \AveReader\FixtureStore($f);
 $a=['id'=>'reader-learner','role'=>'learner'];$run=fn($q)=>\AveReader\StudySyncV61::run($store,$key,$owner,'Asia/Shanghai',$a,$q+['id'=>$id]);
 $progress=['marks'=>[],'qMarks'=>[],'studyItems'=>[],'confidence'=>[1=>3],'startedAt'=>null,'reading'=>['elapsedMs'=>1200,'runningSince'=>null],'qTimers'=>[],'paragraphMs'=>[],'evidence'=>[],'activeQuestion'=>1];
 ok($run(['action'=>'get'])['revision']===0,'initial');
 $save=['action'=>'save','revision'=>0,'progress'=>$progress,'answers'=>[1=>'A'],'marks'=>[]];$r=$run($save);ok($r['revision']===1,'save');
 $after=json_decode(file_get_contents($f),true);ok($after['history'][0]['progress'][1]==='A'&&$run(['action'=>'get'])['progress']===$progress,'atomic roundtrip');
 try{$run($save);throw new RuntimeException('stale accepted');}catch(\AveReader\Fault $e){ok($e->getMessage()==='STUDY_REVISION_CONFLICT','stale denied');}
 ok(json_decode(file_get_contents($f),true)===$after,'stale mutation');
 $svc=new \AveReader\Service($store,$key,$owner);$ans=array_column($p['questions'],'answer','id');$svc->call($a,'submit',['id'=>$id,'answers'=>$ans]);
 $save['revision']=1;$save['answers']=[];ok($run($save)['revision']===2,'review annotations');
 $before=json_decode(file_get_contents($f),true);
 $r=$run(['action'=>'review_submit','notes'=>array_fill(1,5,'Fixture explanation for assessment')]);ok($r['assessment']==='pending','review receipt');
 $after=json_decode(file_get_contents($f),true);ok($after['history'][0]['state']==='submitted'&&$after['history'][0]['evidence_hits']===null&&$after['history'][0]['review_quality_passed']===false,'no fake assessment');
 $result=$svc->call(['id'=>'fixture-assessor','role'=>'assessor'],'result',['id'=>$id]);ok(count($result['record']['learner_review_submission']['notes'])===5,'assessor can inspect');
 try{$run(['action'=>'review_complete']);throw new RuntimeException('assessor bypass');}catch(\AveReader\Fault $e){ok($e->status===400,'denied');}
 echo "V61_STUDY_ATOMIC_SYNC_CONFLICT_REVIEW_HANDOFF_PASS\n";
}finally{foreach(glob($d.'/*') as $f)unlink($f);rmdir($d);}
