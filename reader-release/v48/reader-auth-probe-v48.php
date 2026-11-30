<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, private');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex, nofollow');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");
if(strtolower($_SERVER['HTTP_HOST']??'')!=='practice-ave.claua.de'||!in_array($_SERVER['HTTPS']??'',['on','1'],true)){http_response_code(403);exit('{"ok":false,"error":"HOST_DENIED"}');}
if(($_SERVER['REQUEST_METHOD']??'')!=='POST'){http_response_code(405);exit('{"ok":false,"error":"METHOD_DENIED"}');}
if(isset($_SERVER['HTTP_ORIGIN'])&&$_SERVER['HTTP_ORIGIN']!=='https://practice-ave.claua.de'){http_response_code(403);exit('{"ok":false,"error":"ORIGIN_DENIED"}');}
$dummy='Bearer '.str_repeat('0',64);
$normal=$_SERVER['HTTP_AUTHORIZATION']??'';
$redirected=$_SERVER['REDIRECT_HTTP_AUTHORIZATION']??'';
$alternate=$_SERVER['HTTP_X_AVE_READER_AUTHORIZATION']??'';
echo json_encode(['ok'=>true,'probe'=>'header-v48','authorization_forwarded'=>hash_equals($dummy,$normal),
    'redirected_authorization_forwarded'=>hash_equals($dummy,$redirected),
    'custom_header_forwarded'=>hash_equals($dummy,$alternate)],JSON_THROW_ON_ERROR);
