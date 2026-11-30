<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Content-Type: application/json; charset=utf-8');header('Cache-Control: no-store, private');header('X-Robots-Tag: noindex,nofollow');header('X-Content-Type-Options: nosniff');
if(!in_array($_SERVER['HTTPS']??'', ['on','1'],true)||strtolower($_SERVER['HTTP_HOST']??'')!=='practice-ave.claua.de'||($_SERVER['REQUEST_METHOD']??'')!=='GET'){http_response_code(403);exit;}
$root=realpath($_SERVER['DOCUMENT_ROOT']??'');$p=realpath(dirname(__DIR__).'/ave-reader-private');$outside=$root&&$root===realpath(__DIR__)&&$p&&dirname($p)===dirname($root)&&$p!==$root&&!str_starts_with($p,$root.DIRECTORY_SEPARATOR);
echo json_encode(['version'=>'ave-ftps-v4','php_8_1'=>PHP_VERSION_ID>=80100,'pdo_mysql'=>class_exists('PDO')&&in_array('mysql',PDO::getAvailableDrivers(),true),'private_sibling'=>(bool)$outside,'private_read'=>$outside&&is_readable($p.'/src/Service.php')&&is_readable($p.'/private-access-check.txt')]);
