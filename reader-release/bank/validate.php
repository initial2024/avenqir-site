<?php
declare(strict_types=1);
$base=__DIR__;
$bundle=json_decode(file_get_contents($base.'/../v4/payload.json'),true,512,JSON_THROW_ON_ERROR);
$entry=null;foreach($bundle['files'] as $f)if(str_ends_with($f['path'],'/src/Quality.php'))$entry=$f;
if(!$entry)throw new RuntimeException('Quality missing');
$tmp=tempnam(sys_get_temp_dir(),'avequality-');
try{
 file_put_contents($tmp,base64_decode($entry['base64'],true));require $tmp;
 $m=json_decode(file_get_contents($base.'/manifest.json'),true,512,JSON_THROW_ON_ERROR);
 $seen=[];$articles=[];
 foreach($m['packets'] as $row){
  if(!preg_match('~^packets/[a-zA-Z0-9_-]{16,80}\.json$~D',$row['path']))throw new RuntimeException('Path');
  $p=json_decode(file_get_contents($base.'/'.$row['path']),true,512,JSON_THROW_ON_ERROR);
  $errors=\AveReader\Quality::validate($p);
  if($errors)throw new RuntimeException($p['id'].':'.implode(',',$errors));
  if($p['id']!==$row['id']||$p['source']['date']!==$row['source_date']||$p['difficulty']!==$row['difficulty']||$row['review']!=='PENDING_INDEPENDENT'||isset($seen[$p['id']])||isset($articles[hash('sha256',$p['article'])]))throw new RuntimeException('Manifest mismatch');
  $seen[$p['id']]=true;$articles[hash('sha256',$p['article'])]=true;
  foreach($p['questions'] as $q){
   $matching=array_values(array_filter($p['sentences'],fn($s)=>$s['start']===$q['evidence']['start']&&$s['end']===$q['evidence']['end']&&$s['quote']===$q['evidence']['quote']));
   if(count($matching)!==1||$matching[0]['zh']!==$q['evidenceZh'])throw new RuntimeException('Evidence translation mismatch '.$p['id'].' Q'.$q['id']);
  }
  preg_match_all("/[A-Za-z]+(?:['’-][A-Za-z]+)*/u",$p['article'],$words);
  if(count($words[0])!==$row['word_count'])throw new RuntimeException('Word count mismatch');
  foreach($p['questions'] as $q)if(isset($q['wordTarget'])){
   $t=$q['wordTarget'];$chars=preg_split('//u',$p['article'],-1,PREG_SPLIT_NO_EMPTY);
   if(!is_int($t['start'])||!is_int($t['end'])||$t['start']<0||$t['end']<=$t['start']||$t['end']>count($chars)||implode('',array_slice($chars,$t['start'],$t['end']-$t['start']))!==$t['quote'])throw new RuntimeException('Word target mismatch');
  }
  $blind=\AveReader\Quality::blindPayload($p);
  foreach($blind['questions'] as $q)if(isset($q['answer'])||isset($q['analysis'])||isset($q['evidence']))throw new RuntimeException('Blind leak');
  if(\AveReader\Quality::approved($p,'author-fixture',[],str_repeat('x',32)))throw new RuntimeException('Unreviewed approved');
  echo 'BANK_STRUCTURE_PASS '.$p['id'].' '.\AveReader\Quality::digest($p).PHP_EOL;
 }
 echo 'BANK_CANDIDATES_VALIDATED '.count($seen).PHP_EOL;
}finally{unlink($tmp);}
