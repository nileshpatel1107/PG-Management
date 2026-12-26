// Use a disposable local PGMS database. This test creates and archives real records.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
const base = process.env.NOTICE_TEST_URL;
assert.match(base || "", /^http:\/\/localhost:\d+\/api$/);
const tag=process.env.NOTICE_TEST_TAG || randomUUID().slice(0,8);
const password=process.env.NOTICE_FIXTURE_PASSWORD || randomUUID();

async function api(token,path,body,status=200,method=body?"POST":"GET"){
  const r=await fetch(base+path,{method,headers:{"Content-Type":"application/json",...(token&&{Authorization:"Bearer "+token})},body:body?JSON.stringify(body):undefined});
  const result=await r.json().catch(()=>({}));
  if(status===null)return r.status;
  assert.equal(r.status,status,path+" "+(result.message||result.title||""));
  return result.data;
}
const login=async (email,password)=> (await api(null,"/auth/login",{email,password})).accessToken;
const admin=await login("admin@pgms.com",process.env.NOTICE_ADMIN_PASSWORD);
const email=name=>name+"-"+tag+"@example.test";
const account=(token,name,role,props={})=>api(token,"/users",{email:email(name),password,role,...props});
const pg=name=>api(admin,"/pg",{name:name+" "+tag,address:"24 Park Road"});
const site=await pg("Orchid House");
const pgId=site.id;
await account(admin,"owner","PGAdmin",{pgId});
await account(admin,"other","PGAdmin",{pgId:(await pg("Lily House")).id});
const owner=await login(email("owner"),password);
const other=await login(email("other"),password);
const room=roomNumber=>api(owner,"/rooms",{pgId,roomNumber,capacity:2});
await room("A-102");
const assignment={roomNumber:"A-102",bedNumber:"B1",monthlyRent:9000};
await account(owner,"isha","Tenant",{...assignment,fullName:"Isha Kapoor"});
const student=await login(email("isha"),password);
const inbox = token => api(token,"/notifications");
const read = (token,id) => api(token,"/notifications/read",[id],204,"PUT");
await api(null,"/notifications",null,401);
const c=await api(student,"/complaints",{title:"Kitchen tap",description:"Please repair the kitchen tap"});
const first=await inbox(owner);
assert.equal(first.unread,1);
assert.equal(first.items[0].message,c.title);
assert.equal((await inbox(other)).items.length,0);
await read(other,first.items[0].id);
assert.equal((await inbox(owner)).unread,1);
await read(owner,first.items[0].id);
assert.equal((await inbox(owner)).unread,0);
for (const status of ["InProgress","InProgress","Resolved"])
  await api(owner,"/complaints/"+c.id+"/status",status,204,"PUT");
assert.equal((await inbox(student)).items.filter(i=>i.kind==="complaint").length,2);
console.log("PASS complaint events, isolation, read state and no-op update");
const {month,today,rows}=await api(student,"/rent");
const tenantId=rows[0].tenantId;
const url="/notifications/rent/"+tenantId;
await api(student,url,null,403,"POST");
await api(other,url,null,404,"POST");
const pay=(amount,expectedBalance)=>api(owner,"/rent/payments",{tenantId,month,paidOn:today,amount,expectedBalance,method:"Cash",requestId:randomUUID()});
await pay(3000,9000);
const remind=()=>api(owner,url,null,null,"POST");
assert.deepEqual((await Promise.all([remind(),remind()])).sort(),[204,409]);
const notices=(await inbox(student)).items.filter(i=>i.kind==="rent");
assert.equal(notices.length,1);
assert.match(notices[0].message,/6,000/);
await pay(6000,6000);
await account(owner,"maya","Tenant",{...assignment,bedNumber:"B2",fullName:"Maya Sharma"});
const maya=await login(email("maya"),password);
const second=(await api(maya,"/rent")).rows[0].tenantId;
if(!process.env.NOTICE_UI_FIXTURE){
  await api(owner,"/rent/payments",{tenantId:second,month,paidOn:today,amount:9000,expectedBalance:9000,method:"Cash",requestId:randomUUID()});
  await api(owner,"/notifications/rent/"+second,null,409,"POST");
}
console.log("PASS payment and reminder checks");
