<?php
declare(strict_types=1);
namespace AveReader;
if(!defined('AVE_READER_INTERNAL')||AVE_READER_INTERNAL!==true){http_response_code(404);exit;}
require_once __DIR__.'/Service.php';
final class LegacyStatArchiveV56 {
 public static function save(Store $store,string $owner,array $a):array{
  if(($a['schema']??null)!=='ave-legacy-stat-archive-v1'||($a['source']??null)!=='https://english.claua.de'||($a['completeKeyListing']??null)!==true||!is_array($a['stats']??null)||!array_is_list($a['stats'])||!is_array($a['snapshots']??null)||!array_is_list($a['snapshots'])||count($a['stats'])>100||count($a['snapshots'])>100||($a['recordCount']??null)!==count($a['stats'])+count($a['snapshots']))throw new \DomainException('ARCHIVE_STRUCTURE');
  $ids=[];
  foreach($a['stats'] as $s){
   $id=$s['exerciseId']??null;$n=$s['objectiveTotal']??null;$score=$s['objectiveScore']??null;
   if(!is_string($id)||!preg_match('/\A[A-Za-z0-9_-]{1,100}\z/D',$id)||isset($ids[$id])||($s['exerciseType']??null)!=='reading'||!is_int($n)||$n<1||$n>20||!is_int($score)||$score<0||$score>$n||($s['questionCount']??null)!==$n||!is_array($s['perQuestion']??null)||!array_is_list($s['perQuestion'])||count($s['perQuestion'])!==$n)throw new \DomainException('ARCHIVE_STAT');
   $ids[$id]=true;$hits=0;
   foreach($s['perQuestion'] as $i=>$q){if(($q['index']??null)!==$i+1||!is_bool($q['isCorrect']??null)||!in_array($q['selectedOption']??null,['A','B','C','D'],true)||!in_array($q['correctOption']??null,['A','B','C','D'],true)||$q['isCorrect']!==($q['selectedOption']===$q['correctOption']))throw new \DomainException('ARCHIVE_QUESTION');if($q['isCorrect'])$hits++;}
   if($hits!==$score)throw new \DomainException('ARCHIVE_SCORE');
  }
  $snap=[];foreach($a['snapshots'] as $s){$id=$s['exerciseId']??null;if(!is_string($id)||!preg_match('/\A[A-Za-z0-9_-]{1,100}\z/D',$id)||isset($snap[$id])||!is_int($s['questionCount']??null)||$s['questionCount']<1||$s['questionCount']>20)throw new \DomainException('ARCHIVE_SNAPSHOT');$snap[$id]=true;}
  $digest=Quality::digest($a);
  return $store->transaction(function(array &$s)use($owner,$a,$digest){
   if(($s['schema']??null)!==2||($s['owner']??null)!==$owner)throw new \DomainException('AUTHORITY_CONFIG_MISMATCH');
   $old=$s['legacy_stat_archive']??null;if($old!==null&&($old['digest']??null)!==$digest)throw new \DomainException('ARCHIVE_CONFLICT');
   if($old===null)$s['legacy_stat_archive']=['digest'=>$digest,'archive'=>$a,'stored_at'=>gmdate('c'),'authority'=>'supplemental_legacy_statistics_only'];
   return ['stored'=>true,'stat_records'=>count($a['stats']),'snapshot_metadata'=>count($a['snapshots']),'history_verified'=>$s['history_verified'],'scope'=>'legacy_statistics_only'];
  });
 }
}
