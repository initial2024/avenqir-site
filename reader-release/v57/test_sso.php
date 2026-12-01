<?php
declare(strict_types=1);
define('AVE_READER_SSO_INTERNAL',true);require __DIR__.'/reader-sso-core-v57.php';
function check(bool $v,string $s):void{if(!$v)throw new RuntimeException($s);}
function reject(callable $f):void{try{$f();}catch(Throwable){return;}throw new RuntimeException('unexpected accept');}
$k=random_bytes(32);$state=bin2hex(random_bytes(32));$now=1000;
$grant=AveReaderSsoV57::mint($k,$state,$now);$initial=['sso_pending'=>['state'=>$state,'until'=>1300]];
$s=$initial;AveReaderSsoV57::consume($s,$k,$grant,1001);check(AveReaderSsoV57::valid($s,1001),'valid');
reject(function()use(&$s,$k,$grant){AveReaderSsoV57::consume($s,$k,$grant,1002);});
foreach(['tampered','wrong key','wrong state','expired','no pending'] as $case){
 $s=$initial;$g=$grant;$key=$k;$time=1001;
 if($case==='tampered')$g=substr($g,0,-1).($g[-1]==='0'?'1':'0');
 if($case==='wrong key')$key=random_bytes(32);
 if($case==='wrong state')$s['sso_pending']['state']=bin2hex(random_bytes(32));
 if($case==='expired')$time=1091;
 if($case==='no pending')$s=[];
 reject(function()use(&$s,$key,$g,$time){AveReaderSsoV57::consume($s,$key,$g,$time);});
 check(!AveReaderSsoV57::valid($s,$time),'rejected session');
}
[$body,$sig]=explode('.',$grant);$p=json_decode(AveReaderSsoV57::unb64($body),true);
foreach(['iss'=>'https://evil.invalid','aud'=>'https://evil.invalid','sub'=>'reader-publisher','amr'=>'password'] as $field=>$bad){
 $q=$p;$q[$field]=$bad;$body=AveReaderSsoV57::b64(json_encode($q));$g=$body.'.'.hash_hmac('sha256',"ave-reader-sso-v57\0".$body,$k);$s=$initial;
 reject(function()use(&$s,$k,$g){AveReaderSsoV57::consume($s,$k,$g,1001);});
}
$s=$initial;AveReaderSsoV57::consume($s,$k,$grant,1001);check(!AveReaderSsoV57::valid($s,4601),'idle expiry');$s['last']=15400;check(!AveReaderSsoV57::valid($s,15401),'absolute expiry');
foreach(['issue','import','publish','review','review_complete','remediation_complete','history_adopt','queue','inspect'] as $op)check(!AveReaderSsoV57::allowed($op),'privilege escalation');
foreach(['whoami','status','exercise','save','evidence_save','submit','result'] as $op)check(AveReaderSsoV57::allowed($op),'learner operation');
echo "V57_GRANT_BINDING_REPLAY_EXPIRY_ROLE_PASS\n";
