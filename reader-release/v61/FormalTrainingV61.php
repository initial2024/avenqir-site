<?php
declare(strict_types=1);
namespace AveReader;
if(!defined('AVE_READER_INTERNAL')||AVE_READER_INTERNAL!==true){http_response_code(404);exit;}
require_once __DIR__.'/DeploymentBankV55.php';
final class FormalTrainingV61 {
 const ACTOR=['id'=>'reader-local-schedule-v61','role'=>'automation_issue'];
 const OWNER=['id'=>'reader-learner','role'=>'learner'];
 const CONSENT='new-formal-baseline-preserve-legacy-v1';
 public static function run(Store $store,string $key,string $owner,string $tz,array $actor,array $request,?int $fixtureNow=null):array{
  if($actor!==self::OWNER)throw new Fault(403,'ROLE_DENIED');
  $now=$fixtureNow??time();$zone=new \DateTimeZone($tz);$today=(new \DateTimeImmutable('@'.$now))->setTimezone($zone)->format('Y-m-d');
  return $store->transaction(function(array &$s)use($key,$owner,$tz,$zone,$actor,$request,$now,$today){
   if(($s['schema']??null)!==2||($s['owner']??null)!==$owner)throw new Fault(503,'AUTHORITY_CONFIG_MISMATCH');
   $action=$request['action']??null;
   $svc=new Service(new DeploymentBatchStore($s),$key,$owner,$tz);
   if($action==='baseline'){
    if(count($request)!==3||($request['consent']??null)!==self::CONSENT||!is_string($request['last_practice_date']??null))throw new Fault(422,'BASELINE_CONSENT_REQUIRED');
    if($s['history_verified']!==false||$s['history']!==[]||$s['issued']!==[]||isset($s['history_provenance']))throw new Fault(409,'BASELINE_ALREADY_PRESENT');
    $last=$request['last_practice_date'];
    $day=\DateTimeImmutable::createFromFormat('!Y-m-d',$last,$zone);
    if(!$day||$day->format('Y-m-d')!==$last||$last>$today)throw new Fault(422,'LAST_PRACTICE_DATE_INVALID');
    // Archive, if supplied, can only postpone the boundary; never rewrite/declare old records complete.
    $lastAt=$day->modify('+1 day')->getTimestamp()-1;
    foreach(($s['legacy_stat_archive']['archive']['stats']??[]) as $r){
     $x=$r['completedAt']??null;
     if(!is_string($x)||strtotime($x)===false)throw new Fault(409,'ARCHIVE_DATE_UNVERIFIED');
     $at=strtotime($x);if($at>$now)throw new Fault(409,'ARCHIVE_DATE_UNVERIFIED');$lastAt=max($lastAt,$at);
    }
    $s['history_verified']=true;$s['level']='L4';
    $s['history_provenance']=['scope'=>'new_host_formal_history_only','legacy_complete'=>false,'legacy_preserved'=>true,'operator'=>$actor['id'],'consent'=>self::CONSENT,'at'=>gmdate('c',$now),'not_before'=>$lastAt+172800];
    $s['audit'][]=['at'=>gmdate('c',$now),'actor'=>$actor['id'],'role'=>'learner','event'=>'new_formal_baseline','id'=>''];
   }elseif($action!=='claim'||count($request)!==1)throw new Fault(400,'FIXED_OPERATION_REQUIRED');
   // Only the fixed server-side scheduler may invoke issue; client cannot choose packet/date/role.
   $status=$svc->call($actor,'status',[],$today,$now);
   $d=$status['decision'];
   $receipt=$d;
   if($d['action']==='ISSUE_PROPOSAL')$receipt=$svc->call(self::ACTOR,'issue',[],$today,$now);
   $fresh=$svc->call($actor,'status',[],$today,$now);
   return ['receipt'=>$receipt,'status'=>$fresh,'scope'=>$s['history_provenance']['scope']??'existing_authoritative_history','legacy_complete'=>$s['history_provenance']['legacy_complete']??null];
  });
 }
}
