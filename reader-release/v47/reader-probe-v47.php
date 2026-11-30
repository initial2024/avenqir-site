<?php
declare(strict_types=1);
ini_set('display_errors','0');
if(strtolower($_SERVER['HTTP_HOST']??'')!=='practice-ave.claua.de'||!in_array($_SERVER['HTTPS']??'',['on','1'],true)){http_response_code(403);exit;}
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, private');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex, nofollow');
header('Access-Control-Allow-Origin: https://practice-ave.claua.de');
header('Vary: Origin');
header('Content-Security-Policy: default-src \'none\'');
http_response_code(200);
echo json_encode(['ok'=>true,'probe'=>'reader-v47','method'=>$_SERVER['REQUEST_METHOD']??'unknown'],JSON_THROW_ON_ERROR);
