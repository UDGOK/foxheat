const test=require('node:test'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const {link}=require('../lib/property-email');
const {visible}=require('../lib/domain');
const manager={kind:'account',role:'Manager',active:true,id:'manager'};
const first={kind:'account',id:'first',role:'Client',name:'First',email:'first@example.test',active:true};
const next={...first,id:'next',email:'next@example.test'};
const setup=()=>structuredClone([manager,first,next]);
const apply=(rows,p,actor=manager)=>link(rows,actor,{requestId:randomUUID(),mode:'new',email:first.email,name:'Unit A',address:'10 Example Street',...p},async()=> 'test-hash');
test('one email links multiple properties and preserves isolation and retry identity',async()=>{
 const rows=setup(),requestId=randomUUID();const a=await apply(rows,{requestId,email:'  FIRST@Example.Test '});
 assert.equal(a.siteId,(await apply(rows,{requestId})).siteId);
 await assert.rejects(apply(rows,{requestId,address:'Changed street'}),/Reopen/);
 assert.equal(a.siteId,(await apply(rows,{})).siteId);
 await apply(rows,{name:'Unit B',address:'20 Example Street'});
 assert.equal(visible(rows,first).sites.length,2);assert.equal(visible(rows,next).sites.length,0);
});
test('same address can be registered to another customer without sharing prior documents',async()=>{
 const rows=setup();const {siteId}=await apply(rows,{contact:'First private phone',equipment:'First private notes'});
 rows.push({kind:'job',id:'prior-work',site:siteId,client:first.id},{kind:'bill',id:'old-invoice',job:'prior-work',client:first.id});
 const p={source:siteId,version:1,email:next.email};
 await assert.rejects(apply(rows,{...p,mode:'correct',confirmCorrection:true}),/service history/);
 const result=await apply(rows,{...p,mode:'register'});assert.notEqual(result.siteId,siteId);
 assert.equal((await apply(rows,{...p,mode:'register'})).siteId,result.siteId);
 const b=visible(rows,next);
 assert.equal(b.sites.length,1);assert.equal(b.sites[0].equipment,'');assert.equal(b.sites[0].contact,'');assert.equal(b.jobs.length+b.bills.length,0);
 assert.equal(visible(rows,first).bills.length,1);
});
test('correction requires an explicit manager decision and fresh version',async()=>{
 const rows=setup(),{siteId}=await apply(rows,{});
 const p={source:siteId,mode:'correct',version:1,email:next.email};
 await assert.rejects(apply(rows,p),/Confirm/);
 await assert.rejects(apply(rows,{...p,confirmCorrection:true},first),/Manager/);
 assert.equal((await apply(rows,{...p,confirmCorrection:true})).siteId,siteId);
 assert.equal(visible(rows,first).sites.length,0);assert.equal(visible(rows,next).sites.length,1);
 await assert.rejects(apply(rows,p),/Property changed/);
});
test('new clients use email activation; staff and disabled accounts cannot be linked',async()=>{
 const rows=setup(),p={email:'new@example.test',customerName:'New Customer'};
 await assert.rejects(apply(rows,p),/No client/);
 const result=await apply(rows,{...p,createClient:true});assert.equal(result.needsActivation,true);
 const created=rows.find(r=>r.id===result.clientId);assert.equal(created.role,'Client');assert.equal(created.email,p.email);
 rows.push({...next,role:'Technician',email:'staff@example.test'}, {...next,active:false,email:'inactive@example.test'});
 for(const email of ['staff@example.test','inactive@example.test'])await assert.rejects(apply(rows,{email}),/active client/);
});
