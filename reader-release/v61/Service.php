<?php
declare(strict_types=1);
namespace AveReader;
if(!defined('AVE_READER_INTERNAL')||AVE_READER_INTERNAL!==true){http_response_code(404);exit;}
require_once __DIR__.'/Scheduler.php';require_once __DIR__.'/Store.php';
final class Fault extends \RuntimeException {public function __construct(public readonly int $status,string $message){parent::__construct($message);}}
final class Service {
    public const ROLES=['author','editor','blind','counter','publisher','learner','assessor','automation_read','automation_issue'];
    public function __construct(private Store $store,private string $key,private string $owner,private string $timezone='Asia/Shanghai') {if(strlen($key)<32||$owner==='')throw new \RuntimeException('CONFIG_INVALID');new \DateTimeZone($timezone);}
    public static function blank(string $owner):array{return ['schema'=>2,'owner'=>$owner,'history_verified'=>false,'level'=>'L4','history'=>[],'inventory'=>[],'issued'=>[],'audit'=>[]];}
    private static function need(bool $ok,int $status,string $msg):void{if(!$ok)throw new Fault($status,$msg);}
    private static function role(array $actor,string ...$roles):void{self::need(is_string($actor['id']??null)&&in_array($actor['role']??null,$roles,true),403,'ROLE_DENIED');}
    private static function audit(array &$s,array $a,string $event,string $id=''):void{$s['audit'][]=['at'=>gmdate('c'),'actor'=>$a['id'],'role'=>$a['role'],'event'=>$event,'id'=>$id];}
    private static function row(array $s,mixed $id):array{self::need(is_string($id)&&isset($s['inventory'][$id]),404,'PACKET_NOT_FOUND');return $s['inventory'][$id];}
    private static function historyIndex(array $s,mixed $id):int {foreach($s['history'] as $i=>$r)if($r['id']===$id)return $i;throw new Fault(404,'ISSUE_NOT_FOUND');}
    private static function answerKeys(array $p):array{return array_column($p['questions'],'answer','id');}
    private function plan(array $s,string $today,int $now):array{
        if(($s['history_verified']??null)!==true)return ['action'=>'HOLD','reason'=>'AUTHORITATIVE_HISTORY_UNVERIFIED','level'=>$s['level']];
        $d=Scheduler::decide($s['level'],$s['history'],array_values($s['inventory']),array_keys($s['issued']),$today,$this->key);
        if($d['action']!=='ISSUE_PROPOSAL')return $d;
        $hold=fn(string $why,array $extra=[])=>['action'=>'HOLD','reason'=>$why,'level'=>$d['level'],'policy'=>'ave-english1-schedule-v2']+$extra;
        $next=$s['history_provenance']['not_before']??0;
        if(!is_int($next)||$next<0)return $hold('HISTORY_INVALID');
        $recent=0;
        foreach($s['history'] as $r){
            $day=\DateTimeImmutable::createFromFormat('!Y-m-d',$r['issued_date'],new \DateTimeZone($this->timezone));
            if(!$day)return $hold('HISTORY_INVALID');
            // Old records have no exact issue time: conservatively use end of their issue day.
            $at=$r['issued_at']??($day->modify('+1 day')->getTimestamp()-1);
            if(!is_int($at)||$at<0||isset($r['issued_at'])&&($at>$now||$at<$day->getTimestamp()||$at>=$day->modify('+1 day')->getTimestamp()))return $hold('HISTORY_INVALID');
            $next=max($next,$at+172800);
            if($at>$now-604800)$recent++;
        }
        if($now<$next)return $hold('HOLD_COOLDOWN',['next_eligible_at'=>gmdate('c',$next)]);
        if($recent>=3)return $hold('HOLD_QUOTA');
        return $d;
    }
    public function call(array $a,string $op,array $b=[],?string $fixtureDate=null,?int $fixtureNow=null):array {
        $now=$fixtureNow??($fixtureDate===null?time():(new \DateTimeImmutable($fixtureDate.' 23:59:59',new \DateTimeZone($this->timezone)))->getTimestamp());
        $today=$fixtureDate??(new \DateTimeImmutable('@'.$now))->setTimezone(new \DateTimeZone($this->timezone))->format('Y-m-d');
        return $this->store->transaction(function(array &$s)use($a,$op,$b,$today,$now){
            self::need(($s['schema']??null)===2&&($s['owner']??null)===$this->owner,503,'AUTHORITY_CONFIG_MISMATCH');
            $id=$b['id']??null;
            switch($op){
            case 'import':
                self::role($a,'author');$p=$b['packet']??null;self::need(is_array($p),400,'PACKET_REQUIRED');$errors=Quality::validate($p);self::need(!$errors,422,'INVALID_PACKET:'.implode(',',$errors));
                $id=$p['id'];self::need(!isset($s['inventory'][$id]),409,'IMMUTABLE_ID_EXISTS');
                $s['inventory'][$id]=['status'=>'candidate','packet'=>$p,'author'=>$a['id'],'reviews'=>[],'blind_opened_by'=>null];self::audit($s,$a,$op,$id);return ['id'=>$id,'digest'=>Quality::digest($p),'status'=>'candidate'];
            case 'queue':
                self::role($a,'author','editor','blind','counter','publisher');$rows=[];foreach($s['inventory'] as $id=>$r){if($a['role']==='blind'&&($r['author']===$a['id']||$r['status']!=='candidate'||($r['blind_opened_by']!==null&&$r['blind_opened_by']!==$a['id'])||in_array('blind',array_column($r['reviews'],'role'),true)))continue;
                    $rows[]=['id'=>$id,'title'=>$r['packet']['title'],'difficulty'=>$r['packet']['difficulty'],'status'=>$r['status'],'digest'=>Quality::digest($r['packet']),'review_roles'=>$a['role']==='blind'?[]:array_column($r['reviews'],'role')];}return ['items'=>$rows];
            case 'inspect':
                self::role($a,'author','editor','counter','publisher');$r=self::row($s,$id);if($a['role']==='author')self::need($r['author']===$a['id'],403,'NOT_AUTHOR');
                self::need($r['blind_opened_by']!==$a['id'],403,'BLIND_REVIEWER_ISOLATED');return ['packet'=>$r['packet'],'digest'=>Quality::digest($r['packet']),'status'=>$r['status'],'reviews'=>$r['reviews'],'gate'=>Quality::reviewGate($r['packet'],$r['author'],$r['reviews'],$this->key)];
            case 'blind_open':
                self::role($a,'blind');$r=self::row($s,$id);self::need($r['status']==='candidate'&&$r['author']!==$a['id']&&!in_array($a['id'],array_column($r['reviews'],'actor'),true)&&!in_array('blind',array_column($r['reviews'],'role'),true),409,'BLIND_NOT_AVAILABLE');
                self::need($r['blind_opened_by']===null||$r['blind_opened_by']===$a['id'],409,'BLIND_ALREADY_ASSIGNED');$s['inventory'][$id]['blind_opened_by']=$a['id'];$p=Quality::blindPayload($r['packet']);return ['packet'=>$p,'digest'=>Quality::digest($r['packet']),'blind_digest'=>Quality::digest($p)];
            case 'review':
                self::role($a,'editor','blind','counter');$r=self::row($s,$id);$role=$a['role'];self::need($r['status']==='candidate'&&$r['author']!==$a['id']&&!in_array($a['id'],array_column($r['reviews'],'actor'),true)&&!in_array($role,array_column($r['reviews'],'role'),true),409,'REVIEW_NOT_INDEPENDENT_OR_LOCKED');
                self::need(($b['digest']??null)===Quality::digest($r['packet']),409,'STALE_PACKET');$result=$b['result']??null;self::need(is_array($result),400,'REVIEW_REQUIRED');
                if($role==='blind'){self::need($r['blind_opened_by']===$a['id']&&($b['blind_digest']??null)===Quality::digest(Quality::blindPayload($r['packet'])),409,'BLIND_PROTOCOL');$answers=$result['answers']??null;self::need(is_array($answers)&&count($answers)===5,422,'BLIND_FIVE_ANSWERS');foreach(range(1,5) as $n){$v=$answers[$n]??null;self::need(is_array($v)&&in_array($v['choice']??null,['A','B','C','D'],true)&&is_string($v['reason']??null)&&trim($v['reason'])!=='',422,'BLIND_REASON_REQUIRED');}$result=['answer_hidden'=>true,'answers'=>$answers];}
                else self::need($r['blind_opened_by']!==$a['id'],403,'BLIND_REVIEWER_ISOLATED');
                $s['inventory'][$id]['reviews'][]=Quality::sealReview($r['packet'],$role,$a['id'],$result,$this->key);self::audit($s,$a,$op,$id);
                // Do not expose per-question correctness or review outcomes to blind reviewer.
                return ['id'=>$id,'recorded'=>true];
            case 'publish':
                self::role($a,'publisher');$r=self::row($s,$id);self::need($r['status']==='candidate',409,'NOT_CANDIDATE');self::need($r['author']!==$a['id']&&!in_array($a['id'],array_column($r['reviews'],'actor'),true),403,'PUBLISHER_NOT_INDEPENDENT');self::need(($b['digest']??null)===Quality::digest($r['packet']),409,'STALE_PACKET');$errors=Quality::reviewGate($r['packet'],$r['author'],$r['reviews'],$this->key);self::need(!$errors,422,'QUALITY_GATE:'.implode(',',$errors));
                // Block exact duplicate source/article from approved pool (history duplicate also checked on issue).
                foreach($s['inventory'] as $otherId=>$other)if($otherId!==$id&&$other['status']==='approved')self::need(hash('sha256',$other['packet']['article'])!==hash('sha256',$r['packet']['article']),409,'DUPLICATE_ARTICLE');
                $s['inventory'][$id]['status']='approved';self::audit($s,$a,$op,$id);return ['id'=>$id,'status'=>'approved'];
            case 'withdraw':
                self::role($a,'publisher');$r=self::row($s,$id);self::need($r['status']!=='withdrawn',409,'ALREADY_WITHDRAWN');$s['inventory'][$id]['status']='withdrawn';self::audit($s,$a,$op,$id);return ['id'=>$id,'status'=>'withdrawn'];
            case 'status':
                self::role($a,'learner','automation_read','automation_issue','publisher');$counts=['L3'=>0,'L4'=>0,'L5'=>0];foreach($s['inventory'] as $r)if($r['status']==='approved'&&!isset($s['issued'][$r['packet']['id']])&&!in_array($r['packet']['id'],array_column($s['history'],'id'),true)&&!in_array(hash('sha256',$r['packet']['article']),array_column($s['history'],'article_digest'),true)&&Quality::approved($r['packet'],$r['author'],$r['reviews'],$this->key))$counts[$r['packet']['difficulty']]++;
                return ['history_verified'=>$s['history_verified'],'level'=>$s['level'],'inventory'=>$counts,'latest'=>$s['history']?array_intersect_key(end($s['history']),array_flip(['id','issued_date','state','difficulty','score','weak_types','evidence_hits','evidence_total','evidence_overlap_hits','review_quality_passed','remediation_completed'])):null,'decision'=>$this->plan($s,$today,$now)];
            case 'issue':
                self::role($a,'automation_issue');$d=$this->plan($s,$today,$now);foreach($s['history'] as $r)if($r['issued_date']===$today)return ['action'=>'ALREADY_ISSUED','id'=>$r['id'],'level'=>$r['difficulty']];
                if($d['action']!=='ISSUE_PROPOSAL')return $d;$id=$d['id'];$r=self::row($s,$id);self::need(!isset($s['issued'][$id])&&$r['status']==='approved'&&Quality::digest($r['packet'])===$d['digest']&&Quality::approved($r['packet'],$r['author'],$r['reviews'],$this->key),409,'RESERVATION_CONFLICT');
                $s['issued'][$id]=$r['packet'];$s['history'][]=['id'=>$id,'issued_date'=>$today,'issued_at'=>$now,'state'=>'issued','difficulty'=>$d['level'],'digest'=>$d['digest'],'article_digest'=>$d['article_digest']];$s['level']=$d['level'];self::audit($s,$a,$op,$id);return ['action'=>'ISSUED','id'=>$id,'level'=>$d['level']];
            case 'exercise':
                self::role($a,'learner');$idx=self::historyIndex($s,$id);self::need(isset($s['issued'][$id]),409,'LEGACY_SNAPSHOT_UNAVAILABLE');$p=$s['issued'][$id];$h=$s['history'][$idx];return ['packet'=>Quality::blindPayload($p),'state'=>$h['state'],'progress'=>$h['progress']??[],'evidence_marks'=>$h['evidence_marks']??[],'submitted_answers'=>$h['state']==='issued'?null:($h['answers']??[])];
            case 'save':
                self::role($a,'learner');$idx=self::historyIndex($s,$id);$h=$s['history'][$idx];self::need(isset($s['issued'][$id])&&$h['state']==='issued',409,'NOT_OPEN');$answers=$b['answers']??null;self::need(is_array($answers)&&count($answers)<=5,422,'ANSWERS_INVALID');foreach($answers as $n=>$c)self::need(in_array($n,[1,2,3,4,5],true)&&in_array($c,['A','B','C','D'],true),422,'ANSWERS_INVALID');
                $s['history'][$idx]['progress']=$answers;return ['saved'=>true];
            case 'submit':
                self::role($a,'learner');$idx=self::historyIndex($s,$id);self::need(isset($s['issued'][$id]),409,'LEGACY_SNAPSHOT_UNAVAILABLE');$h=$s['history'][$idx];if($h['state']!=='issued')return ['submitted'=>true,'score'=>$h['score'],'id'=>$id];$p=$s['issued'][$id];$ans=$b['answers']??null;self::need(is_array($ans)&&count($ans)===5,422,'FIVE_ANSWERS_REQUIRED');$score=0;$weak=[];foreach($p['questions'] as $q){$n=$q['id'];$c=$ans[$n]??null;self::need(in_array($c,['A','B','C','D'],true),422,'FIVE_ANSWERS_REQUIRED');if($c===$q['answer'])$score++;else $weak[]=$q['type'];}
                $overlap=null;if(!empty($h['evidence_marks'])){$overlap=0;foreach($p['questions'] as $q){$m=$h['evidence_marks'][$q['id']]??null;$e=$q['evidence'];if(!$m)continue;$intersection=max(0,min($m['end'],$e['end'])-max($m['start'],$e['start']));if($intersection/($e['end']-$e['start'])>=0.5&&$intersection/($m['end']-$m['start'])>=0.5)$overlap++;}}
                $s['history'][$idx]=array_replace($h,['evidence_overlap_hits'=>$overlap,'state'=>'submitted','score'=>$score,'answers'=>$ans,'weak_types'=>$weak,'evidence_hits'=>null,'evidence_total'=>null,'review_quality_passed'=>false,'remediation_completed'=>false]);self::audit($s,$a,$op,$id);return ['submitted'=>true,'score'=>$score,'id'=>$id];
            case 'evidence_save':
                self::role($a,'learner');$idx=self::historyIndex($s,$id);$h=$s['history'][$idx];self::need(isset($s['issued'][$id])&&$h['state']==='issued',409,'NOT_OPEN');
                $marks=$b['marks']??null;self::need(is_array($marks)&&count($marks)<=5,422,'MARKS_INVALID');
                $chars=preg_split('//u',$s['issued'][$id]['article'],-1,PREG_SPLIT_NO_EMPTY);$clean=[];
                foreach($marks as $n=>$mark){self::need(in_array($n,[1,2,3,4,5],true)&&is_array($mark)&&is_int($mark['start']??null)&&is_int($mark['end']??null)&&$mark['start']>=0&&$mark['end']>$mark['start']&&$mark['end']<=count($chars)&&$mark['end']-$mark['start']<=1000,422,'MARKS_INVALID');$clean[$n]=['start'=>$mark['start'],'end'=>$mark['end'],'quote'=>implode('',array_slice($chars,$mark['start'],$mark['end']-$mark['start']))];}
                $s['history'][$idx]['evidence_marks']=$clean;return ['saved'=>true,'count'=>count($clean)];
            case 'result':
                self::role($a,'learner','assessor');$idx=self::historyIndex($s,$id);$h=$s['history'][$idx];self::need($h['state']!=='issued'&&isset($s['issued'][$id]),403,'SUBMISSION_REQUIRED');return ['packet'=>$s['issued'][$id],'record'=>$h];
            case 'review_complete':
                self::role($a,'assessor');$idx=self::historyIndex($s,$id);$h=$s['history'][$idx];self::need($h['state']==='submitted'&&isset($s['issued'][$id]),409,'REVIEW_NOT_PENDING');$hits=$b['evidence_hits']??null;self::need(is_int($hits)&&$hits>=0&&$hits<=5&&is_bool($b['review_quality_passed']??null)&&is_string($b['reason']??null)&&trim($b['reason'])!=='',422,'REVIEW_EVIDENCE_REQUIRED');$s['history'][$idx]=array_replace($h,['state'=>'reviewed','evidence_hits'=>$hits,'evidence_total'=>5,'review_quality_passed'=>$b['review_quality_passed'],'review_reason'=>$b['reason']]);self::audit($s,$a,$op,$id);return ['reviewed'=>true];
            case 'remediation_complete':
                self::role($a,'assessor');$idx=self::historyIndex($s,$id);$h=$s['history'][$idx];self::need($h['state']==='reviewed'&&$h['score']<=2&&is_string($b['reason']??null)&&trim($b['reason'])!=='',422,'REMEDIATION_EVIDENCE_REQUIRED');$s['history'][$idx]['remediation_completed']=true;$s['history'][$idx]['remediation_reason']=$b['reason'];self::audit($s,$a,$op,$id);return ['remediation_completed'=>true];
            default:throw new Fault(404,'UNKNOWN_OPERATION');
            }
        });
    }
}
