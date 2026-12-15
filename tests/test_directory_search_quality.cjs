'use strict';
const assert=require('node:assert/strict');
const search=require('../site/atlas-search.js');
const match=(q,fields)=>search.analyze(search.prepare(q),fields);
const examples=[
 ['合并ＰＤＦ',['Adobe Acrobat PDF 合并']],
 ['PDF分割',['Adobe Acrobat PDF 拆分']],
 ['压缩PDF',['Smallpdf','','','文件转换与压缩']],
 ['压缩图片',['Squoosh','','','浏览器内图片格式转换和压缩']],
 ['图像格式转换',['Squoosh','','','浏览器内图片格式转换和压缩']],
 ['二维码生成器',['QRCode Monkey','','','生成并美化二维码']],
 ['生成二维码',['QRCode Monkey','','','生成并美化二维码']],
 ['正则测试',['regex101','','','正则表达式测试和语法解释']],
 ['测试网速',['Speedtest']],
 ['谷歌地图',['Google Maps']],
 ['谷歌学术',['Google Scholar']],
 ['牛津词典',["Oxford Learner's Dictionaries"]],
 ['维基百科',['Wikipedia']]
];
for(const [q,fields] of examples){
 assert(match(q,fields).rank>0,q);
 for(const invalid of ['不要'+q,q+'但不上传',q+'非官方',q+'不存在']){
  assert.equal(match(invalid,fields).rank,-1,invalid);
 }
}
for(const [q,name] of [['合并PDF','Adobe Acrobat PDF 拆分'],['图片压缩','图片编辑'],['压缩PDF','PDF.js'],['谷歌地图','Google Earth'],['谷歌地图','Google Maps Guide'],['ip','Wikipedia'],['ip','ezyZip'],['ip','Tripartite Alliance'],['ai','Email'],['ipv6','IP.SB'],['smallpdf','Adobe Acrobat PDF 合并']]){
 assert.equal(match(q,[name]).rank,-1,q+' should reject '+name);
}
for(const name of ['IP.SB','Test IPv6','IPv4','my-ip','公网IP查询','Wikipedia / IP']){
 assert(match('ip',[name]).rank>0,name);
}
assert.equal(match('维基百科',['Wikipedia']).kind,'synonym');
assert.equal(match('图片格式转换',['图片格式转换']).kind,'exact');
assert.equal(match('合并pdf',['Adobe Acrobat PDF 合并']).kind,'synonym');
for(const term of ['x','9','z3','xyt','8c3']){
 for(const a of ['','0','a','_','/','中','-']){
  for(const b of ['','9','z','_','/','文','-']){
   const literal=a+term+b;
   const expected=new RegExp('(?:^|[^a-z0-9])'+term+'(?:$|[^a-z0-9])').test(literal);
   assert.equal(match(term,[literal]).rank>0,expected,literal);
  }
 }
}
console.log('PASS: 13 positive lexical examples, 52 qualified negatives, 245 short-token boundaries, alias direction and provenance');
