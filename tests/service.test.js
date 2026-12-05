const test=require('node:test'),assert=require('node:assert/strict');
const {createService}=require('../lib/service'),{sqliteStore}=require('../scripts/local');
const {generate,today}=require('../lib/domain');
const env={FOX_MANAGER_NAME:'Dispatch',FOX_MANAGER_EMAIL:'ops@example.test',FOX_MANAGER_PASSWORD:'manager-pass-example',FOX_SESSION_SECRET:'ci-only-'.repeat(8)};
test('dispatch, access boundaries, recurring visits, payments, revocation and durable storage',async()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'fox-test-')),filename=path.join(tmp,'data.db');
 const store=sqliteStore(filename);const mailbox=new Map();const service=createService(store,env,{sendCode:async m=>mailbox.set(m.to,m.code)});await service.init();
 const call=(route,body,cookie)=>service.handle(route,{intent:'service-desk',body,cookie,ip:'test'});
 const login=async(email,password)=>{let r=await call('login',{email,password});if(r.status===202){assert.ok(!r.cookie);r=await call('verify',{challenge:r.body.challenge,code:mailbox.get(email)});}assert.equal(r.status,200);return r.cookie.split(';')[0];};
 const cmd=(cookie,action,data)=>call('command',{action,data},cookie);
 const ok=async promise=>{const r=await promise;assert.equal(r.status,200,JSON.stringify(r.body));return r.body;};
 const mgr=await login(env.FOX_MANAGER_EMAIL,env.FOX_MANAGER_PASSWORD);
 const password='customer-pass-example';
 const users={};
 for(const [name,role] of [['A','Client'],['B','Client'],['T','Technician'],['U','Technician']]){
   const email=name.toLowerCase()+'@example.test';const d=await ok(cmd(mgr,'account',{name,email,password,role}));users[name]={...d.people.find(p=>p.email===email),cookie:await login(email,password)};
 }
 const sites={};for(const name of ['A','B']){const d=await ok(cmd(mgr,'site',{name:name+' property',client:users[name].id,address:'Example Street'}));sites[name]=d.sites.find(s=>s.client===users[name].id).id;}
 const request={site:sites.A,title:'Diagnose rooftop unit',priority:'Urgent',category:'Heating & air'};
 assert.equal((await cmd(users.B.cookie,'job',request)).status,403);
 assert.equal((await cmd(users.A.cookie,'account',{name:'x',role:'Manager'})).status,403);
 let d=await ok(cmd(users.A.cookie,'job',request)),job=d.jobs[0];
 const j2=(await ok(cmd(mgr,'job',{...request,title:'Inspect drain'}))).jobs[1];
 assert.equal((await ok(call('workspace',{},users.B.cookie))).jobs.length,0);
 const booking={tech:users.T.id,day:'2027-01-07',start:'09:00',duration:60};
 d=await ok(cmd(mgr,'dispatch',{...booking,id:job.id,version:job.version}));job=d.jobs[0];
 assert.equal((await cmd(mgr,'dispatch',{...booking,id:j2.id,version:j2.version})).status,409);
 assert.equal((await cmd(users.U.cookie,'progress',{id:job.id,version:job.version,status:'Complete'})).status,403);
 d=await ok(cmd(users.T.cookie,'progress',{id:job.id,version:job.version,status:'On site',note:'Checked in'}));
 assert.equal(d.jobs.length,1);assert.equal(d.bills.length,0);assert.equal(d.jobs[0].history.at(-1).text,'On site · Checked in');
 const draft={job:job.id,type:'Invoice',lines:[{description:'Service',qty:2,cents:12550}],taxCents:125,due:'2027-01-20'};
 const invoice=(await ok(cmd(mgr,'bill',draft))).bills[0];assert.equal(invoice.total,25225);
 assert.equal((await cmd(users.A.cookie,'payment',{id:invoice.id,version:1,cents:10,reference:'x'})).status,403);
 const payment={id:invoice.id,version:1,cents:10000,reference:'Check 1001'};
 const results=await Promise.all([cmd(mgr,'payment',payment),cmd(mgr,'payment',payment)]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 assert.equal((await cmd(mgr,'payment',{...payment,version:2,cents:99999})).status,400);
 const estimate=(await ok(cmd(mgr,'bill',{...draft,type:'Estimate'}))).bills.at(-1);
 assert.equal((await cmd(users.B.cookie,'decision',{id:estimate.id,version:1,decision:'Approved'})).status,403);
 await ok(cmd(users.A.cookie,'decision',{id:estimate.id,version:1,decision:'Approved'}));
 const converted=await ok(cmd(mgr,'convert',{id:estimate.id,version:2,due:'2027-02-01'}));
 const linked=converted.bills.find(b=>b.estimateId===estimate.id);assert.equal(linked.total,estimate.total);
 assert.equal((await cmd(mgr,'convert',{id:estimate.id,version:3,due:'2027-02-01'})).status,409);
 await ok(cmd(mgr,'plan',{site:sites.A,title:'Filter change',category:'Building maintenance',due:today(),interval:30}));
 await service.maintenance();await service.maintenance();
 const after=await ok(call('workspace',{},mgr));assert.equal(after.jobs.filter(j=>j.occurrence).length,1);assert.ok(after.plans[0].due>today());
 const a=after.people.find(x=>x.id===users.A.id);await ok(cmd(mgr,'account',{...a,active:false}));
 assert.equal((await call('workspace',{},users.A.cookie)).status,401);
 assert.equal((await call('workspace',{},'')).status,401);
 assert.equal((await service.handle('workspace',{cookie:mgr})).status,403);
 assert.doesNotMatch(JSON.stringify(after),/passwordHash|sessionVersion/);
 store.db.close();const reopened=sqliteStore(filename);const svc=createService(reopened,env);await svc.init();
 assert.equal((await svc.handle('workspace',{intent:'service-desk',cookie:mgr})).body.jobs.length,3);
 reopened.db.close();fs.rmSync(tmp,{recursive:true,force:true});
});

