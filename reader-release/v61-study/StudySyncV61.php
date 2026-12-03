<?php
declare(strict_types=1);
namespace AveReader;
if(!defined('AVE_READER_INTERNAL')||AVE_READER_INTERNAL!==true){http_response_code(404);exit;}
require_once __DIR__.'/DeploymentBankV55.php';
final class StudySyncV61 {
 const FIELDS=['marks','qMarks','studyItems','confidence','startedAt','reading','qTimers','paragraphMs','evidence','activeQuestion'];
 private static function need(bool $ok,int $code,string $msg):void{if(!$ok)throw new Fault($code,$msg);}
 private static function checkTree(mixed $x,int $depth=0):void{
  self::need($depth<=6,422,'STUDY_DEPTH');
  if(is_array($x)){self::need(count($x)<=400,422,'STUDY_COUNT');foreach($x as $k=>$v){self::need(is_int($k)||preg_match('/\A[A-Za-z][A-Za-z0-9_]{0,31}\z/D',$k)===1,422,'STUDY_KEY');self::checkTree($v,$depth+1);}return;}
  self::need($x===null||is_bool($x)||is_int($x)||is_float($x)&&is_finite($x)||is_string($x)&&strlen($x)<=128,422,'STUDY_VALUE');
 }
 public static function run(Store $store,string $key,string $owner,string $tz,array $actor,array $d):array{
  self::need($actor===['id'=>'reader-learner','role'=>'learner'],403,'ROLE_DENIED');
  $id=$d['id']??null;$action=$d['action']??null;
  self::need(is_string($id)&&preg_match('/\A[A-Za-z0-9_-]{16,80}\z/D',$id)===1,422,'ISSUE_ID');
  return $store->transaction(function(array &$s)use($key,$owner,$tz,$actor,$d,$id,$action){
   self::need(($s['schema']??null)===2&&($s['owner']??null)===$owner,503,'AUTHORITY_CONFIG_MISMATCH');
   $idx=null;foreach($s['history'] as $i=>$r)if($r['id']===$id){$idx=$i;break;}
   self::need($idx!==null&&isset($s['issued'][$id]),404,'ISSUE_NOT_FOUND');
   $h=$s['history'][$idx];$old=$h['study_sync']??['revision'=>0,'progress'=>null,'updated_at'=>null];
   if($action==='get'){
    self::need(count($d)===2,422,'STUDY_REQUEST');
    return $old+['review_submission'=>$h['learner_review_submission']??null,'state'=>$h['state']];
   }
   if($action==='save'){
    self::need(count($d)===6&&is_int($d['revision']??null)&&is_array($d['progress']??null)&&is_array($d['answers']??null)&&is_array($d['marks']??null),422,'STUDY_REQUEST');
    $p=$d['progress'];self::need(count($p)===count(self::FIELDS)&&!array_diff(array_keys($p),self::FIELDS)&&strlen(json_encode($p,JSON_THROW_ON_ERROR))<=90000,422,'STUDY_FIELDS');
    self::checkTree($p);
    foreach(['marks'=>300,'qMarks'=>400,'studyItems'=>300,'evidence'=>120] as $k=>$n)self::need(is_array($p[$k])&&array_is_list($p[$k])&&count($p[$k])<=$n,422,'STUDY_LIST');
    self::need(is_array($p['confidence'])&&count($p['confidence'])<=5,422,'STUDY_CONFIDENCE');
    foreach($p['confidence'] as $n=>$c)self::need(is_int($n)&&$n>=1&&$n<=5&&in_array($c,[1,2,3],true),422,'STUDY_CONFIDENCE');
    self::need($d['revision']===$old['revision'],409,'STUDY_REVISION_CONFLICT');
    $svc=new Service(new DeploymentBatchStore($s),$key,$owner,$tz);
    if($h['state']==='issued'){
     $svc->call($actor,'save',['id'=>$id,'answers'=>$d['answers']]);
     $svc->call($actor,'evidence_save',['id'=>$id,'marks'=>$d['marks']]);
    }else self::need($d['answers']===[]&&$d['marks']===[],409,'SUBMITTED_ANSWERS_IMMUTABLE');
    $row=['revision'=>$old['revision']+1,'progress'=>$p,'updated_at'=>gmdate('c')];
    $s['history'][$idx]['study_sync']=$row;
    return ['saved'=>true,'revision'=>$row['revision'],'updated_at'=>$row['updated_at']];
   }
   if($action==='review_submit'){
    self::need(count($d)===3&&$h['state']==='submitted'&&is_array($d['notes']??null)&&count($d['notes'])===5,422,'REVIEW_NOT_PENDING');
    $notes=[];
    foreach(range(1,5) as $n){$v=$d['notes'][$n]??null;self::need(is_string($v)&&strlen(trim($v))>=12&&strlen($v)<=2400,422,'REVIEW_REASON_REQUIRED');$notes[$n]=trim($v);}
    $row=['method'=>'learner_written_review','notes'=>$notes,'submitted_at'=>gmdate('c'),'assessment'=>'pending'];
    $s['history'][$idx]['learner_review_submission']=$row;
    // No assessor impersonation: state, evidence_hits, score and remediation stay unchanged.
    return ['submitted'=>true,'assessment'=>'pending','submitted_at'=>$row['submitted_at']];
   }
   throw new Fault(400,'FIXED_OPERATION_REQUIRED');
  });
 }
}
