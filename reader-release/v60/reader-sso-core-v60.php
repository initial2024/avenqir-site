<?php
declare(strict_types=1);
if(!defined('AVE_READER_SSO_INTERNAL')||AVE_READER_SSO_INTERNAL!==true){http_response_code(404);exit;}
final class AveReaderSsoV60 {
 const ISS='https://avenqir.bg5.net';
 const AUD='https://practice-ave.claua.de';
 const SUBJECT='reader-learner';
 const TTL=90;
 const IDLE=3600;
 const ABSOLUTE=14400;
 // V60 explicitly represents an existing AVE login, not a fresh biometric assertion.
 static function hex($s):bool{return is_string($s)&&preg_match('/\A[a-f0-9]{64}\z/D',$s)===1;}
 static function b64(string $s):string{return rtrim(strtr(base64_encode($s),'+/','-_'),'=');}
 static function unb64(string $s):string{
  if(!preg_match('/\A[A-Za-z0-9_-]{1,2048}\z/D',$s))throw new RuntimeException('GRANT_INVALID');
  $v=base64_decode(strtr($s,'-_','+/'),true);
  if(!is_string($v)||self::b64($v)!==$s)throw new RuntimeException('GRANT_INVALID');return $v;
 }
 static function mint(string $key,string $state,int $now):string{
  if(strlen($key)!==32||!self::hex($state))throw new RuntimeException('GRANT_INVALID');
  $p=self::b64(json_encode(['iss'=>self::ISS,'aud'=>self::AUD,'sub'=>self::SUBJECT,'amr'=>'ave-authenticated-session','state'=>$state,'iat'=>$now,'exp'=>$now+self::TTL],JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES));
  return $p.'.'.hash_hmac('sha256',"ave-reader-sso-v60\0".$p,$key);
 }
 static function consume(array &$s,string $key,string $grant,int $now):void{
  $pending=$s['sso_pending']??null;unset($s['sso_pending']);
  if(strlen($key)!==32||strlen($grant)>2200||!is_array($pending)||!self::hex($pending['state']??null)||!is_int($pending['until']??null)||$pending['until']<=$now)throw new RuntimeException('STATE_EXPIRED');
  $parts=explode('.',$grant);if(count($parts)!==2||!self::hex($parts[1])||!hash_equals(hash_hmac('sha256',"ave-reader-sso-v60\0".$parts[0],$key),$parts[1]))throw new RuntimeException('SIGNATURE_INVALID');
  $p=json_decode(self::unb64($parts[0]),true,16,JSON_THROW_ON_ERROR);
  if(!is_array($p)||count($p)!==7||($p['iss']??null)!==self::ISS||($p['aud']??null)!==self::AUD||($p['sub']??null)!==self::SUBJECT||($p['amr']??null)!=='ave-authenticated-session'||!self::hex($p['state']??null)||!hash_equals($pending['state'],$p['state'])||!is_int($p['iat']??null)||!is_int($p['exp']??null)||$p['iat']>$now+10||$p['exp']!==$p['iat']+self::TTL||$p['exp']<=$now)throw new RuntimeException('GRANT_REJECTED');
  $s=['reader'=>self::SUBJECT,'amr'=>'ave-authenticated-session','created'=>$now,'last'=>$now];
 }
 static function valid(array $s,int $now):bool{
  return ($s['reader']??null)===self::SUBJECT&&($s['amr']??null)==='ave-authenticated-session'&&is_int($s['created']??null)&&is_int($s['last']??null)&&$s['created']<=$s['last']&&$s['last']<=$now&&$now-$s['last']<self::IDLE&&$now-$s['created']<self::ABSOLUTE;
 }
 static function allowed(string $op):bool{return in_array($op,['whoami','status','exercise','save','evidence_save','submit','result'],true);}
}
