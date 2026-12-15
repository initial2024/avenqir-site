<?php
declare(strict_types=1);
namespace AveReader;
if(!defined('AVE_READER_INTERNAL')||AVE_READER_INTERNAL!==true){http_response_code(404);exit;}

final class ReaderDeviceV61 {
    const DAY=86400;
    const MAX_DAYS=30;
    const SUPPORTED_DAYS=[7,30];
    const COOKIE='__Host-AVE_READER_TRUSTED_V61';
    public static function validCookie(mixed $x):bool {
        return is_string($x)&&preg_match('/\A[a-f0-9]{64}\z/D',$x)===1;
    }
    public static function credentialTag(array $cfg):string {
        $found=[];
        foreach($cfg['tokens'] as $t){
            if(($t['id']??null)==='reader-learner'&&($t['role']??null)==='learner'&&self::validCookie($t['sha256']??null))$found[]=$t['sha256'];
        }
        $key=hex2bin($cfg['review_key_hex']??'');
        if(count($found)!==1||!is_string($key)||strlen($key)!==32)throw new Fault(401,'LEARNER_CREDENTIAL_UNAVAILABLE');
        return hash_hmac('sha256',"ave-reader-device/v61\0".$found[0],$key);
    }
    public static function remember(\PDO $db,string $tag,int $now,mixed $old,int $days):array {
        if(!in_array($days,self::SUPPORTED_DAYS,true))throw new Fault(422,'UNSUPPORTED_DEVICE_DURATION');
        $cookie=bin2hex(random_bytes(32));$expires=$now+$days*self::DAY;
        $db->beginTransaction();
        try{
            self::forget($db,$old);
            $db->prepare('DELETE FROM ave_reader_device_v61 WHERE expires_at<=?')->execute([$now]);
            $db->prepare('INSERT INTO ave_reader_device_v61 (device_hash,credential_tag,expires_at) VALUES (?,?,?)')->execute([hash('sha256',$cookie),$tag,$expires]);
            $db->commit();
        }catch(\Throwable $e){$db->rollBack();throw $e;}
        return [$cookie,$expires];
    }
    public static function expiry(\PDO $db,mixed $cookie,string $tag,int $now):?int {
        if(!self::validCookie($cookie))return null;
        $p=$db->prepare('SELECT credential_tag,expires_at FROM ave_reader_device_v61 WHERE device_hash=?');
        $p->execute([hash('sha256',$cookie)]);$r=$p->fetch(\PDO::FETCH_ASSOC);
        if(!$r||!hash_equals($r['credential_tag'],$tag)||(int)$r['expires_at']<=$now||(int)$r['expires_at']>$now+self::MAX_DAYS*self::DAY)return null;
        return (int)$r['expires_at'];
    }
    public static function forget(\PDO $db,mixed $cookie):void {
        if(!self::validCookie($cookie))return;
        $db->prepare('DELETE FROM ave_reader_device_v61 WHERE device_hash=?')->execute([hash('sha256',$cookie)]);
    }
    public static function shortSession(int $now,int $expires):array {
        return ['reader'=>\AveReaderSsoV60::SUBJECT,'amr'=>'ave-authenticated-session',
            'created'=>min($now,$expires-\AveReaderSsoV60::ABSOLUTE),'last'=>$now,'reader_device_v61'=>true];
    }
}
