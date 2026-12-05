'use strict';
// End-to-end API acceptance suite. Only run with synthetic accounts in a disposable environment.
const assert=require('node:assert/strict'),fs=require('node:fs');
if(fs.existsSync('.env'))process.loadEnvFile('.env');
const origin=process.env.TEST_ORIGIN||'http://127.0.0.1:1337';
async function request(action,body,cookie='',expected=200){
  const r=await fetch(origin+'/api/fox/'+action,{method:body?'POST':'GET',headers:{'X-Fox-Portal':'service-desk','Content-Type':'application/json',cookie},body:body?JSON.stringify(body):undefined});
  const result=await r.json();assert.equal(r.status,expected,action+': '+JSON.stringify(result.error||'Unexpected response'));
  return {data:result,cookie:r.headers.get('set-cookie')?.split(';')[0]};
}
async function main(){
  const tag=Date.now().toString(36),pw='QA-'+crypto.randomUUID();
  const manager=(await request('login',{email:process.env.FOX_MANAGER_EMAIL,password:process.env.FOX_MANAGER_PASSWORD})).cookie;
  const doAs=(c,action,data,status=200)=>request('command',{action,data},c,status);
  const users={};
  for(const [name,role] of [['A','Client'],['B','Client'],['T','Technician'],['U','Technician']]){
    const email='qa-'+name.toLowerCase()+'-'+tag+'@example.test';
    const {data}=await doAs(manager,'account',{name:'QA '+name+' '+tag,role,email,password:name==='A'?'':pw});
    const a=data.people.find(p=>p.email===email);
    const login=()=>request('login',{email,password:pw},'',role==='Client'?202:200);
    const step=name==='A'?await request('activate',{email},'',202):await login();
    let session=step.cookie;
    if(role==='Client'){
      assert.ok(!session);const {challenge}=step.data;const inbox=JSON.parse(fs.readFileSync(process.env.FOX_TEST_INBOX,'utf8'));assert.equal(inbox.to,email);
      await request('resend',{challenge},'',429);
      await request('verify',{challenge,code:'wrong',newPassword:pw},'',400);
      session=(await request('verify',{challenge,code:inbox.code,newPassword:pw})).cookie;
      await request('verify',{challenge,code:inbox.code,newPassword:pw},'',401);
      assert.ok((await request('login',{email,password:pw})).cookie);
    }
    users[name]={...a,cookie:session};
  }
  const {A,B,T,U}=users;
  let result=await doAs(manager,'site',{name:'QA site '+tag,client:A.id,address:'Example address',equipment:'RTU 1 · roof',contact:'QA'});
  const site=result.data.sites.find(s=>s.client===A.id);
  const base={title:'QA roof inspection',site:site.id,category:'Inspection',priority:'Priority',preferred:'2028-05-01'};
  await doAs(B.cookie,'job',base,403);await doAs(T.cookie,'account',{},403);
  result=await doAs(A.cookie,'job',base);let job=result.data.jobs[0];
  const j2=(await doAs(manager,'job',{...base,title:'QA second visit'})).data.jobs.find(j=>j.title==='QA second visit'&&j.client===A.id);
  const slot={tech:T.id,day:'2028-05-01',start:'09:00',duration:60};
  result=await doAs(manager,'dispatch',{...slot,id:job.id,version:job.version});job=result.data.jobs.find(j=>j.id===job.id);
  await doAs(manager,'dispatch',{...slot,id:j2.id,version:j2.version},409);
  await doAs(U.cookie,'progress',{id:job.id,status:'On site',version:job.version},403);
  await doAs(T.cookie,'progress',{id:job.id,version:job.version,status:'On site',note:'Technician arrived.'});
  const customer=(await request('workspace',null,A.cookie)).data;
  assert.equal(customer.jobs.find(j=>j.id===job.id).history.at(-1).text,'On site · Technician arrived.');
  const other=(await request('workspace',null,B.cookie)).data;assert.equal(other.jobs.length,0);assert.equal(other.sites.length,0);
  const bill={job:job.id,type:'Estimate',lines:[{description:'Inspection',qty:2,cents:12000}],taxCents:600,due:'2028-05-15'};
  let estimate=(await doAs(manager,'bill',bill)).data.bills.find(b=>b.job===job.id);
  await doAs(B.cookie,'decision',{id:estimate.id,version:1,decision:'Approved'},403);
  await doAs(A.cookie,'decision',{id:estimate.id,version:1,decision:'Approved'});
  const docs=(await doAs(manager,'convert',{id:estimate.id,version:2,due:'2028-05-30'})).data.bills;
  const invoice=docs.find(b=>b.estimateId===estimate.id);assert.equal(invoice.total,24600);
  await doAs(manager,'payment',{id:invoice.id,version:1,cents:11600,reference:'QA partial'});
  await doAs(manager,'payment',{id:invoice.id,version:1,cents:11600,reference:'Retry'},409);
  await doAs(manager,'payment',{id:invoice.id,version:2,cents:13000,reference:'QA balance'});
  const paid=(await request('workspace',null,A.cookie)).data.bills.find(b=>b.id===invoice.id);
  assert.equal(paid.payments.reduce((s,x)=>s+x.cents,0),paid.total);
  assert.equal((await request('workspace',null,T.cookie)).data.bills.length,0);
  const plan=(await doAs(manager,'plan',{site:site.id,title:'QA recurring',category:'Building maintenance',interval:30,due:'2025-01-01'})).data.plans.find(p=>p.client===A.id);
  await doAs(manager,'generate',{});await doAs(manager,'generate',{});
  const current=(await request('workspace',null,A.cookie)).data;
  assert.equal(current.jobs.filter(j=>j.occurrence?.startsWith(plan.id+'/')).length,1);
  const work=(operation,data,cookie=manager,expected=200)=>request('field',{operation,data:{requestId:crypto.randomUUID(),...data}},cookie,expected);
  await work('view',{},'',401);
  const linked=await work('link-property-email',{mode:'new',email:A.email.toUpperCase(),expectedClient:A.id,name:'QA additional property '+tag,address:'QA additional address'});
  assert.ok((await request('workspace',null,A.cookie)).data.sites.some(s=>s.id===linked.data.siteId));
  assert.ok(!(await request('workspace',null,B.cookie)).data.sites.some(s=>s.id===linked.data.siteId));
  const alternate=await work('link-property-email',{mode:'register',source:site.id,version:site.version,email:B.email,expectedClient:B.id});
  assert.notEqual(alternate.data.siteId,site.id);
  const bWorkspace=(await request('workspace',null,B.cookie)).data;
  assert.ok(bWorkspace.sites.some(s=>s.id===alternate.data.siteId));
  assert.ok(!bWorkspace.jobs.some(j=>j.site===site.id)&&!bWorkspace.bills.some(b=>b.job===job.id));
  await work('link-property-email',{mode:'correct',source:site.id,version:site.version,email:B.email,confirmCorrection:true},manager,409);
  await work('link-property-email',{mode:'new',email:A.email,name:'Forbidden',address:'QA address'},A.cookie,403);
  const multi={client:B.id,email:B.email,properties:[{source:site.id,version:site.version},{name:'Warehouse',address:'111 QA Ave'}]};
  const additions=(await work('customer-properties',multi)).data.siteIds;
  assert.equal(additions.length,2);assert.equal(additions[0],alternate.data.siteId);
  await work('customer-properties',multi,A.cookie,403);
  await work('customer-properties',{...multi,change:'remove',properties:[{source:additions[1],version:1},{source:site.id,version:1}]},manager,409);
  const stillAssigned=(await request('workspace',null,B.cookie)).data.sites.find(s=>s.id===additions[1]);
  assert.ok(stillAssigned&&!stillAssigned.removedFromCustomer);
  const edits=additions.map((id,i)=>({source:id,version:1,name:'QA Building '+i,address:'QA Street '+i}));
  await work('customer-properties',{...multi,change:'edit',properties:edits});
  const remove={...multi,change:'remove',properties:additions.map(source=>({source,version:2})),requestId:crypto.randomUUID()};
  await work('customer-properties',remove);await work('customer-properties',remove);
  const removed=(await request('workspace',null,B.cookie)).data.sites.filter(s=>additions.includes(s.id));
  assert.ok(removed.length===2&&removed.every(s=>s.removedFromCustomer&&s.version===3));
  await doAs(B.cookie,'job',{...base,site:additions[1]},403);
  await work('equipment',{site:site.id,name:'QA rooftop',model:'QA-1',serial:tag,warranty:'Unknown'},T.cookie);
  const unit=(await work('view',{},A.cookie)).data.assets.find(x=>x.serial===tag);
  assert.ok(unit);assert.ok(!(await work('view',{},B.cookie)).data.assets.some(x=>x.id===unit.id));
  const jpeg='/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==';
  await work('repair',{asset:unit.id,job:job.id,note:'QA repair photo',image:jpeg},T.cookie);
  const rec=(await work('view',{},A.cookie)).data.repairs.find(x=>x.asset===unit.id);
  assert.equal((await work('photo',{id:rec.id},A.cookie)).data.image,jpeg);
  await work('photo',{id:rec.id},B.cookie,404);
  for(const location of ['Van QA','Warehouse QA'])await work('part',{name:'QA filter',sku:tag,location,minimum:2});
  await work('move',{sku:tag,to:'Warehouse QA',qty:5},T.cookie);
  const move={sku:tag,from:'Warehouse QA',to:'Van QA',qty:2,requestId:crypto.randomUUID()};
  await work('move',move,T.cookie);await work('move',move,T.cookie);
  const part=(await work('view',{},T.cookie)).data.parts.find(x=>x.sku===tag);
  assert.equal(part.locations.find(x=>x.name==='Van QA').onHand,2);
  const quoteItems=[];
  for(const [n,cents] of [[1,10000],[2,20000],[3,30000]]){
    const name='QA '+tag+' '+n;await work('price',{name,cents});
    quoteItems.push((await work('view',{},T.cookie)).data.prices.find(x=>x.name===name).id);
  }
  await work('quote',{job:job.id,items:quoteItems,apr:0,months:12},T.cookie);
  const offer=(await work('view',{},A.cookie)).data.quotes.find(x=>x.job===job.id);
  const sign={id:offer.id,choice:1,consent:true,signature:[[10,10,0],[22,24,1],[44,37,1]],signer:'QA homeowner'};
  await work('sign',sign,B.cookie,403);await work('sign',sign,A.cookie);
  assert.ok((await request('workspace',null,A.cookie)).data.bills.some(b=>b.quote===offer.id&&b.total===20000&&b.decision==='Approved'));
  console.log('PASS · field API, account scoping, repair photos, stock retry and signed mobile quote');
  const me=(await request('workspace',null,A.cookie)).data.me;
  await doAs(manager,'account',{...me,active:false});
  await request('workspace',null,A.cookie,401);await request('logout',{},T.cookie);await request('workspace',null,T.cookie,401);
  console.log('PASS · assigned email activation, password + OTP, resend/replay protection, all three roles, client isolation, technician dispatch, progress, scheduling conflicts, estimates, approval, conversion, invoice payments, recurring maintenance, logout and revocation');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});

