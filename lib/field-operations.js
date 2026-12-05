'use strict';
const {randomUUID,createHash}=require('node:crypto');
const {execute,required,fail,add,today}=require('./domain');
const {plan}=require('./route-plan');
const topics=require('./contact').topics;
const tiers=['Good','Better','Best'];
const all=(rows,kind)=>rows.filter(r=>r.kind===kind);
function get(rows,kind,id){const r=rows.find(x=>x.kind===kind&&x.id===id);if(!r)fail('Record unavailable.',404);return r;}
function must(ok,message='Manager access required.'){if(!ok)fail(message,403);}
function num(x,min,max){const n=Number(x);if(x===''||!Number.isSafeInteger(n)||n<min||n>max)fail('Check the quantity, price, or interval.');return n;}
function date(x){if(typeof x!=='string'||!/^\d{4}-\d\d-\d\d$/.test(x)||!Number.isFinite(Date.parse(x))||new Date(x+'T12:00Z').toISOString().slice(0,10)!==x)fail('Enter a valid date.');return x;}
function nextMonth(day,months,anchor){const d=new Date(day+'T12:00Z');d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+months);const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(anchor,last));return d.toISOString().slice(0,10);}
function accessible(rows,a,site){return site&&(a.role==='Manager'||site.client===a.id||a.role==='Technician'&&rows.some(j=>j.kind==='job'&&j.site===site.id&&j.tech===a.id));}
function payment(total,rate,months){const r=rate/120000;return Math.round(r?total*r/(1-Math.pow(1+r,-months)):total/months);}
function view(rows,a){
 const manager=a.role==='Manager',staff=manager||a.role==='Technician';
 const sites=all(rows,'site').filter(s=>accessible(rows,a,s)),ids=new Set(sites.map(s=>s.id));
 const jobs=all(rows,'job').filter(j=>manager||j.client===a.id||j.tech===a.id);
 const jobIds=new Set(jobs.map(j=>j.id));
 const assets=all(rows,'equipment').filter(r=>ids.has(r.site));
 const people=all(rows,'account').filter(p=>p.active&&p.role!=='Client');
 const leads=all(rows,'inquiry').filter(r=>manager||staff&&r.assignee===a.id).map(({contactSource,...r})=>r);
 return {me:{id:a.id,name:a.name,role:a.role},sites:sites.map(({id,name,address,pin,removedFromCustomer,deletedAt})=>({id,name,address,pin,removedFromCustomer,deletedAt})),jobs:jobs.map(({id,number,title,site,history,status,day})=>({id,number,title,site,history,status,day})),assets,
   repairs:all(rows,'repair').filter(r=>ids.has(r.site)),prices:staff?all(rows,'price'):[],
   quotes:all(rows,'offer').filter(r=>jobIds.has(r.job)).map(({signature,...q})=>({...q,signed:!!signature})),
   agreements:all(rows,'agreement').filter(r=>ids.has(r.site)),parts:staff?all(rows,'part'):[],
   movements:staff?all(rows,'stockmove').slice(-100).reverse():[],people:staff?people.map(({id,name,role})=>({id,name,role})):[],
   leads,routes:manager?all(rows,'leadroute'):[],topics,day:today()};
}
function run(rows,a,cmd,p){
 const manager=a.role==='Manager',staff=manager||a.role==='Technician';
 if(cmd==='view')return view(rows,a);
 if(cmd==='alerts'){
   must(a.role==='Manager');
   const until=new Date(today()+'T12:00Z');until.setUTCDate(until.getUTCDate()+30);
   return {low:all(rows,'part').reduce((n,p)=>n+p.locations.filter(b=>b.onHand<=b.minimum).length,0),
     renewal:all(rows,'agreement').filter(p=>p.active&&p.renew<=until.toISOString().slice(0,10)).length};
 }
 if(cmd==='photo' ||cmd==='signature'){
   const x=get(rows,cmd==='photo'?'repair':'offer',p.id),site=get(rows,'site',x.site);
   must(accessible(rows,a,site));return cmd==='photo'?{photoId:x.photoId}:{points:x.signature||[]};
 }
 if(cmd==='route-preview'){must(manager);return plan(rows,p);}
 if(!/^[a-f0-9-]{36}$/i.test(p.requestId||''))fail('Refresh and retry.');
 const receipt='field-'+a.id+'-'+p.requestId;
 if(rows.some(r=>r.id===receipt))return {ok:true};
 const save=(kind,values)=>add(rows,kind,values);
 if(cmd==='equipment'){
   must(staff);const site=get(rows,'site',p.site);if(site.deletedAt)fail('Property deleted.',409);must(accessible(rows,a,site));
   const data={site:site.id,client:site.client,name:required(p.name,'unit label'),model:required(p.model,'model'),serial:required(p.serial,'serial number'),refrigerant:String(p.refrigerant||'').slice(0,80),warranty:required(p.warranty,'warranty status',100),warrantyEnd:p.warrantyEnd?date(p.warrantyEnd):''};
   const unit=p.id?get(rows,'equipment',p.id):null;
   if(unit){must(unit.site===site.id);if(unit.version!==Number(p.version))fail('The unit changed. Refresh it.',409);Object.assign(unit,data);unit.version++;}
   else save('equipment',data);
 }else if(cmd==='repair'){
   must(staff);const unit=get(rows,'equipment',p.asset),site=get(rows,'site',unit.site);if(site.deletedAt)fail('Property deleted.',409);must(accessible(rows,a,site));
   const job=p.job?get(rows,'job',p.job):null;if(job)must(job.site===site.id&&(manager||job.tech===a.id));
   save('repair',{asset:unit.id,site:site.id,client:site.client,job:job?.id||'',note:required(p.note,'repair note',3000),by:a.name,photoId:p.photoId||null});
 }else if(cmd==='price'){
   must(manager);const label=required(p.name,'flat-rate item'),amount=num(p.cents,1,100000000);
   const existing=all(rows,'price').find(x=>x.name.toLowerCase()===label.toLowerCase());
   if(existing){existing.cents=amount;existing.version++;}else save('price',{name:label,cents:amount});
 }else if(cmd==='quote'){
   must(staff);const job=get(rows,'job',p.job);must(manager||job.tech===a.id);
   const choices=tiers.map((tier,i)=>{const item=get(rows,'price',p.items?.[i]);return {tier,item:item.name,cents:item.cents};});
   if(!(choices[0].cents<choices[1].cents&&choices[1].cents<choices[2].cents))fail('Choose three options in increasing price order.');
   save('offer',{job:job.id,site:job.site,client:job.client,choices,apr:num(p.apr,0,10000),months:num(p.months,1,360),by:a.name});
 }else if(cmd==='sign'){
   const q=get(rows,'offer',p.id),job=get(rows,'job',q.job);must(manager||job.tech===a.id||q.client===a.id);
   if(q.signedAt)fail('This quote has already been signed.',409);
   const tier=q.choices[num(p.choice,0,2)],name=required(p.signer,'signer name',120);
   if(p.consent!==true||!Array.isArray(p.signature)||p.signature.length<3||p.signature.length>1200||p.signature.some(pt=>!Array.isArray(pt)||pt.length!==3||pt.some((n,i)=>!Number.isInteger(n)||n<0||n>(i===2?1:1000))))fail('Accept the selected price and draw a signature.');
   Object.assign(q,{selected:tier.tier,signedAt:new Date().toISOString(),signer:name,signature:p.signature,witness:a.id,monthly:payment(tier.cents,q.apr,q.months)});
   const before=rows.length;execute(rows,{active:true,role:'Manager',name:a.name},'bill',{job:q.job,type:'Estimate',due:today(),lines:[{description:tier.item,cents:tier.cents,qty:1}]});
   Object.assign(rows[before],{decision:'Approved',decidedAt:q.signedAt,quote:q.id,signer:name});q.estimate=rows[before].id;
 }else if(cmd==='part'){
   must(manager);const sku=required(p.sku,'barcode or SKU',120),name=required(p.name,'part');
   const min=num(p.minimum,0,100000),location=required(p.location,'warehouse or truck',100);
   let item=all(rows,'part').find(r=>r.sku===sku);if(!item)item=save('part',{sku,name,locations:[]});
   item.name=name;let bin=item.locations.find(l=>l.name===location);
   if(!bin)item.locations.push({name:location,onHand:0,minimum:min});else bin.minimum=min;
 }else if(cmd==='move'){
   must(staff);const item=all(rows,'part').find(r=>r.sku===p.sku);if(!item)fail('Unknown barcode or SKU.');
   const qty=num(p.qty,1,100000),from=item.locations.find(l=>l.name===p.from),to=item.locations.find(l=>l.name===p.to);
   if((p.from&&!from)||(p.to&&!to)||(!from&&!to)||from===to)fail('Choose a stock source or destination.');
   if(from&&from.onHand<qty)fail('Insufficient stock.',409);if(from)from.onHand-=qty;if(to)to.onHand+=qty;
   save('stockmove',{sku:item.sku,qty,from:from?.name||'Received',to:to?.name||'Used',by:a.name});
 }else if(cmd==='lead-route'){
   must(manager);const who=get(rows,'account',p.assignee);if(!who.active||who.role==='Client'||!topics.includes(p.topic))fail('Choose an active staff member and service.');
   const old=all(rows,'leadroute').find(r=>r.topic===p.topic);if(old)old.assignee=who.id;else save('leadroute',{topic:p.topic,assignee:who.id});
   for(const lead of all(rows,'inquiry'))if(!lead.reviewed&&!lead.assignee&&lead.topic===p.topic)lead.assignee=who.id;
 }else if(cmd==='agreement'){
   must(manager);const job=get(rows,'job',p.job),tech=get(rows,'account',p.tech);if(tech.role!=='Technician'||!tech.active)fail('Choose an active technician.');
   if(get(rows,'site',job.site).deletedAt)fail('Property deleted.',409);
   const first=date(p.visit),bill=date(p.bill),renew=date(p.renew);if(first<today()||bill<today()||renew<first||renew<bill)fail('Check the agreement dates.');
   if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(p.start))fail('Choose a visit time.');
   save('agreement',{name:required(p.name,'plan name'),job:job.id,site:job.site,client:job.client,tech:tech.id,nextVisit:first,nextBill:bill,renew,visitAnchor:+first.slice(-2),billAnchor:+bill.slice(-2),amount:num(p.cents,1,100000000),billMonths:num(p.billMonths,1,12),visitMonths:num(p.visitMonths,1,12),start:p.start,duration:num(p.duration,15,720),active:true});
 }else if(cmd==='renew'||cmd==='end-agreement'){
   must(manager);const agreement=get(rows,'agreement',p.id);
   if(cmd==='renew'){if(get(rows,'site',agreement.site).deletedAt)fail('Property deleted.',409);const end=date(p.renew);if(end<=agreement.renew||end<today())fail('Choose a later renewal date.');agreement.renew=end;agreement.active=true;}
   else agreement.active=false;
 }else if(cmd==='route-apply'){
   must(manager);const result=plan(rows,p);
   const checksum=createHash('sha256').update(JSON.stringify(result)).digest('hex');
   if(p.checksum!==checksum)fail('Dispatch changed. Preview the routes again.',409);
   for(const stop of result.stops)execute(rows,a,'dispatch',stop);
 }else fail('Unknown field operation.');
 rows.push({id:receipt,kind:'fieldreceipt',created:new Date().toISOString()});return {ok:true};
}
function automate(rows,day=today()){
 const system={active:true,role:'Manager',name:'Fox agreements'};
 const horizon=new Date(day+'T12:00Z');horizon.setUTCDate(horizon.getUTCDate()+30);
 const until=horizon.toISOString().slice(0,10);
 for(const a of all(rows,'agreement').filter(a=>a.active)){
   while(a.nextVisit<=until&&a.nextVisit<=a.renew){
     const due=a.nextVisit;
     const job=execute(rows,system,'job',{site:a.site,title:a.name+' · seasonal tune-up',category:'Building maintenance',priority:'Routine',preferred:due});
     job.agreement=a.id;
     if(due>=day){try{execute(rows,system,'dispatch',{id:job.id,version:job.version,tech:a.tech,day:due,start:a.start,duration:a.duration});}catch(err){if(!err.status)throw err;job.history.push({by:system.name,at:new Date().toISOString(),text:'Dispatcher review required: '+err.message});}}
     a.nextVisit=nextMonth(due,a.visitMonths,a.visitAnchor);
   }
   while(a.nextBill<=day&&a.nextBill<=a.renew){
     const due=a.nextBill;execute(rows,system,'bill',{job:a.job,type:'Invoice',due,lines:[{description:a.name+' · '+due,qty:1,cents:a.amount}]});
     rows.at(-1).agreement=a.id;a.nextBill=nextMonth(due,a.billMonths,a.billAnchor);
   }
 }
}
module.exports={run,view,automate,plan,payment,nextMonth};
