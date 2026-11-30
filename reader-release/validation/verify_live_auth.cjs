"use strict";
const {createHmac} = require("node:crypto");
const API = "https://practice-ave.claua.de/reader-api-v44.php";
const DOMAIN = "https://practice-ave.claua.de";
function die(code) {throw new Error(code)}
function check(cond, code) {if(!cond)die(code)}
let config;
try {config=JSON.parse(process.env.AVE_READER_CONFIG_JSON||"");}catch{die("SECRET_JSON_INVALID")}
check(config?.seed && /^[0-9a-f]{64}$/.test(config.seed),"SECRET_SEED_INVALID");
check(config.db_name==="pfsa_43505241_reader","UNEXPECTED_DATABASE");
const roleToken=role=>createHmac("sha256",Buffer.from(config.seed,"hex")).update("ave-reader-v4:role:"+role).digest("hex");
async function post(op,{token,origin,method="POST"}={}){
  const h={"Content-Type":"application/json"};
  if(token)h.Authorization="Bearer "+token;
  if(origin)h.Origin=origin;
  let res;
  try{
    res=await fetch(API,{method,headers:h,body:method==="POST"?JSON.stringify({op,data:{}}):undefined,redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(19000)});
  }catch(e){
    const code=String(e?.cause?.code||e?.code||e?.name||'UNKNOWN');
    const allowed=new Set(['ENOTFOUND','EAI_AGAIN','ECONNREFUSED','ECONNRESET','ETIMEDOUT','UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','CERT_HAS_EXPIRED','UNABLE_TO_VERIFY_LEAF_SIGNATURE','ERR_TLS_CERT_ALTNAME_INVALID','TimeoutError']);
    die('NETWORK_'+(allowed.has(code)?code.replace(/[^A-Za-z0-9_]/g,'_'):'UNCLASSIFIED'));
  }
  if(res.status>=300&&res.status<400)die("UNEXPECTED_REDIRECT");
  const type=res.headers.get("content-type")||"";
  if(!type.toLowerCase().includes("application/json"))die("NON_JSON_HOST_RESPONSE");
  let obj;
  try{obj=await res.json()}catch{die("INVALID_JSON_HOST_RESPONSE")}
  return {status:res.status,body:obj};
}
(async()=>{
  const anon=await post("whoami");
  check(anon.status===401&&anon.body?.error==="AUTH_REQUIRED","UNAUTHENTICATED_API_NOT_DENIED");
  console.log("PASS API_UNAUTHENTICATED_DENIED");
  const invalid=await post("whoami",{token:"f".repeat(64)});
  check(invalid.status===401&&invalid.body?.error==="AUTH_REQUIRED","INVALID_TOKEN_NOT_DENIED");
  console.log("PASS API_INVALID_TOKEN_DENIED");
  const learner=roleToken("learner");
  const auth=await post("whoami",{token:learner});
  check(auth.status===200&&auth.body?.ok===true&&auth.body?.data?.role==="learner"&&auth.body?.data?.id==="reader-learner","LEARNER_WHOAMI_UNAVAILABLE");
  console.log("PASS LEARNER_WHOAMI");
  const cross=await post("whoami",{token:learner,origin:"https://invalid.example"});
  check(cross.status===403&&cross.body?.error==="ORIGIN_DENIED","FOREIGN_ORIGIN_NOT_DENIED");
  console.log("PASS API_FOREIGN_ORIGIN_DENIED");
  const status=await post("status",{token:learner,origin:DOMAIN});
  check(status.status===200&&status.body?.ok===true,"DATABASE_STATUS_UNAVAILABLE");
  const state=status.body.data||{};
  check(state.history_verified===false,"HISTORY_FLAG_UNEXPECTED");
  check(state.level==="L4","LEVEL_UNEXPECTED");
  check(state.inventory&&Object.values(state.inventory).every(x=>x===0),"INVENTORY_NOT_EMPTY_REQUIRES_REVIEW");
  check(state.decision?.action==="HOLD"&&state.decision?.reason==="AUTHORITATIVE_HISTORY_UNVERIFIED","ISSUE_GATE_NOT_CLOSED");
  console.log("PASS DATABASE_INITIALIZATION_AND_STATUS");
  console.log("PASS HISTORY_UNVERIFIED_ISSUE_GATE");
  console.log("PASS INVENTORY_ZERO_NO_AUTO_ISSUE");
  console.log("LIVE_DB_AUTH_SMOKE_PASS");
})().catch(e=>{console.error("LIVE_DB_AUTH_SMOKE_STOPPED",String(e?.message||"UNKNOWN").replace(/[^A-Z0-9_]/g,"").slice(0,80));process.exitCode=1});
