'use strict';
const categories = ['Heating & air','Building maintenance','Plumbing','Electrical','Inspection'];
const statuses = ['Requested','Scheduled','On site','Waiting on parts','Complete','Cancelled'];
const priorities = ['Routine','Priority','Urgent'];
const roles = ['Client','Technician','Manager'];
function fail(message, status = 400) { throw Object.assign(new Error(message), { status }); }
function required(v, label, max = 180) {
  if (typeof v !== 'string' || !v.trim() || v.trim().length > max) fail('Enter a valid ' + label + '.');
  return v.trim();
}
function optional(v, label, max = 1500) { return v ? required(v,label,max) : ''; }
function choose(v, options, label) { if (!options.includes(v)) fail('Choose a valid ' + label + '.'); return v; }
function date(v) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || !Number.isFinite(Date.parse(v)) || new Date(v).toISOString().slice(0,10) !== v) fail('Enter a valid date.');
  return v;
}
function today() { return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()); }
function integer(v,min,max,label) { const n=Number(v); if (!Number.isSafeInteger(n)||n<min||n>max) fail('Check ' + label + '.'); return n; }
function get(rows, id, kind) { const r=rows.find(x=>x.id===id && x.kind===kind); if (!r) fail('Record unavailable.',404); return r; }
function staff(actor) { if (actor.role !== 'Manager') fail('Manager access required.',403); }
function current(r,p) { if (r.version!==p.version) fail('This record changed. Refresh and try again.',409); }
function add(rows,kind,data) {
  const r={id:crypto.randomUUID(),kind,version:1,created:new Date().toISOString(),...data};
  if(kind==='bill'&&r.type==='Invoice')r.termsEdition=require('../portal/public/invoice-terms').edition;
  rows.push(r);return r;
}
function summaryAccount(a) { return {id:a.id,kind:a.kind,name:a.name,email:a.email,role:a.role,active:a.active,needsActivation:!!a.needsActivation,verified:!!a.emailVerifiedAt,version:a.version}; }
function visible(rows,actor) {
  const all=actor.role==='Manager', tech=actor.role==='Technician';
  const jobs=rows.filter(r=>r.kind==='job'&&(all||(tech?r.tech===actor.id:r.client===actor.id)));
  const assignedSites=new Set(jobs.map(j=>j.site));
  const contacts=new Set(jobs.flatMap(j=>[j.client,j.tech]));
  const sites=rows.filter(r=>r.kind==='site'&&(all||r.client===actor.id||assignedSites.has(r.id)));
  const people=rows.filter(r=>r.kind==='account'&&(all||r.id===actor.id||contacts.has(r.id))).map(a=>
    all||a.id===actor.id ? summaryAccount(a) : {id:a.id,name:a.name,role:a.role});
  return {me:summaryAccount(actor),jobs,sites,people,
    ...(all?{inquiries:rows.filter(r=>r.kind==='inquiry').map(({contactSource,...inquiry})=>inquiry)}:{}),plans:rows.filter(r=>r.kind==='plan'&&(all||r.client===actor.id)),
    bills:rows.filter(r=>r.kind==='bill'&&(all||r.client===actor.id)), categories,statuses,priorities};
}
function entry(actor,text) { return {at:new Date().toISOString(),by:actor.name,text}; }
function newJob(rows,actor,p) {
  const site=get(rows,p.site,'site');
  if(site.deletedAt)fail('This property has been deleted.',409);
  if(actor.role!=='Manager' && !(actor.role==='Client' && site.client===actor.id&&!site.removedFromCustomer)) fail('Property unavailable.',403);
  return add(rows,'job',{number:1001+rows.filter(r=>r.kind==='job').length,site:site.id,client:site.client,title:required(p.title,'work order title'),
    category:choose(p.category,categories,'service'),priority:choose(p.priority,priorities,'priority'),details:optional(p.details,'description'),
    preferred:p.preferred?date(p.preferred):'',status:'Requested',tech:'',day:'',start:'',duration:60,history:[entry(actor,'Service requested.')]});
}
function minutes(time) { return Number(time.slice(0,2))*60+Number(time.slice(3)); }
function dispatch(rows,actor,p) {
  staff(actor); const j=get(rows,p.id,'job'); current(j,p);
  const tech=get(rows,p.tech,'account'); if (tech.role!=='Technician'||!tech.active) fail('Select an active technician.');
  const day=date(p.day), time=required(p.start,'start time'); if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) fail('Invalid start time.');
  const start=minutes(time), duration=integer(p.duration,15,720,'visit duration');
  if(start+duration>1440) fail('The appointment must finish on the same day.');
  if(rows.some(x=>x.kind==='job' && x.id!==j.id && x.tech===tech.id && x.day===day && !['Cancelled','Complete'].includes(x.status) && start<minutes(x.start)+x.duration && minutes(x.start)<start+duration))
    fail('This technician has another visit in that time window.',409);
  Object.assign(j,{eta:null,tech:tech.id,day,start:time,duration,status:'Scheduled',version:j.version+1});
  j.history.push(entry(actor,'Scheduled with '+tech.name+' on '+day+' at '+time+' CT.'));
}
function updateJob(rows,actor,p) {
  const j=get(rows,p.id,'job');
  if(actor.role!=='Manager' && !(actor.role==='Technician'&&j.tech===actor.id) && !(actor.role==='Client'&&j.client===actor.id)) fail('Work order unavailable.',403);
  current(j,p);
  const next=choose(p.status||j.status,statuses,'status');
  if(next!==j.status && actor.role==='Client' && !(next==='Cancelled'&&['Requested','Scheduled'].includes(j.status))) fail('Contact dispatch to change this status.',403);
  if(next!==j.status && actor.role==='Technician' && (!['On site','Waiting on parts','Complete'].includes(next)||['Complete','Cancelled'].includes(j.status))) fail('Contact dispatch to reopen or reschedule.',403);
  if(next==='Scheduled'&&!j.day) fail('Assign a visit time first.');
  const note=optional(p.note,'progress update');
  if(!note && next===j.status && !p.title) fail('Enter an update.');
  if(p.title){staff(actor);j.title=required(p.title,'title');j.priority=choose(p.priority,priorities,'priority');j.details=optional(p.details,'description');j.category=choose(p.category,categories,'service');}
  if(next==='Requested' && next!==j.status) Object.assign(j,{day:'',start:'',tech:''});
  if(next!==j.status)j.eta=null;
  j.status=next;j.version++;j.history.push(entry(actor,[next,note].filter(Boolean).join(' · ')));
}
function account(rows,p) {
  const a=p.id?get(rows,p.id,'account'):null; if(a)current(a,p);
  const email=required(p.email,'email').toLowerCase(); if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))fail('Enter a valid email address.');
  if(rows.some(x=>x.kind==='account'&&x.email===email&&x.id!==p.id)) fail('Email address already exists.',409);
  const role=a?a.role:choose(p.role,roles,'role'), name=required(p.name,'name');
  const active=p.active!==false;
  if(a&&a.role==='Manager'&&!active&&!rows.some(x=>x.kind==='account'&&x.id!==a.id&&x.role==='Manager'&&x.active))fail('Keep at least one active manager.');
  const values={email,role,name,active};
  if(p.passwordHash) values.passwordHash=p.passwordHash;
  if(!a&&!values.passwordHash)fail('A password is required.');
  if(a) { if(!active||p.passwordHash||a.email!==email){a.sessionVersion++;delete a.challenge;delete a.codeSends;delete a.emailVerifiedAt;} if(p.passwordHash)a.needsActivation=false;Object.assign(a,values);a.version++;return a; }
  return add(rows,'account',{...values,needsActivation:!!p.activateOnly,sessionVersion:1});
}
function siteRecord(rows,p) {
  const r=p.id?get(rows,p.id,'site'):null; if(r)current(r,p);
  if(r?.deletedAt)fail('This property has been deleted.',409);
  const client=get(rows,r?r.client:p.client,'account'); if(client.role!=='Client')fail('Select a client.');
  const values={client:client.id,name:required(p.name,'property name'),address:required(p.address,'service address'),equipment:optional(p.equipment,'equipment register',4000),contact:optional(p.contact,'site contact',200)};
  if('latitude' in p||'longitude' in p){
    if(p.latitude===''&&p.longitude==='')values.pin=null;
    else{const lat=Number(p.latitude),lon=Number(p.longitude);if(p.latitude===''||p.longitude===''||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)fail('Enter a valid latitude and longitude.');values.pin={lat,lon};}
  }
  if(r){Object.assign(r,values);r.version++;}else add(rows,'site',values);
}
function planRecord(rows,p) {
  const r=p.id?get(rows,p.id,'plan'):null; if(r)current(r,p);
  const site=get(rows,r?r.site:p.site,'site');
  if(site.deletedAt)fail('This property has been deleted.',409);
  const values={title:required(p.title,'maintenance task'),category:choose(p.category,categories,'service'),site:site.id,client:site.client,
    interval:integer(p.interval,1,730,'repeat interval'),due:date(p.due),active:p.active!==false,details:optional(p.details,'checklist')};
  if(r){Object.assign(r,values);r.version++;}else add(rows,'plan',values);
}
function generate(rows, day=today()) {
  for(const plan of rows.filter(r=>r.kind==='plan'&&r.active&&r.due<=day)) {
    const occurrence=plan.id+'/'+plan.due;
    if(!rows.some(r=>r.kind==='job'&&r.occurrence===occurrence)) {
      const j=newJob(rows,{name:'Maintenance schedule',role:'Manager'},{...plan,priority:'Routine',preferred:plan.due}); j.occurrence=occurrence;
    }
    const d=new Date(plan.due+'T12:00Z');
    do {d.setUTCDate(d.getUTCDate()+plan.interval);} while(d.toISOString().slice(0,10)<=day);
    plan.due=d.toISOString().slice(0,10);plan.version++;
  }
}
function billRecord(rows,p,priceLine) {
  const r=p.id?get(rows,p.id,'bill'):null; if(r)current(r,p);
  if(r&&(r.payments.length||r.decision))fail('This document is already approved, declined or has recorded payments.');
  const job=get(rows,r?r.job:p.job,'job'), type=r?r.type:choose(p.type,['Invoice','Estimate'],'document type');
  if(!Array.isArray(p.lines)||!p.lines.length||p.lines.length>100)fail('Add one to 100 line items.');
  const lines=p.lines.map(l=>priceLine?.(l)||({description:required(l.description,'line description'),qty:integer(l.qty,1,10000,'quantity'),cents:integer(l.cents,0,100000000,'unit price')}));
  const subtotal=lines.reduce((s,l)=>s+(l.amountCents??l.qty*l.cents),0),taxCents=integer(p.taxCents||0,0,100000000,'tax amount'),total=subtotal+taxCents;
  if(total<=0)fail('The total must be positive.');
  const link=optional(p.link,'payment link',1000);
  if(link){let url;try{url=new URL(link);}catch{fail('Enter a hosted payment URL.');}
    if(url.protocol!=='https:'||url.username||url.password||!['buy.stripe.com','invoice.stripe.com','square.link','squareup.com'].includes(url.hostname))fail('Use a Stripe or Square hosted payment link.');}
  const values={client:job.client,job:job.id,type,lines,subtotal,taxCents,total,due:date(p.due),link:type==='Invoice'?link:''};
  if(r){Object.assign(r,values);r.version++;return r;}return add(rows,'bill',{...values,number:1001+rows.filter(x=>x.kind==='bill').length,payments:[],decision:''});
}
function execute(rows, actor, cmd, p) {
  if(!actor?.active)fail('Sign in again.',401);
  if(cmd==='trip-eta'){
    const j=get(rows,p.id,'job');
    if(actor.role!=='Technician'||j.tech!==actor.id)fail('Only the assigned technician can share this ETA.',403);
    current(j,p);if(j.status!=='Scheduled')fail('Trip sharing requires a scheduled visit.');
    j.eta=p.stop?null:{minutes:integer(p.minutes,1,1440,'ETA'),at:new Date().toISOString()};return;
  }
  if(cmd==='job')return newJob(rows,actor,p);
  if(cmd==='dispatch')return dispatch(rows,actor,p);
  if(cmd==='progress')return updateJob(rows,actor,p);
  if(cmd==='decision'){
    const r=get(rows,p.id,'bill');if(actor.role!=='Client'||actor.id!==r.client)fail('Client approval required.',403);
    current(r,p); if(r.type!=='Estimate'||r.decision)fail('This estimate already has a decision.');
    r.decision=choose(p.decision,['Approved','Declined'],'decision');r.decidedAt=new Date().toISOString();r.version++;return;
  }
  staff(actor);
  if(cmd==='review-inquiry'){
    const inquiry=get(rows,p.id,'inquiry');current(inquiry,p);
    inquiry.reviewed=new Date().toISOString();inquiry.version++;return;
  }
  if(cmd==='account')return account(rows,p);
  if(cmd==='site')return siteRecord(rows,p);
  if(cmd==='plan')return planRecord(rows,p);
  if(cmd==='bill')return billRecord(rows,p);
  if(cmd==='generate')return generate(rows);
  if(cmd==='convert'){
    const estimate=get(rows,p.id,'bill');current(estimate,p);
    if(estimate.type!=='Estimate'||estimate.decision!=='Approved')fail('Approve the estimate before invoicing.');
    if(estimate.invoiceId)fail('This estimate already has an invoice.',409);
    const invoice=add(rows,'bill',{client:estimate.client,job:estimate.job,type:'Invoice',lines:structuredClone(estimate.lines),
      subtotal:estimate.subtotal,taxCents:estimate.taxCents,total:estimate.total,due:date(p.due),link:'',
      number:1001+rows.filter(r=>r.kind==='bill').length,payments:[],decision:'',estimateId:estimate.id});
    estimate.invoiceId=invoice.id;estimate.version++;return;
  }
  if(cmd==='payment'){
    const r=get(rows,p.id,'bill');current(r,p);if(r.type!=='Invoice')fail('Select an invoice.');
    const open=r.total-r.payments.reduce((s,x)=>s+x.cents,0);
    const cents=integer(p.cents,1,open,'payment amount'),reference=required(p.reference,'payment reference');
    r.payments.push({cents,reference,by:actor.name,at:new Date().toISOString()});r.version++;return;
  }
  fail('Unknown action.');
}
module.exports={billRecord,account,execute,visible,generate,required,fail,today,add};

