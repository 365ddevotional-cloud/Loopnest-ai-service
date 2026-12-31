import test from "node:test";
import assert from "node:assert/strict";
import type { Pool } from "pg";
import type { Express } from "express";
import {createDailyEmailService,deliveryWindow,freeCreditBalance,makeDevotionalEmail,unsubscribeToken,verifyUnsubscribeToken} from "./daily-devotional-email";

const id="a1234567-1234-1234-1234-123456789abc";
const devotional={title:"Faith <today>",scriptureReference:"Psalm 23:1",scriptureText:"The Lord is my shepherd.",content:"A reflection\n\n<script>evil</script>",prayerPoints:["Pray & trust"],faithDeclarations:["God loves me"]};
const free=(credits:number)=>({plan:[{type:"free",creditsType:"sendLimit",credits}]});
test("delivery window respects America/Chicago and DST",()=>{
  assert.deepEqual(deliveryWindow(new Date("2026-12-30T13:00:00Z")),{date:"2026-12-30",open:true});
  assert.equal(deliveryWindow(new Date("2026-12-30T17:00:00Z")).open,false);
  assert.equal(deliveryWindow(new Date("2027-07-01T12:00:00Z")).open,true);
  assert.equal(deliveryWindow(new Date("2027-07-01T11:59:59Z")).open,false);
});
test("unknown, paid, extra mail plans and invalid balances fail closed",()=>{
  assert.equal(freeCreditBalance(free(172)),172);
  for(const data of [null,{},free(301),free(-1),free(1.5),{plan:[{type:"premium",credits:300,creditsType:"sendLimit"}]},{plan:[...free(200).plan,{type:"payAsYouGo",credits:100}]}]) assert.equal(freeCreditBalance(data),null);
});
test("unsubscribe signatures are account-specific, reject tampering, and link is explicit",()=>{
  const token=unsubscribeToken(id,"secret");
  assert.equal(verifyUnsubscribeToken(token,"secret"),id);
  assert.equal(verifyUnsubscribeToken(token,"other"),null);
  assert.equal(verifyUnsubscribeToken(token.slice(0,-1)+"z","secret"),null);
  assert.equal(verifyUnsubscribeToken(undefined,"secret"),null);
  const full=makeDevotionalEmail(devotional,"2026-12-30",{id,format:"full"},"secret");
  assert.match(full.html,/&lt;script&gt;evil&lt;\/script&gt;/);
  assert.ok(!full.html.includes("<script>"));
  assert.match(full.html,/Pray &amp; trust/);
  assert.ok(full.html.includes("/daily-email/unsubscribe#"+token));
  assert.match(full.text,/Unsubscribe:/);
  assert.ok(!makeDevotionalEmail(devotional,"2026-12-30",{id,format:"link"},"secret").html.includes("A reflection"));
});
test("subscription and delivery lifecycle, reserve, repeat runs, unsubscribe without sending real mail",async()=>{
  const old={...process.env};
  process.env.BREVO_API_KEY="simulated-key";process.env.SESSION_SECRET="test-only-secret";process.env.EMAIL_FROM="test@365dailydevotional.com";
  const subs:any[]=[]; const attempts=new Map<string,string>(); let sent=0; let availableCredits=300; let account:any=null; let providerFailure=false;
  const result=(rows:any[]=[])=>({rows,rowCount:rows.length});
  const query=async(sql:string,params:any[]=[])=>{
    if(/^\s*CREATE|^(BEGIN|COMMIT|ROLLBACK)|pg_advisory_xact_lock|pg_advisory_unlock/.test(sql))return result();
    if(sql.includes("pg_try_advisory_lock"))return result([{acquired:true}]);
    if(sql.includes("SELECT format,email")||sql.includes("SELECT id,email FROM")) return result(subs.filter(s=>s.uid===params[0]));
    if(sql.includes("SELECT 1 FROM daily_devotional_email_subscribers"))return result(subs.filter(s=>s.email===params[0]&&s.uid!==params[1]));
    if(sql.includes("count(*)")&&sql.includes("subscribers"))return result([{n:subs.length}]);
    if(sql.includes("INSERT INTO daily_devotional_email_subscribers")){const sub={id:params[0],uid:params[1],email:params[2],format:params[3]};const ix=subs.findIndex(s=>s.uid===sub.uid);if(ix>=0)subs[ix]=sub;else subs.push(sub);return result();}
    if(sql.includes("DELETE FROM daily_devotional_email_subscribers")){const ix=subs.findIndex(s=>sql.includes("WHERE uid=")?s.uid===params[0]:s.id===params[0]);if(ix>=0)subs.splice(ix,1);return result();}
    if(sql.includes("SELECT id,uid,email,format")&&sql.includes("WHERE id")) return result(subs.filter(s=>s.id===params[0]));
    if(sql.includes("SELECT id,uid,email,format"))return result(subs.slice());
    if(sql.includes("SELECT 1 FROM daily_devotional_email_attempts"))return result(attempts.has(params.join(":"))?[{}]:[]);
    if(sql.includes("count(*)")&&sql.includes("attempts"))return result([{n:attempts.size}]);
    if(sql.includes("INSERT INTO daily_devotional_email_attempts")){const k=params.join(":");if(attempts.has(k))return result();attempts.set(k,"attempted");return result([{}]);}
    if(sql.includes("UPDATE daily_devotional_email_attempts")){attempts.set(params.slice(0,2).join(":"),params[2]);return result();}
    if(sql.includes("DELETE FROM daily_devotional_email_attempts"))return result();
    throw Error("Unexpected SQL: "+sql);
  };
  const pool={query,connect:async()=>({query,release(){}})} as unknown as Pool;
  const handlers=new Map<string,any>();
  const app=Object.fromEntries(["get","put","delete","post"].map(method=>[method,(path:string,fn:any)=>handlers.set(method+path,fn)])) as unknown as Express;
  async function request(method:string,path:string,token:string|null,body:any={}){
    const response={code:200,data:null as any,status(code:number){this.code=code;return this;},json(data:any){this.data=data;return this;},setHeader(){}};
    await handlers.get(method+"/api/daily-email/"+path)({headers:token?{authorization:"Bearer "+token}:{},body},response);
    return response;
  }
  try{
    const service=createDailyEmailService({pool,verifyToken:async v=>({uid:v,email:v+"@example.com",email_verified:v!=="unverified"}),readDevotional:async()=>devotional,now:()=>new Date("2026-12-30T14:00:00Z"),fetcher:async(input,init)=>{
      if(String(input).endsWith("/account"))return Response.json(account??free(availableCredits));
      assert.match(String(input),/smtp\/email$/);assert.equal(init?.method,"POST");sent++;availableCredits--;return Response.json({}, {status:providerFailure?429:201});
    }});
    await service.setup();service.register(app);
    assert.equal((await request("put","subscription",null,{format:"link",consent:true})).code,401);
    assert.equal((await request("put","subscription","unverified",{format:"link",consent:true})).code,403);
    assert.equal((await request("put","subscription","alice",{format:"full"})).code,400);
    account={plan:[{type:"premium",credits:300,creditsType:"sendLimit"}]};
    assert.equal((await request("put","subscription","alice",{format:"full",consent:true})).code,503);
    account=null;
    assert.equal((await request("put","subscription","alice",{format:"full",consent:true})).code,200);
    assert.equal((await request("get","status","alice")).data.subscribed,true);
    availableCredits=100;await service.tick();assert.equal(sent,0);
    availableCredits=300;await service.tick();await service.tick();assert.equal(sent,1);
    assert.equal((await request("put","subscription","alice",{format:"link",consent:true})).data.format,"link");
    await service.tick();assert.equal(sent,1);
    const unsubscribe=unsubscribeToken(subs[0].id,process.env.SESSION_SECRET!);
    assert.equal((await request("post","unsubscribe",null,{token:"invalid"})).code,400);
    assert.equal((await request("post","unsubscribe",null,{token:unsubscribe})).data.subscribed,false);
    assert.equal((await request("get","status","alice")).data.subscribed,false);
    for(let i=0;i<50;i++)assert.equal((await request("put","subscription","user"+i,{format:"link",consent:true})).code,200);
    assert.equal((await request("put","subscription","overflow",{format:"link",consent:true})).code,409);
    providerFailure=true;await service.tick();assert.equal(sent,2);assert.equal(subs.length,50);
    assert.equal((await request("delete","subscription","user0")).data.subscribed,false);
  } finally {for(const name of ["BREVO_API_KEY","SESSION_SECRET","EMAIL_FROM"])if(old[name]===undefined)delete process.env[name];else process.env[name]=old[name];}
});
