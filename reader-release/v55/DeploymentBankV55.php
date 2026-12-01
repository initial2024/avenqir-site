<?php
declare(strict_types=1);
namespace AveReader;
if(!defined('AVE_READER_INTERNAL')||AVE_READER_INTERNAL!==true){http_response_code(404);exit;}
require_once __DIR__.'/Service.php';
/** A signed deployment grant, not learner/author credential impersonation. Only fixed candidate imports. */
final class DeploymentBatchStore implements Store {
    private array $state;
    public function __construct(array &$state){$this->state=&$state;}
    public function transaction(callable $fn):mixed{return $fn($this->state);}
}
final class DeploymentBankV55 {
    public const DOMAIN='ave-bank-deployment-import-v55';
    public const BATCH='20261201-bank-five-v1';
    public const ACTOR='reader-bank-deployer-v55';
    public static function execute(Store $store,string $key,string $owner,array $envelope):array {
        if(strlen($key)<32||!is_string($envelope['payload']??null)||!is_string($envelope['signature']??null)||strlen($envelope['payload'])>400000)throw new \DomainException('BATCH_INVALID');
        $raw=base64_decode($envelope['payload'],true);
        if($raw===false||!preg_match('/\A[a-f0-9]{64}\z/D',$envelope['signature'])||!hash_equals(hash_hmac('sha256',self::DOMAIN."\0".$raw,$key),$envelope['signature']))throw new \DomainException('BATCH_SIGNATURE_INVALID');
        $data=json_decode($raw,true,64,JSON_THROW_ON_ERROR);
        if(($data['batch']??null)!==self::BATCH||($data['purpose']??null)!=='candidate_import_only'||($data['owner']??null)!==$owner||!is_array($data['packets']??null)||count($data['packets'])!==5)throw new \DomainException('BATCH_SCOPE_INVALID');
        $ids=[];$articles=[];
        foreach($data['packets'] as $p){
            if(!is_array($p)||Quality::validate($p))throw new \DomainException('BATCH_PACKET_INVALID');
            $id=$p['id'];$h=hash('sha256',$p['article']);if(isset($ids[$id])||isset($articles[$h]))throw new \DomainException('BATCH_DUPLICATE');
            $ids[$id]=true;$articles[$h]=true;
        }
        return $store->transaction(function(array &$s)use($data,$owner,$key){
            if(($s['schema']??null)!==2||($s['owner']??null)!==$owner||!is_array($s['inventory']??null))throw new \DomainException('AUTHORITY_CONFIG_MISMATCH');
            $beforeHistory=$s['history'];$beforeIssued=$s['issued'];$beforeVerified=$s['history_verified'];$beforeLevel=$s['level'];
            // Preflight every existing ID before making any write.
            foreach($data['packets'] as $p){
                $old=$s['inventory'][$p['id']]??null;
                if($old!==null&&(!is_array($old['packet']??null)||Quality::digest($old['packet'])!==Quality::digest($p)||!in_array($old['status']??null,['candidate','approved'],true)))throw new \DomainException('IMMUTABLE_CONTENT_CONFLICT');
            }
            $service=new Service(new DeploymentBatchStore($s),$key,$owner);
            $imported=0;$confirmed=0;
            foreach($data['packets'] as $p){
                $id=$p['id'];
                if(!isset($s['inventory'][$id])){
                    $receipt=$service->call(['id'=>self::ACTOR,'role'=>'author'],'import',['packet'=>$p]);
                    if(($receipt['id']??null)!==$id||($receipt['status']??null)!=='candidate')throw new \DomainException('IMPORT_RECEIPT_INVALID');
                    $imported++;
                }
                $row=$s['inventory'][$id]??null;
                if(!is_array($row)||Quality::digest($row['packet'])!==Quality::digest($p)||!in_array($row['status'],['candidate','approved'],true))throw new \DomainException('BATCH_READBACK_MISMATCH');
                $confirmed++;
            }
            if($s['history']!==$beforeHistory||$s['issued']!==$beforeIssued||$s['history_verified']!==$beforeVerified||$s['level']!==$beforeLevel)throw new \DomainException('HISTORY_MUTATION_DENIED');
            return ['batch'=>self::BATCH,'confirmed'=>$confirmed,'imported'=>$imported,'status'=>'candidate_inventory_only'];
        });
    }
}
