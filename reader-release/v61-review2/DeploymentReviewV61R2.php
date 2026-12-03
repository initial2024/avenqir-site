<?php
declare(strict_types=1);
namespace AveReader;
if(!defined('AVE_READER_INTERNAL')||AVE_READER_INTERNAL!==true){http_response_code(404);exit;}
require_once __DIR__.'/DeploymentBankV55.php';
final class DeploymentReviewV61R2 {
 const DOMAIN='ave-reviewed-packet-deployment-v61-r2';
 const BATCH='20261203-biodiversity-reviewed-01';
 const ID='eng1-20261124-biodiversity-01';
 const AUTHOR='reader-bank-deployer-v55';
 const PUBLISHER='reader-deployment-policy-publisher-v61-r2';
 const MODELS=['blind'=>'@cf/meta/llama-3.3-70b-instruct-sd','editor'=>'@cf/google/gemma-4-26b-a4b-it-external','counter'=>'@cf/qwen/qwen3.8-27b'];
 const RECEIPTS=['blind'=>'chatcmpl-991cf446-5087-43d5-88df-d0f9df490b4a','editor'=>'ad7c55fcfa1142ef95b4ebd17dcc0c5f','counter'=>'chatcmpl-d72d786d-cc9d-4113-ace4-30823b224110'];
 public static function apply(Store $store,string $key,string $owner,array $envelope):array{
  if(strlen($key)<32||!is_string($envelope['payload']??null)||!is_string($envelope['signature']??null)||strlen($envelope['payload'])>160000)throw new \DomainException('REVIEW_GRANT_INVALID');
  $raw=base64_decode($envelope['payload'],true);
  if($raw===false||!hash_equals(hash_hmac('sha256',self::DOMAIN."\0".$raw,$key),$envelope['signature']))throw new \DomainException('REVIEW_GRANT_SIGNATURE');
  $d=json_decode($raw,true,64,JSON_THROW_ON_ERROR);$p=$d['packet']??null;$records=$d['records']??null;
  if(($d['batch']??null)!==self::BATCH||($d['purpose']??null)!=='reviewed_candidate_publish_only'||($d['owner']??null)!==$owner||!is_array($p)||($p['id']??null)!==self::ID||Quality::validate($p)||!is_array($records)||count($records)!==3)throw new \DomainException('REVIEW_GRANT_SCOPE');
  $by=[];
  foreach($records as $r){$role=$r['role']??null;if(!is_string($role)||!isset(self::MODELS[$role])||isset($by[$role])||($r['actualModel']??null)!==self::MODELS[$role]||($r['receipt']??null)!==self::RECEIPTS[$role]||($r['finish']??null)!=='stop'||!is_array($r['result']??null))throw new \DomainException('REVIEW_PROVENANCE');$by[$role]=$r;}
  if(($by['blind']['result']['issues']??null)!==[]||($by['editor']['result']['issues']??null)!==[]||($by['counter']['result']['open_issues']??null)!==[])throw new \DomainException('REVIEW_OPEN_ISSUES');
  return $store->transaction(function(array &$s)use($key,$owner,$p,$by){
   if(($s['schema']??null)!==2||($s['owner']??null)!==$owner||!is_array($s['inventory']??null))throw new \DomainException('AUTHORITY_CONFIG_MISMATCH');
   $id=self::ID;$digest=Quality::digest($p);$before=[$s['history'],$s['issued'],$s['history_verified'],$s['level']];
   $row=$s['inventory'][$id]??null;
   // This is a previously imported immutable candidate, never create or overwrite it.
   if(!is_array($row)||!is_array($row['packet']??null)||Quality::digest($row['packet'])!==$digest||($row['author']??null)!==self::AUTHOR)throw new \DomainException('REVIEW_IMMUTABLE_CONFLICT');
   if($row['status']==='approved'){
    if(!Quality::approved($p,self::AUTHOR,$row['reviews'],$key))throw new \DomainException('REVIEW_IMMUTABLE_CONFLICT');
    // Another legitimate approval is also preserved, never replaced.
    return ['batch'=>self::BATCH,'approved'=>1,'newly_published'=>0];
   }
   if($row['status']!=='candidate'||$row['reviews']!==[]||$row['blind_opened_by']!==null)throw new \DomainException('REVIEW_ALREADY_ASSIGNED_OR_WITHDRAWN');
   $svc=new Service(new DeploymentBatchStore($s),$key,$owner);
   $publisher=['id'=>self::PUBLISHER,'role'=>'publisher'];
   $actors=[];foreach(self::RECEIPTS as $role=>$receipt)$actors[$role]=['id'=>'reader-external-'.$role.'-'.$receipt,'role'=>$role];
   $blind=$svc->call($actors['blind'],'blind_open',['id'=>$id]);
   if($blind['packet']!==Quality::blindPayload($p))throw new \DomainException('BLIND_PAYLOAD_MISMATCH');
   $svc->call($actors['blind'],'review',['id'=>$id,'digest'=>$digest,'blind_digest'=>$blind['blind_digest'],'result'=>['answers'=>$by['blind']['result']['answers']]]);
   $editor=$by['editor']['result']['checks']??null;
   if(!is_array($editor))throw new \DomainException('EDITOR_INVALID');
   $svc->call($actors['editor'],'review',['id'=>$id,'digest'=>$digest,'result'=>$editor]);
   $svc->call($actors['counter'],'review',['id'=>$id,'digest'=>$digest,'result'=>$by['counter']['result']]);
   $inspect=$svc->call($publisher,'inspect',['id'=>$id]);
   if(($inspect['gate']??null)!==[])throw new \DomainException('NATIVE_REVIEW_GATE_FAILED');
   $pub=$svc->call($publisher,'publish',['id'=>$id,'digest'=>$digest]);
   if(($pub['status']??null)!=='approved'||!Quality::approved($p,self::AUTHOR,$s['inventory'][$id]['reviews'],$key))throw new \DomainException('PUBLISH_RECEIPT_INVALID');
   $s['deployment_review_receipts'][$id]=self::RECEIPTS;
   if($before!==[$s['history'],$s['issued'],$s['history_verified'],$s['level']])throw new \DomainException('HISTORY_MUTATION_DENIED');
   return ['batch'=>self::BATCH,'approved'=>1,'newly_published'=>1];
  });
 }
}
