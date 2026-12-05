const test=require('node:test'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const {run,view,automate,payment}=require('../lib/field-operations');
const {receive}=require('../lib/contact');
const manager={kind:'account',id:'owner',role:'Manager',name:'Owner',active:true};
const tech={...manager,id:'t1',role:'Technician'},other={...tech,id:'t2'};
const client={...manager,id:'c',role:'Client'}, outsider={...client,id:'z'};
function fixture(){return structuredClone([manager,tech,other,client,outsider,{kind:'site',id:'s',client:'c',name:'Property',pin:{latitude:36,longitude:-96}},
 {kind:'job',id:'j',site:'s',client:'c',title:'Test work',number:1001,tech:'t1',status:'Scheduled',day:'2099-04-01',start:'09:00',duration:60,history:[],version:1}]);}
function cmd(rows,actor,op,p){return run(rows,actor,op,{requestId:randomUUID(),...p});}
test('mobile quote snapshots prices, records consent and creates exactly one approved estimate',()=>{
 const r=fixture();for(const [name,cents] of [['Basic',10000],['Enhanced',15000],['Premium',20000]])cmd(r,manager,'price',{name,cents});
 cmd(r,tech,'quote',{job:'j',items:r.filter(x=>x.kind==='price').map(x=>x.id),apr:0,months:10});
 const q=r.find(x=>x.kind==='offer');assert.equal(payment(15000,0,10),1500);
 const data={id:q.id,choice:1,consent:true,signer:'Test client',signature:[[10,10,0],[50,60,1],[80,90,1]],requestId:randomUUID()};
 assert.throws(()=>cmd(r,outsider,'sign',data));
 run(r,client,'sign',data);run(r,client,'sign',data);const bills=r.filter(x=>x.kind==='bill');
 assert.equal(bills.length,1);assert.equal(bills[0].total,15000);assert.equal(bills[0].decision,'Approved');assert.equal(view(r,outsider).quotes.length,0);
});
test('stock transfer, idempotent retry, minimum and insufficient inventory',()=>{
 const r=fixture();for(const location of ['Warehouse','Truck A'])cmd(r,manager,'part',{name:'Filter',sku:'123',location,minimum:2});
 cmd(r,tech,'move',{sku:'123',to:'Warehouse',qty:6});const fields={sku:'123',from:'Warehouse',to:'Truck A',qty:4,requestId:randomUUID()};
 run(r,tech,'move',fields);run(r,tech,'move',fields);assert.deepEqual(view(r,tech).parts[0].locations.map(x=>x.onHand),[2,4]);
 assert.throws(()=>cmd(r,tech,'move',{...fields,qty:5,requestId:randomUUID()}));assert.deepEqual(view(r,client).parts,[]);
});
test('equipment and repairs respect property ownership',()=>{
 const r=fixture();cmd(r,tech,'equipment',{site:'s',name:'Roof unit',model:'Test',serial:'123',warranty:'Unknown'});
 const a=r.find(x=>x.kind==='equipment');cmd(r,tech,'repair',{asset:a.id,note:'Filter replaced',job:'j'});
 assert.equal(view(r,client).repairs.length,1);assert.equal(view(r,outsider).assets.length,0);
 assert.throws(()=>cmd(r,other,'repair',{asset:a.id,note:'wrong site'}));
});
test('agreement books tune-ups, invoices once per due date and stops at expiry',()=>{
 const r=fixture();cmd(r,manager,'agreement',{name:'Seasonal',job:'j',tech:'t1',visit:'2099-04-02',bill:'2099-04-02',renew:'2099-05-02',cents:9000,billMonths:1,visitMonths:6,start:'10:00',duration:60});
 automate(r,'2099-04-02');automate(r,'2099-04-02');assert.equal(r.filter(x=>x.kind==='bill').length,1);
 assert.equal(r.find(x=>x.kind==='job'&&x.agreement).status,'Scheduled');
 automate(r,'2099-09-02');assert.equal(r.filter(x=>x.kind==='bill').length,2);assert.equal(r.filter(x=>x.kind==='job'&&x.agreement).length,1);
});
test('route preview preserves booked visits and enforces matching plan upon apply',()=>{
 const r=fixture();r.push({kind:'job',id:'requested',site:'s',client:'c',title:'Add-on',status:'Requested',preferred:'2099-04-01',duration:60,version:1,history:[]});
 const p={day:'2099-04-01',depot:'s',tech1:'t1',tech2:'t2'};const plan=run(r,manager,'route-preview',p);
 assert.equal(plan.stops.length,1);assert.throws(()=>cmd(r,manager,'route-apply',{...p,checksum:'stale'}));
 cmd(r,manager,'route-apply',{...p,checksum:require('node:crypto').createHash('sha256').update(JSON.stringify(plan)).digest('hex')});
 assert.equal(r.find(x=>x.id==='requested').status,'Scheduled');assert.equal(r.find(x=>x.id==='j').start,'09:00');
});
test('quote intake records scope and routes the lead, with a safe replay',async()=>{
 const r=fixture();cmd(r,manager,'lead-route',{topic:'Cooling',assignee:'t1'});
 const store={transaction:fn=>fn(r)},p={requestId:randomUUID(),name:'Test',email:'test@example.invalid',topic:'Cooling',formType:'quote',scope:'Replace roof unit',location:'Glenpool',budget:'Estimate'};
 assert.equal((await receive(store,p,'test','secret')).status,201);assert.equal((await receive(store,p,'test','secret')).status,200);
 assert.equal(view(r,tech).leads[0].intake.location,'Glenpool');assert.equal(view(r,other).leads.length,0);
});
