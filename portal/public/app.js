(function(){
'use strict';
const ownerEntry=new URLSearchParams(location.search).get('entry')==='owner';
const app=document.querySelector('#app'),modal=document.querySelector('#modal');
let data=null,page='Overview',day=centralDay(),search='',filter='',pending=false,challenge=null,jobLimit=40;
const money=c=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(c/100);
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const code=j=>'WO-'+j.number;
const person=id=>data.people.find(p=>p.id===id)?.name||'Unassigned';
const activeSites=()=>data.sites.filter(s=>!s.removedFromCustomer&&!s.deletedAt);
const site=id=>data.sites.find(s=>s.id===id)?.name||'Property';
const manager=()=>data.me.role==='Manager',client=()=>data.me.role==='Client';
const iconPaths={Overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z','Work orders':'M6 4h12v17H6z M9 4V2h6v2 M9 10h6 M9 14h6',Schedule:'M3 5h18v16H3z M7 3v4 M17 3v4 M3 10h18 M7 14h3',Properties:'M3 21h18 M5 21V8l9-4v17 M14 10h5v11 M8 10v2 M8 15v2',Maintenance:'M4 19l9-9 M14 4a5 5 0 0 0 6 6l-3-3 2-3a5 5 0 0 0-5 0z M3 20l2 1 2-2-2-2z',Billing:'M5 3h14v18l-3-2-4 2-4-2-3 2z M8 8h8 M8 12h5',People:'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M2 21v-2a7 7 0 0 1 14 0v2 M16 4a4 4 0 0 1 0 7 M18 14a6 6 0 0 1 4 6'};
const icon=k=>`<svg class="symbol" aria-hidden="true" viewBox="0 0 24 24"><path d="${iconPaths[k==='Customers'?'People':k]||iconPaths['Work orders']}"/></svg>`;
function centralDay(){return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
function shift(d,n){const t=new Date(d+'T12:00Z');t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10);}
function dateText(d,options={month:'short',day:'numeric'}){return d?new Date(d+'T12:00Z').toLocaleDateString('en-US',{...options,timeZone:'UTC'}):'Unscheduled';}
function timeText(s){if(!s)return '';const [h,m]=s.split(':').map(Number);return `${h%12||12}:${String(m).padStart(2,'0')} ${h<12?'AM':'PM'}`;}
function options(list,v){return list.map(x=>{const [id,name]=Array.isArray(x)?x:[x,x];return `<option value="${e(id)}" ${id===v?'selected':''}>${e(name)}</option>`;}).join('');}
const select=(label,name,list,v,required=true)=>`<label>${e(label)}<select name="${name}" ${required?'required':''}>${options(list,v)}</select></label>`;
const field=(label,name,value='',type='text',required=true,extra='')=>`<label>${e(label)}<input type="${type}" name="${name}" value="${e(value)}" ${required?'required':''} ${extra}></label>`;
const area=(label,name,v='')=>`<label>${e(label)}<textarea name="${name}" maxlength="4000">${e(v)}</textarea></label>`;
const button=(label,act,id='',cls='')=>`<button type="button" class="${cls}" data-act="${e(act)}" data-id="${e(id)}">${e(label)}</button>`;
const pill=s=>`<span class="pill ${['Requested','Waiting on parts','Overdue','Urgent','Due'].includes(s)?'warm':['Scheduled','On site'].includes(s)?'cool':['Complete','Paid','Approved'].includes(s)?'done':''}">${e(s)}</span>`;
const empty=msg=>`<p class="empty">${e(msg)}</p>`;
const brand=()=>`<div class="brand"><img src="/fox-mark.webp" alt=""><div><strong>FOX HEAT &amp; AIR</strong><small>${data?.me.role==='Client'||(!data&&!ownerEntry)?'Client portal':'Service operations'}</small></div></div>`;
const amountOpen=b=>b.total-b.payments.reduce((s,p)=>s+p.cents,0);
const billState=b=>b.type==='Estimate'?b.decision||'Awaiting approval':!amountOpen(b)?'Paid':b.due<centralDay()?'Overdue':b.payments.length?'Partially paid':'Due';
const docsLabel=b=>(b.type==='Invoice'?'INV-':'EST-')+b.number;
async function api(action,body){const res=await fetch('/api/fox/'+action,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:{'X-Fox-Portal':'service-desk','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
 let r;try{r=await res.json();}catch{throw Error('The service desk is unavailable. Check the backend connection.');}
 if(!res.ok){if(res.status===401&&!['login','activate','verify','resend'].includes(action)){data=null;modal.close();login();}throw Object.assign(Error(r.error?.message||r.error||'Request failed.'),{status:res.status});}return r;}
function toast(s){const t=document.querySelector('#toast');t.textContent=s;clearTimeout(t.timer);t.timer=setTimeout(()=>t.textContent='',3500);}
function accessScreen(contents){
 document.body.classList.toggle('client-standard',!ownerEntry);
 app.innerHTML=`<div class="login"><section class="loginbrand">${brand()}<div class="identity"><img class="herofox" src="/fox-mark.webp" alt=""><h1>${ownerEntry?'Service desk':'Client portal'}</h1><p>${ownerEntry?'Heating, air conditioning, and building maintenance.':'View your service visits, documents, and balance.'}</p></div></section><main id="content" class="loginform">${contents}</main></div>`;
}
function iphoneInstallHelp(){
 const installed=navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
 if(installed||!/iPhone|iPod/i.test(navigator.userAgent))return '';
 return '<details class="iphone-install"><summary>Add Fox Portal to Home Screen</summary><p>In Safari, tap Share (under More on some layouts), then Add to Home Screen. Turn on Open as Web App if shown, then tap Add.</p></details>';
}
function login(msg=''){challenge=null;accessScreen(`<form data-form="login"><h2>${ownerEntry?'Owner / manager login':'Welcome back'}</h2><p>${ownerEntry?'Sign in to see Fox work orders and the dispatch board.':'Sign in to your Fox service workspace.'}</p>${field('Email address','email','','email',true,'autocomplete="username"')}${field('Password','password','','password',true,'autocomplete="current-password"')}<p class="error" role="alert">${e(msg)}</p><button class="primary" type="submit">Sign in</button>${button(ownerEntry?'Activate owner account':'Activate client account','activation','','subtle')}</form>${iphoneInstallHelp()}`);}
function activateForm(){challenge=null;accessScreen(`<form data-form="activate"><h2>${ownerEntry?'Activate owner account':'Activate your account'}</h2><p>Enter the email assigned to your Fox account to receive a verification code.</p>${field('Assigned email','email','','email',true,'autocomplete="email"')}<p class="error" role="alert"></p><button class="primary">Send verification code</button>${button('Back to sign in','signin','','subtle')}</form>`);}
function verifyForm(reply){challenge=reply;accessScreen(`<form data-form="verify"><h2>Check your email</h2><p>Enter the six-digit code for <strong>${e(reply.email)}</strong>. Use the most recent message.</p>${field('Verification code','code','','text',true,'inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6"')}${reply.activate?field('Choose a password','newPassword','','password',true,'minlength="12" maxlength="128" autocomplete="new-password"'):''}<p class="error" role="alert"></p><button class="primary" type="submit">Verify and sign in</button>${button('Send another code','resend','','subtle')}${button('Back to sign in','signin','','subtle')}</form>`);}
const panel=(title,body,link='',dest='')=>`<section class="panel"><div class="panelhead"><h2>${e(title)}</h2>${link?button(link,'page',dest,'subtle'):''}</div>${body}</section>`;
function record(act,id,title,sub,status,ic){return `<button type="button" class="record" data-act="${act}" data-id="${e(id)}"><span class="tile">${icon(ic)}</span><span class="rtext"><strong>${e(title)}</strong><small>${e(sub)}</small></span>${status?pill(status):''}</button>`;}
function jobRow(j,visit=false){return record('job-detail',j.id,(visit?timeText(j.start)+' · ':'')+j.title,`${code(j)} · ${site(j.site)}${visit?' · '+person(j.tech):''}`,j.status,'Work orders');}
const billRow=b=>record('bill-detail',b.id,docsLabel(b)+' · '+money(b.total),`${person(b.client)} · Due ${dateText(b.due)}`,billState(b),'Billing');
function header(title,sub,cta=''){return `<header class="head"><div><h1>${e(title)}</h1>${sub?`<p>${e(sub)}</p>`:''}</div>${cta}</header>`;}
function overview(){
 const now=centralDay(),open=data.jobs.filter(j=>!['Complete','Cancelled'].includes(j.status)),scheduled=data.jobs.filter(j=>j.day===now&&j.status!=='Cancelled').sort((a,b)=>a.start.localeCompare(b.start));
 const outstanding=data.bills.filter(b=>b.type==='Invoice').reduce((s,b)=>s+amountOpen(b),0);
 const metrics=[['Open work orders',open.length,'Work orders'],["Today's visits",scheduled.length,'Schedule'],...(data.me.role==='Technician'?[['Assigned properties',data.sites.length,'Properties']]:[['Maintenance plans',data.plans.filter(x=>x.active).length,'Maintenance'],['Invoice balance',money(outstanding),'Billing']])];
 if(client()){
   const upcoming=data.jobs.filter(j=>j.day>=now&&!['Requested','Complete','Cancelled'].includes(j.status)).sort((a,b)=>a.day.localeCompare(b.day)||a.start.localeCompare(b.start))[0];
   const invoices=data.bills.filter(b=>b.type==='Invoice'&&amountOpen(b)>0).sort((a,b)=>a.due.localeCompare(b.due));
   return header('Service overview',data.me.name,button('Request service','new-job','','primary'))+
     '<div class="client-summary"><section><span class="fs-label">Account balance</span><strong>'+money(outstanding)+'</strong>'+
     (invoices.length?(invoices.length===1?FoxDocuments.link('invoice',invoices[0].id,'View invoice') :button('View invoices','page','Billing','subtle')):'<small>No open invoice balance</small>')+'</section><section><span class="fs-label">Next visit</span><strong>'+e(upcoming?dateText(upcoming.day):'Unscheduled')+'</strong>'+
     (upcoming?button(timeText(upcoming.start)+' CT · View visit','job-detail',upcoming.id,'subtle'):button('View schedule','page','Schedule','subtle'))+'</section></div>'+
     '<div class="cols">'+panel('Work orders',open.slice().reverse().slice(0,5).map(j=>jobRow(j)).join('')||empty('No open work orders.'),'All orders','Work orders')+panel('Documents','<div class="client-doc-links">'+button('Invoices & estimates','page','Billing')+'<a href="/field-desk.html#Quotes">Service quotes ↗</a><a href="/field-desk.html#Agreements">Maintenance agreements ↗</a></div>')+'</div>';
 }
 const recent=[...open].sort((a,b)=>data.priorities.indexOf(b.priority)-data.priorities.indexOf(a.priority)||b.number-a.number);
 return header(manager()?'Dispatch overview':client()?'Service overview':'My field work',dateText(now,{weekday:'long',month:'long',day:'numeric',year:'numeric'}),data.me.role!=='Technician'?button(client()?'Request service':'New work order','new-job','','primary'):'')+
 `<div class="metricgrid">${metrics.map(([name,count,dest])=>`<button class="metric" data-act="page" data-id="${dest}"><strong>${e(count)}</strong><span>${e(name)}</span></button>`).join('')}</div><div class="cols">${panel('Work queue',recent.slice(0,6).map(j=>jobRow(j)).join('')||empty('No open work orders.'),'All orders','Work orders')}${panel("Today’s schedule",scheduled.slice(0,6).map(j=>jobRow(j,true)).join('')||empty('No visits scheduled today.'),'Calendar','Schedule')}</div>`;
}
function jobs(){return header('Work orders','',data.me.role!=='Technician'?button(client()?'Request service':'New work order','new-job','','primary'):'')+`<div class="panel"><div class="filters"><input id="jobsearch" type="search" aria-label="Search work orders" placeholder="Search work orders or properties" value="${e(search)}"><select id="jobfilter" aria-label="Filter by status">${options(['All statuses',...data.statuses],filter||'All statuses')}</select></div><div id="joblist">${jobList()}</div></div>`;}
function jobList(){const matches=[...data.jobs].reverse().filter(j=>(!filter||j.status===filter)&&[j.title,code(j),site(j.site),j.category,j.priority].join(' ').toLowerCase().includes(search.toLowerCase()));return (matches.slice(0,jobLimit).map(j=>jobRow(j)).join('')||empty('No matching work orders.'))+(matches.length>jobLimit?button('Show more orders','more-jobs'):'');}
function schedule(){const mon=shift(day,-((new Date(day+'T12:00Z').getUTCDay()+6)%7)),visits=data.jobs.filter(j=>j.day===day&&j.status!=='Cancelled').sort((a,b)=>a.start.localeCompare(b.start));return header('Schedule','Visit times are in Central Time.','<div class="actions">'+(manager()?button('Google Calendar','google-calendar'):'')+(data.me.role!=='Technician'?button('Request service','new-job','','primary'):'')+'</div>')+`<div class="panel"><div class="datebar">${button('Previous week','week','-7')}${button('Today','today')}${button('Next week','week','7')}<label>Go to date<input type="date" id="pickday" value="${day}"></label></div><div class="week">${Array.from({length:7},(_,i)=>{const d=shift(mon,i);return `<button class="${d===day?'active':''}" data-act="day" data-id="${d}"><small>${dateText(d,{weekday:'short'})}</small><strong>${Number(d.slice(-2))}</strong></button>`;}).join('')}</div></div>`+panel(dateText(day,{weekday:'long',month:'long',day:'numeric'}),visits.map(j=>jobRow(j,true)).join('')||empty('No visits scheduled for this day.'));}
function customers(){
 const clients=data.people.filter(p=>p.role==='Client').sort((a,b)=>a.name.localeCompare(b.name));
 const counts=new Map();
 for(const s of activeSites())counts.set(s.client,(counts.get(s.client)||0)+1);
 return header('Customers','','<div class="actions">'+button('Hourly rates','hourly-tiers')+button('Add customer','new-customer','','primary')+'</div>')+
 '<div class="panel"><label>Search customers<input type="search" data-filter-list="customer-directory" placeholder="Name or email"></label><div id="customer-directory">'+clients.map(p=>{
   const n=counts.get(p.id)||0;
   return record('customer-detail',p.id,p.name,p.email+' · '+n+(n===1?' property':' properties'),p.active?'Active':'Disabled','People');
 }).join('')+(clients.length?'':empty('No customers yet.'))+'</div></div>';
}
function removedProperties(){
 if(!manager())return '';
 const sites=data.sites.filter(s=>s.removedFromCustomer&&!s.deletedAt);
 return sites.length?'<details class="panel"><summary>Removed from customers ('+sites.length+')</summary>'+sites.map(s=>record('site-detail',s.id,s.name,s.address+' · '+person(s.client),'Removed','Properties')).join('')+'</details>':'';
}
function collection(){if(page==='Customers')return customers();if(page==='Properties')return header(page,'',manager()?button('Add property','site-form','','primary'):'')+`<div class="panegrid">${activeSites().map(s=>`<button class="card" data-act="site-detail" data-id="${e(s.id)}">${icon('Properties')}<h3>${e(s.name)}</h3><p>${e(s.address)}</p><div class="meta">${e(person(s.client))}${manager()?'<br>'+e(data.people.find(c=>c.id===s.client)?.email||''):''}</div></button>`).join('')||empty('No properties yet. A manager can add a property for a client.')}</div>`+removedProperties();
 if(page==='Maintenance')return header(page,'Preventive work by property and next due date.',manager()?button('New plan','plan-form','','primary'):'')+panel('Maintenance plans',[...data.plans].sort((a,b)=>a.due.localeCompare(b.due)).map(p=>record('plan-detail',p.id,p.title,`${site(p.site)} · Every ${p.interval} days · Due ${dateText(p.due)}`,p.active?'Active':'Paused','Maintenance')).join('')||empty('No maintenance plans yet.'))+(manager()?button('Generate due work orders','generate'):'');
 if(page==='Billing')return header('Billing','Estimates, invoices, and payment history.',manager()?button('New document','bill-form','','primary'):button('My statement','statement',data.me.id))+panel('Billing documents',[...data.bills].reverse().map(billRow).join('')||empty('No billing documents yet.'));
 return header('People','Client, technician, and manager access.','<div class="actions">'+button('Assign client email','assign-client','','primary')+button('Add person','account-form')+'</div>')+panel('Directory',data.people.map(p=>record('account-form',p.id,p.name,p.email+' · '+p.role,p.active?(p.role==='Client'?(p.verified?'Email verified':'Awaiting verification'):'Active'):'Disabled','People')).join(''));}
function agingBucket(due,asOf){
 const days=(Date.parse(asOf)-Date.parse(due))/86400000;
 return days<=0?'Current':days<=30?'1–30 days':days<=60?'31–60 days':days<=90?'61–90 days':'91+ days';
}
function reports(){
 const today=centralDay(),start=shift(today,-29),invoices=data.bills.filter(b=>b.type==='Invoice'),open=invoices.filter(b=>amountOpen(b)>0);
 const payments=invoices.flatMap(b=>b.payments.map(p=>({...p,bill:b}))).filter(p=>{
   const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(p.at));return day>=start&&day<=today;
 }).sort((a,b)=>b.at.localeCompare(a.at));
 const aging=['Current','1–30 days','31–60 days','61–90 days','91+ days'].map(label=>{
   const group=open.filter(b=>agingBucket(b.due,today)===label);
   return record('aging-detail',label,label,money(group.reduce((n,b)=>n+amountOpen(b),0)),group.length+' invoices','Billing');
 }).join('');
 const clients=data.people.filter(p=>p.role==='Client').map(p=>{
   const bills=open.filter(b=>b.client===p.id),balance=bills.reduce((n,b)=>n+amountOpen(b),0);
   const jobs=data.jobs.filter(j=>j.client===p.id&&!['Complete','Cancelled'].includes(j.status)).length;
   return {p,balance,jobs};
 }).sort((a,b)=>b.balance-a.balance||a.p.name.localeCompare(b.p.name));
 return header('Business reports','Receivables, payment history, and client statements.')+
 '<div class="cols"><div>'+panel('Accounts receivable aging',aging)+
 panel('Collections · last 30 days','<h3>'+money(payments.reduce((n,p)=>n+p.cents,0))+'</h3>'+ (payments.map(p=>record('bill-detail',p.bill.id,money(p.cents)+' · '+person(p.bill.client),docsLabel(p.bill)+' · '+p.reference,'','Billing')).join('')||empty('No recorded payments in this period.')))+'</div><div>'+
 panel('Client portfolio',clients.map(({p,balance,jobs})=>record('statement',p.id,p.name,jobs+' open work orders',money(balance),'People')).join('')||empty('No clients have been added.'))+'</div></div>';
}
function statement(id){
 if(!manager()&&!(client()&&id===data.me.id))return;
 const bills=data.bills.filter(b=>b.client===id&&b.type==='Invoice').sort((a,b)=>a.due.localeCompare(b.due));
 const sites=data.sites.filter(s=>s.client===id);
 const rows=bills.map(b=>'<tr><td>'+e(docsLabel(b))+'</td><td>'+e(dateText(b.due))+'</td><td>'+money(b.total)+'</td><td>'+money(amountOpen(b))+'</td></tr>').join('');
 dialog('Account statement', '<p class="facts">'+e(person(id))+'<br>As of '+e(centralDay())+'</p><h3>Balance '+money(bills.reduce((n,b)=>n+amountOpen(b),0))+'</h3><table class="billtable"><thead><tr><th>Invoice</th><th>Due</th><th>Total</th><th>Balance</th></tr></thead><tbody>'+rows+'</tbody></table><h3>Service properties</h3>'+sites.map(s=>'<p>'+e(s.name)+' · '+e(s.address)+'</p>').join('')+'<div class="actions">'+FoxDocuments.link('statement',id,'Print, download or email statement')+'</div>');
}

function managerDesk(){
 const now=centralDay(),end=shift(now,6);
 const open=data.jobs.filter(j=>!['Complete','Cancelled'].includes(j.status));
 const invoices=data.bills.filter(b=>b.type==='Invoice'&&amountOpen(b)>0);
 const duePlans=data.plans.filter(p=>p.active&&p.due<=end).sort((a,b)=>a.due.localeCompare(b.due));
 const section=(name,rows,blank)=>panel(name+' ('+rows.length+')',rows.join('')||empty(blank));
 const visits=data.jobs.filter(j=>j.status!=='Cancelled'&&j.day>=now&&j.day<=end);
 const team=data.people.filter(p=>p.role==='Technician'&&p.active).map(p=>{
   const assigned=visits.filter(j=>j.tech===p.id);
   return record('tech-week',p.id,p.name,assigned.length+' visits · '+(assigned.reduce((n,j)=>n+j.duration,0)/60).toFixed(1)+' booked hours','','Schedule');
 });
 const shortcuts=[['Google Calendar','google-calendar'],['New work order','new-job'],['Assign client email','assign-client'],['Add technician or manager','account-form'],['Add property','site-form'],['Create maintenance plan','plan-form'],['New estimate or invoice','bill-form']];
 return header('Manager desk','Dispatch, crew workload, and billing follow-up.')+
 panel('Quick actions','<div class="actions">'+shortcuts.map(([label,act])=>button(label,act)).join('')+'</div>')+
 '<div class="cols"><div>'+
 section('Website inquiries',(data.inquiries||[]).filter(r=>!r.reviewed).reverse().map(r=>record('inquiry',r.id,r.name+' · '+r.topic,r.reference+' · '+r.replyEmail,'New','People')),'No new website inquiries.')+
 section('Reviewed inquiries',(data.inquiries||[]).filter(r=>r.reviewed).reverse().map(r=>record('inquiry',r.id,r.name+' · '+r.topic,r.reference,'Reviewed','People')),'No reviewed website inquiries.')+
 section('Needs dispatch',open.filter(j=>!j.tech||!j.day).map(j=>jobRow(j)),'Every open order has a scheduled technician.')+
 section('Urgent work',open.filter(j=>j.priority==='Urgent').map(j=>jobRow(j)),'No urgent open orders.')+
 section('Waiting on parts',open.filter(j=>j.status==='Waiting on parts').map(j=>jobRow(j)),'No orders waiting on parts.')+
 section('Crew · next 7 days',team,'No active technicians.')+'</div><div>'+
 section('Overdue invoices',invoices.filter(b=>b.due<now).sort((a,b)=>a.due.localeCompare(b.due)).map(b=>record('bill-detail',b.id,docsLabel(b)+' · '+money(amountOpen(b))+' remaining',person(b.client)+' · Due '+dateText(b.due),'Overdue','Billing')),'No overdue balances.')+
 section('Estimates awaiting approval',data.bills.filter(b=>b.type==='Estimate'&&!b.decision).map(billRow),'No estimates awaiting a decision.')+
 section('Maintenance due through '+dateText(end),duePlans.map(p=>record('plan-detail',p.id,p.title,site(p.site)+' · Due '+dateText(p.due),p.due<now?'Overdue':'Due','Maintenance')),'No maintenance due in this period.')+
 section('Clients awaiting verification',data.people.filter(p=>p.role==='Client'&&p.active&&!p.verified).map(p=>record('account-form',p.id,p.name,p.email,'Pending','People')),'All active client emails are verified.')+'</div></div>';
}

let crewFilter='',priorityFilter='';
function dispatchBoard(){
 const active=data.jobs.filter(j=>!['Complete','Cancelled'].includes(j.status));
 const filtered=active.filter(j=>(!crewFilter||j.tech===crewFilter)&&(!priorityFilter||j.priority===priorityFilter));
 const crew=data.people.filter(p=>p.active&&p.role==='Technician');
 const lane=(title,items)=>panel(title+' ('+items.length+')',items.map(j=>'<div>'+jobRow(j)+button(j.day?'Reschedule':'Assign visit','dispatch',j.id,'subtle')+'</div>').join('')||empty('No matching orders.'));
 return header('Dispatch board','Filter active work and assign visits.',button('New work order','new-job','','primary'))+
 '<section class="panel"><div class="two"><label>Technician<select id="crew-filter">'+options([['','All technicians'],...crew.map(p=>[p.id,p.name])],crewFilter)+'</select></label><label>Priority<select id="priority-filter">'+options([['','All priorities'],...data.priorities],priorityFilter)+'</select></label></div></section><div class="panegrid">'+
 lane('Awaiting dispatch',filtered.filter(j=>!j.tech||!j.day))+
 lane('Scheduled',filtered.filter(j=>j.tech&&j.day&&j.status==='Scheduled').sort((a,b)=>(a.day+a.start).localeCompare(b.day+b.start)))+
 lane('In progress',filtered.filter(j=>j.tech&&j.day&&j.status!=='Scheduled'))+'</div>'+
 panel('Crew workload · next 7 days',crew.map(p=>{const jobs=active.filter(j=>j.tech===p.id&&j.day>=centralDay()&&j.day<=shift(centralDay(),6));return record('tech-week',p.id,p.name,jobs.length+' visits · '+(jobs.reduce((sum,j)=>sum+j.duration,0)/60).toFixed(1)+' booked hours','','Schedule');}).join('')||empty('No active technicians.'));
}
document.addEventListener('change',event=>{
 if(event.target.id==='crew-filter'||event.target.id==='priority-filter'){
   if(event.target.id==='crew-filter')crewFilter=event.target.value;else priorityFilter=event.target.value;
   render();
 }
});

function loadFieldAlerts(){
 const box=document.getElementById('field-alerts');
 if(!box)return;
 api('field',{operation:'alerts'}).then(({low,renewal})=>{
   if(!box.isConnected)return;
   if(low)box.insertAdjacentHTML('beforeend','<a href="/field-desk.html#Inventory">'+Number(low)+' low-stock locations</a> ');
   if(renewal)box.insertAdjacentHTML('beforeend','<a href="/field-desk.html#Agreements">'+Number(renewal)+' agreement renewals due</a>');
 }).catch(()=>{});
}
function render(){if(!data)return login();document.body.classList.toggle('client-standard',client());const nav=['Overview',...(manager()?['Customers']:[]),'Work orders','Schedule','Properties',...(data.me.role==='Technician'?[]:['Maintenance','Billing']),...(manager()?['Manager desk','Dispatch board','Business reports','People']:[])];if(!nav.includes(page))page='Overview';
 app.innerHTML=`<div class="shell"><aside class="rail">${brand()}<nav class="nav" aria-label="Workspace">${nav.map(n=>`<button class="${n===page?'active':''}" ${n===page?'aria-current="page"':''} data-act="page" data-id="${n}">${icon(n)}${e(n)}</button>`).join('')}</nav><button class="user" data-act="profile" aria-label="Account settings"><span class="avatar">${e(data.me.name[0])}</span><span class="uname">${e(data.me.name)}<small>${e(data.me.role)}</small></span></button></aside><main id="content" class="main"><div class="bar"><span>Fox Heat &amp; Air / ${e(page)}</span><a href="/field-desk.html">Field operations ↗</a>${button('Refresh','refresh','','subtle')}</div>${manager()&&['Manager desk','Overview'].includes(page)?'<div class="actions" id="field-alerts" aria-live="polite"></div>':''}${page==='Dispatch board'?dispatchBoard():page==='Business reports'?reports():page==='Manager desk'?managerDesk():page==='Overview'?overview():page==='Work orders'?jobs():page==='Schedule'?schedule():collection()}</main></div>`;loadFieldAlerts();}
function dialog(title,body){modal.innerHTML=`<div class="dialogbody"><div class="printtitle">Fox Heat &amp; Air</div>${button('Close','close','','close')}<h2>${e(title)}</h2>${body}<p id="dialogerror" class="error" role="alert"></p></div>`;if(!modal.open)modal.showModal();modal.scrollTop=0;}
function form(action,r,contents,label='Save changes'){return `<form data-form="${action}" data-id="${e(r?.id)}" data-version="${e(r?.version)}">${contents}<p class="error" role="alert"></p><div class="actions"><button class="primary" type="submit">${e(label)}</button></div></form>`;}
const rowsOptions=rows=>rows.map(r=>[r.id,r.name]);
function newJob(intent=''){if(!activeSites().length)return dialog('Request service',`<p>Add a service property before requesting work.</p>${manager()?button('Add property','site-form'):''}`);
 dialog('Request service',form('job',null,select('Property','site',rowsOptions(activeSites()))+field('Work order title','title',({heating:'Heating service',cooling:'Cooling service',maintenance:'Building maintenance',plumbing:'Plumbing service',electrical:'Electrical service',inspection:'Equipment inspection','duct-cleaning':'Duct cleaning and air quality'})[intent]||'')+`<div class="two">${select('Service','category',data.categories,({maintenance:'Building maintenance',plumbing:'Plumbing',electrical:'Electrical',inspection:'Inspection'})[intent]||'Heating & air')}${select('Priority','priority',data.priorities)}</div>`+field('Preferred visit date','preferred','','date',false)+area('Problem or scope of work','details'),'Submit request'));}
let trip=null;
function haltTrip(){if(trip){navigator.geolocation.clearWatch(trip.watch);clearTimeout(trip.timer);trip=null;}}
function tripText(j){
 if(!j.eta||j.status!=='Scheduled')return 'No current trip estimate.';
 const last=new Date(j.eta.at),stamp=last.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
 if(Date.now()-last.getTime()>180000)return 'Update paused · Last signal '+stamp;
 const arrival=new Date(last.getTime()+j.eta.minutes*60000);
 return 'Approximate arrival '+arrival.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})+' · Updated '+stamp;
}
function showTrip(j){const box=document.querySelector('[data-trip-order]');if(box?.dataset.tripOrder===j.id)box.textContent=tripText(j);}
function shareTrip(j){
 const s=data.sites.find(s=>s.id===j.site);
 if(!s?.pin)return toast('Ask dispatch to set the property latitude and longitude first.');
 if(!navigator.geolocation)return toast('Location is unavailable on this device.');
 if(trip)return toast('Stop your current trip before starting another.');
 const session={id:j.id,last:0,watch:0,busy:false};trip=session;
 session.watch=navigator.geolocation.watchPosition(async pos=>{
   if(trip!==session||session.busy||Date.now()-session.last<20000||pos.coords.accuracy>300)return;
   session.busy=true;session.last=Date.now();
   const rad=x=>x*Math.PI/180,lat=pos.coords.latitude,lon=pos.coords.longitude;
   const h=Math.sin(rad(s.pin.lat-lat)/2)**2+Math.cos(rad(lat))*Math.cos(rad(s.pin.lat))*Math.sin(rad(s.pin.lon-lon)/2)**2;
   const miles=7918*Math.asin(Math.sqrt(Math.min(1,h)));
   const minutes=Math.min(1440,Math.max(1,Math.ceil(miles*1.3/30*60)));
   try{const fresh=await api('command',{action:'trip-eta',data:{id:j.id,version:j.version,minutes}});if(trip===session){data=fresh;showTrip(data.jobs.find(x=>x.id===j.id));}}
   catch(err){haltTrip();toast(err.message);}finally{session.busy=false;}
 },err=>{haltTrip();toast(err.message||'Location access ended.');},{enableHighAccuracy:true,maximumAge:15000,timeout:30000});
 session.timer=setTimeout(()=>{haltTrip();toast('Trip sharing ended after two hours.');},7200000);
 jobDetail(j);
}
setInterval(async()=>{const box=document.querySelector('[data-trip-order]');if(!box||!modal.open||document.hidden||!data)return;
 try{const fresh=await api('workspace');const j=fresh.jobs.find(x=>x.id===box.dataset.tripOrder);if(j)showTrip(j);}catch{}},30000);
window.addEventListener('pagehide',haltTrip);

function jobDetail(j){dialog(code(j)+' · '+j.title,`<div>${pill(j.status)} ${pill(j.priority)}</div><p class="facts">${e(site(j.site))} · ${e(j.category)}<br>${e(data.sites.find(s=>s.id===j.site)?.address)}<br>Preferred date: ${e(j.preferred||'No preference')}<br>Visit: ${e(j.day?dateText(j.day)+' · '+timeText(j.start)+' CT · '+j.duration+' min':'Awaiting dispatch')}<br>Technician: ${e(person(j.tech))}</p><p class="pre">${e(j.details)}</p><p data-trip-order="${e(j.id)}">${e(tripText(j))}</p>${data.me.role==='Technician'&&j.tech===data.me.id&&j.status==='Scheduled'?button(trip?.id===j.id?'Stop sharing ETA':'Share trip ETA',trip?.id===j.id?'trip-stop':'trip-start',j.id):''}<div class="actions">${manager()?button('Schedule visit','dispatch',j.id)+button('Edit order','edit-job',j.id):''}${button('Service photos & videos','service-media',j.id)}${FoxDocuments.link('closeout',j.id,'Customer closeout')}${FoxDocuments.link('work-order',j.id)}${button('Post update','progress',j.id,'primary')}${manager()?button('Create billing document','bill-job',j.id):''}</div><h3>Progress history</h3><div class="log">${[...j.history].reverse().map(h=>`<div><strong>${e(h.text)}</strong><div class="meta">${e(h.by)} · ${e(new Date(h.at).toLocaleString())}</div></div>`).join('')}</div>`);}
function jobForm(action,j){if(action==='dispatch'){const techs=data.people.filter(p=>p.role==='Technician'&&p.active);if(!techs.length)return dialog('Schedule visit',`<p>Add an active technician first.</p>${button('Add person','account-form')}`);
 return dialog('Schedule visit',form('dispatch',j,select('Technician','tech',rowsOptions(techs),j.tech)+field('Visit date','day',j.day||j.preferred||centralDay(),'date')+`<div class="two">${field('Start time (CT)','start',j.start||'08:00','time')}${field('Duration (minutes)','duration',j.duration,'number',true,'min="15" max="720"')}</div>`,'Confirm visit'));}
 if(action==='edit-job')return dialog('Edit work order',form('progress',j,field('Title','title',j.title)+select('Category','category',data.categories,j.category)+select('Priority','priority',data.priorities,j.priority)+area('Description','details',j.details)));
 const choices=manager()?data.statuses:client()?[j.status,...(['Requested','Scheduled'].includes(j.status)?['Cancelled']:[])]:[j.status,...(['Complete','Cancelled'].includes(j.status)?[]:['On site','Waiting on parts','Complete'])];
 dialog('Post progress update',form('progress',j,select('Status','status',[...new Set(choices)],j.status)+area('Update visible to the client','note'),'Post update'));}
function customerPicker(initial=''){
 const clients=data.people.filter(p=>p.role==='Client'&&p.active);
 return '<label>Customer email<input required type="email" maxlength="180" name="email" list="property-emails" autocomplete="off" value="'+e(initial)+'"></label>'+
   '<datalist id="property-emails">'+clients.map(c=>'<option value="'+e(c.email)+'">'+e(c.name)+'</option>').join('')+'</datalist>'+
   '<p class="meta" data-email-match aria-live="polite"></p><div data-new-client hidden><label><input type="checkbox" name="createClient"> Create a client for this email</label>'+
   field('Customer name / company','customerName','','text',false,'maxlength="180"')+'</div>';
}
function matchCustomer(f){
 const email=f.elements.email.value.trim().toLowerCase();
 const person=data.people.find(p=>p.email.toLowerCase()===email);
 const fresh=f.querySelector('[data-new-client]'),status=f.querySelector('[data-email-match]');
 fresh.hidden=!email||!!person;
 if(fresh.hidden){f.elements.createClient.checked=false;f.elements.customerName.value='';}
 f.elements.customerName.required=!fresh.hidden&&f.elements.createClient.checked;
 status.textContent=!email?'Type or select a customer’s email.':person?(person.role==='Client'&&person.active?'Client: '+person.name:'This email belongs to a staff or disabled account.'):'New client. They can activate their portal with an emailed code.';
}
function propertyForm(s,customerEmail=''){
 const details=field('Property name','name',s?.name)+field('Service address','address',s?.address)+field('Destination latitude (optional)','latitude',s?.pin?.lat??s?.pin?.latitude??'','number',false,'step="any" min="-90" max="90"')+field('Destination longitude (optional)','longitude',s?.pin?.lon??s?.pin?.longitude??'','number',false,'step="any" min="-180" max="180"')+field('Site contact / phone','contact',s?.contact,'text',false)+area('Equipment register · unit, model, serial, location','equipment',s?.equipment);
 if(s)return dialog('Edit property',form('site',s,'<p>'+e(person(s.client))+'</p>'+details));
 dialog('Add property',form('property-email',null,customerPicker(customerEmail)+details+'<input type="hidden" name="mode" value="new">','Save changes'));
 matchCustomer(modal.querySelector('form'));
}
function linkProperty(s){
 const current=data.people.find(p=>p.id===s.client);
 dialog('Link customer email',form('property-email',s,'<p><strong>'+e(s.name)+'</strong><br>'+e(s.address)+'<br>Currently linked to '+e(current?.email||person(s.client))+'.</p>'+
   customerPicker()+select('Assignment','mode',[['register','Link address to this customer'],['correct','Correct the existing customer assignment']])+
   '<p class="meta" data-link-help>For another customer at this address, Fox creates a separate property record with its own work and billing history.</p>'+
   '<label data-correction hidden><input type="checkbox" name="confirmCorrection"> Move this property, including its saved contact and equipment notes, to the selected customer and remove the previous customer’s access.</label>','Link property'));
 matchCustomer(modal.querySelector('form'));
}
async function savePropertyEmail(f,p){
 const email=p.email.trim().toLowerCase(),match=data.people.find(c=>c.email.toLowerCase()===email);
 const payload={...p,email,createClient:f.elements.createClient.checked,expectedClient:match?.id||'',confirmCorrection:f.elements.confirmCorrection?.checked===true};
 if(p.id)payload.source=p.id;
 const signature=JSON.stringify(payload);
 if(f.dataset.signature!==signature){f.dataset.signature=signature;f.dataset.request=crypto.randomUUID();}
 const saved=await api('field',{operation:'link-property-email',data:{...payload,requestId:f.dataset.request}});
 data=await api('workspace');page='Properties';modal.close();render();
 const site=data.sites.find(x=>x.id===saved.siteId);if(site&&p.mode!=='new')propertyDetail(site);
 toast('Property linked to '+email);
}
function propertyDetail(s){const jobs=data.jobs.filter(j=>j.site===s.id);dialog(s.name,`<p class="facts">${e(s.address)}<br>${e(s.contact)}</p><h3>Equipment register</h3><p class="pre">${e(s.equipment||'No equipment recorded.')}</p>${manager()?'<h3>Customer portal access</h3><p>'+e(person(s.client))+' · '+e(data.people.find(c=>c.id===s.client)?.email||'')+'</p><div class="actions">'+button('Link customer email','site-link',s.id)+button('Edit property','site-form',s.id)+button('Delete property','delete-property-form',s.id,'danger-outline')+'</div>':''}<h3>Work history</h3>${jobs.map(j=>jobRow(j)).join('')||empty('No service history.')}`);}
const deletePhrase='I WANT TO DELETE THIS PROPERTY';
function confirmDeletion(s){
 if(!manager()||!s||s.deletedAt)return;
 dialog('Delete property','<p><strong>'+e(s.name)+'</strong><br>'+e(s.address)+'<br>'+e(person(s.client))+'</p>'+
 '<p>Deleting removes this property from dispatch and future assignments. Completed service and billing records keep their historical address. This action cannot be undone.</p>'+
 '<p id="delete-phrase">Type <strong>I WANT TO DELETE THIS PROPERTY</strong> to confirm.</p>'+
 '<form data-form="delete-property" data-id="'+e(s.id)+'" data-version="'+e(s.version)+'"><label>Deletion confirmation<input name="confirmation" aria-describedby="delete-phrase" required autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false"></label>'+
 '<p class="error" role="alert"></p><div class="actions">'+button('Cancel','site-detail',s.id)+'<button class="danger-button" type="submit" disabled>Permanently delete property</button></div></form>');
 modal.querySelector('[name=confirmation]').focus();
}
async function deleteSite(f,p){
 if(p.confirmation!==deletePhrase)throw Error('Type the exact deletion phrase.');
 const site=data.sites.find(s=>s.id===p.id);
 const payload={site:p.id,version:p.version,confirmation:p.confirmation};
 await api('field',{operation:'delete-property',data:{...payload,requestId:requestKey(f,payload)}});
 data=await api('workspace');modal.close();render();
 if(page==='Customers'&&site)customerDetail(data.people.find(c=>c.id===site.client));
 toast('Property deleted');
}
function planForm(p){if(!activeSites().length)return dialog('New maintenance plan',`<p>Add a property first.</p>${button('Add property','site-form')}`);dialog(p?'Edit maintenance plan':'New maintenance plan',form('plan',p,(p?`<p>${e(site(p.site))}</p>`:select('Property','site',rowsOptions(activeSites())))+field('Task name','title',p?.title)+select('Service category','category',data.categories,p?.category||'Building maintenance')+`<div class="two">${field('Next due date','due',p?.due||centralDay(),'date')}${field('Repeat every (days)','interval',p?.interval||90,'number',true,'min="1" max="730"')}</div>`+area('Maintenance checklist','details',p?.details)+select('Plan status','active',[['true','Active'],['false','Paused']],String(p?.active??true))));}
function propertySelection(customer){
 const key=s=>JSON.stringify([s.name.trim().toLowerCase(),s.address.trim().toLowerCase()]);
 const owned=new Set(activeSites().filter(s=>s.client===customer?.id).map(key)),unique=new Map();
 for(const s of data.sites){if(s.deletedAt)continue;const k=key(s);if(!owned.has(k)&&!unique.has(k))unique.set(k,s);}
 const choices=[...unique.values()].sort((a,b)=>a.name.localeCompare(b.name)||a.address.localeCompare(b.address));
 return '<fieldset class="property-picker"><legend>Properties</legend>'+
 (choices.length?'<label>Find an existing property<input type="search" data-filter-list="property-choices" placeholder="Property name or address"></label><div id="property-choices">'+choices.map(s=>'<label class="property-choice"><input type="checkbox" name="sourceProperty" data-version="'+e(s.version)+'" value="'+e(s.id)+'"><span><strong>'+e(s.name)+'</strong><small>'+e(s.address)+'</small></span></label>').join('')+'</div><p class="meta">Select any addresses this customer uses. Other customers’ work and billing history stays private.</p>':'<p class="meta">All available addresses are already linked, or you can enter a new address below.</p>')+
 '<div data-property-rows></div>'+button('Add another address','property-row')+'</fieldset>';
}
function newAddressRow(){
 return '<div class="new-address">'+field('Property name','newSiteName','','text',true,'maxlength="180"')+field('Service address','newSiteAddress','','text',true,'maxlength="180"')+button('Remove address','remove-address')+'</div>';
}
function customerForm(){
 dialog('Add customer',form('customer-create',null,field('Full name / company','name')+field('Customer email','email','','email')+
 field('Initial password (optional)','password','','password',false,'minlength="12" maxlength="128" autocomplete="new-password"')+
 '<p class="meta">Leave the password blank for first-time email activation.</p>'+propertySelection(null),'Save customer'));
}
function customerDetail(p){
 if(!p||!manager())return;
 dialog(p.name,'<p>'+e(p.email)+'</p>'+button('Customer billing rate','customer-rate',p.id)+linkedProperties(p)+button('Edit customer account','account-form',p.id));
}
function manageProperties(p){
 if(!p?.active||p.role!=='Client'||!manager())return;
 dialog('Add properties',form('customer-sites',p,'<p>'+e(p.name)+' · '+e(p.email)+'</p>'+propertySelection(p),'Save properties'));
}
function editCustomerProperties(p){
 const sites=activeSites().filter(s=>s.client===p.id);
 const rows=sites.map(s=>'<div class="new-address" data-edit-site="'+e(s.id)+'" data-version="'+e(s.version)+'"><label class="property-choice"><input type="checkbox" name="editSite"><span>Select '+e(s.name)+'</span></label>'+field('Property name','editName',s.name,'text',false,'maxlength="180"')+field('Service address','editAddress',s.address,'text',false,'maxlength="180"')+'</div>').join('');
 dialog('Edit or remove properties','<p>'+e(p.name)+' · '+e(p.email)+'</p><form data-form="edit-customer-sites" data-id="'+e(p.id)+'"><label class="property-choice"><input type="checkbox" name="allSites"> Select all properties</label>'+rows+'<p class="error" role="alert"></p><div class="actions"><button type="submit" value="edit" class="primary">Save selected edits</button><button type="submit" value="remove">Remove selected properties</button></div></form>');
}
async function updateCustomerSites(f,change){
 const p=data.people.find(c=>c.id===f.dataset.id);
 const properties=[...f.querySelectorAll('[data-edit-site]')].filter(row=>row.querySelector('[name=editSite]').checked).map(row=>{
   return {source:row.dataset.editSite,version:Number(row.dataset.version),...(change==='edit'?{name:row.querySelector('[name=editName]').value,address:row.querySelector('[name=editAddress]').value}:{})};
 });
 if(!properties.length)throw Error('Choose at least one property.');
 if(change==='remove'&&!window.confirm('Remove '+properties.length+' selected '+(properties.length===1?'property':'properties')+' from '+p.name+'? Past records, existing bookings, and maintenance agreements are retained.'))return;
 const signature=JSON.stringify([change,properties]);
 if(f.dataset.signature!==signature){f.dataset.signature=signature;f.dataset.request=crypto.randomUUID();}
 await api('field',{operation:'customer-properties',data:{client:p.id,email:p.email,properties,change,requestId:f.dataset.request}});
 data=await api('workspace');page='Customers';render();customerDetail(data.people.find(c=>c.id===p.id));
 toast(change==='remove'?'Properties removed':'Property changes saved');
}
async function saveCustomerProperties(f,fields){
 const create=f.dataset.form==='customer-create';
 const properties=[...f.querySelectorAll('[name=sourceProperty]:checked')].map(input=>{
   return {source:input.value,version:Number(input.dataset.version)};
 });
 for(const row of f.querySelectorAll('.new-address'))properties.push({name:row.querySelector('[name=newSiteName]').value,address:row.querySelector('[name=newSiteAddress]').value});
 let customerId=f.dataset.id;
 if(create&&!properties.length){
   data=await api('command',{action:'account',data:{name:fields.name,email:fields.email,password:fields.password,role:'Client'}});
   customerId=data.people.find(p=>p.email===fields.email.trim().toLowerCase()).id;
 }else{
   if(!properties.length)throw Error('Select an existing property or add an address.');
   const customer=data.people.find(c=>c.id===customerId);
   const body=create?{customerName:fields.name,email:fields.email,password:fields.password,properties}:{client:customerId,email:customer.email,properties};
   if(!f.dataset.request)f.dataset.request=crypto.randomUUID();
   const result=await api('field',{operation:'customer-properties',data:{...body,requestId:f.dataset.request}});
   customerId=result.clientId;data=await api('workspace');
 }
 page='Customers';render();customerDetail(data.people.find(p=>p.id===customerId));
 toast(create?'Customer saved':'Properties saved');
}
function linkedProperties(p){
 if(p?.role!=='Client')return '';
 const sites=activeSites().filter(s=>s.client===p.id);
 return '<h3>Linked properties</h3>'+sites.map(s=>record('site-detail',s.id,s.name,s.address,'','Properties')).join('')+
   (sites.length?'':'<p>No properties linked yet.</p>')+'<div class="actions">'+(p.active?button('Add properties','customer-property',p.id,'primary'):'')+(sites.length?button('Edit or remove properties','edit-customer-sites',p.id):'')+'</div>';
}
function accountForm(p,assign=false){dialog(p?'Edit person':assign?'Assign client email':'Add person',form('account',p,field('Full name / company','name',p?.name)+field('Email','email',p?.email,'email')+(p?`<p>${e(p.role)}</p>`:select('Access role','role',assign?['Client']:['Client','Technician','Manager']))+field(p?'Set new password (optional)':'Initial password','password','','password',false,'minlength="12" maxlength="128" autocomplete="new-password"')+(!p?'<p class="meta">For a client, leave the password empty so they can choose one after email verification. Staff require an initial password.</p>':'')+select('Account status','active',[['true','Active'],['false','Disabled']],String(p?.active??true)))+linkedProperties(p));}
const tierNames=['Tier 1 · Standard','Tier 2 · Preferred','Tier 3 · Lowest'];
const pricing=(action,p={})=>api('field',{operation:'customer-pricing',data:{action,...p}});
const dollarInput=(label,name,value,required=true)=>field(label,name,value==null?'':(value/100).toFixed(2),'number',required,'min=".01" max="1000000" step=".01"');
async function hourlyTiers(){
 const state=await pricing('view');
 dialog('Hourly rates',form('set-tiers',null,'<p>Set the hourly labor rate for each tier. New customers start on Tier 1.</p>'+
 tierNames.map((name,i)=>dollarInput(name+' ($/hour)','tier'+i,state.rates[i])).join('')+'<input type="hidden" name="revision" value="'+state.settingsVersion+'">','Save hourly rates'));
}
async function customerRate(id){
 const customer=data.people.find(p=>p.id===id),state=await pricing('view',{client:id});
 dialog('Customer billing rate',form('assign-rate',customer,'<p>'+e(customer.name)+' · Current rate: <strong>'+e(state.rate==null?'Not set':money(state.rate)+'/hour')+'</strong></p>'+
 select('Hourly rate tier','tier',tierNames.map((n,i)=>[String(i+1),n+' · '+(state.rates[i]==null?'Not set':money(state.rates[i])+'/hr')]),String(state.tier))+
 dollarInput('Custom hourly rate (optional)','override',state.override,false)+'<p class="meta">Leave the custom rate blank to follow the selected tier. Changes apply to new labor lines.</p><input type="hidden" name="revision" value="'+state.profileVersion+'">','Save customer rate'));
}
function requestKey(f,payload){
 const sig=JSON.stringify(payload);
 if(f.dataset.signature!==sig){f.dataset.signature=sig;f.dataset.request=crypto.randomUUID();}
 return f.dataset.request;
}
function laborLine(l,index=-1,clientId=''){
 return '<div class="line" data-hourly data-original="'+index+'" data-client="'+e(clientId)+'">'+
 '<label>Labor description<input name="description" value="Service labor" readonly></label>'+
 field('Labor hours','qty',l.qty,'number',true,'min=".01" max="10000" step=".01"')+
 field('Hourly rate ($)','dollars',(l.cents/100).toFixed(2),'number',true,'readonly step=".01"')+button('×','remove-line')+'</div>';
}
async function addLabor(f){
 const old=data.bills.find(b=>b.id===f.dataset.id);
 const job=data.jobs.find(j=>j.id===(old?.job||f.elements.job?.value));
 if(!job)throw Error('Select a work order.');
 const state=await pricing('view',{client:job.client});
 if(state.rate==null)throw Error('Set hourly rates under Customers → Hourly rates, or set a custom rate on this customer.');
 const rows=f.querySelector('#lines'),first=rows.firstElementChild;
 if(rows.children.length===1&&first.querySelector('[name=description]').value===''&&Number(first.querySelector('[name=dollars]').value)===0)first.remove();
 rows.insertAdjacentHTML('beforeend',laborLine({qty:1,cents:state.rate},-1,job.client));
 rows.lastElementChild.querySelector('[name=qty]').focus();
}
async function savePricing(f,p){
 const tierForm=f.dataset.form==='set-tiers',client=f.dataset.id;
 const payload=tierForm?{version:Number(p.revision),rates:[0,1,2].map(i=>Math.round(Number(p['tier'+i])*100))}:
 {version:Number(p.revision),client,tier:Number(p.tier),override:p.override===''?null:Math.round(Number(p.override)*100)};
 await pricing(tierForm?'set-tiers':'assign',{...payload,requestId:requestKey(f,payload)});
 if(tierForm)modal.close();else customerDetail(data.people.find(c=>c.id===client));
 toast(tierForm?'Hourly rates saved':'Customer billing rate saved');
}
async function saveLaborBill(f,p){
 const old=data.bills.find(b=>b.id===f.dataset.id);
 const bill={job:old?.job||p.job,type:old?.type||p.type,due:p.due,link:p.link,taxCents:Math.round(Number(p.tax)*100),
   lines:[...f.querySelectorAll('#lines .line')].map(row=>{
     const get=k=>row.querySelector('[name='+k+']').value;
     return {description:get('description'),qty:Number(get('qty')),cents:Math.round(Number(get('dollars'))*100),
       ...(row.hasAttribute('data-hourly')?{hourly:true,index:Number(row.dataset.original),client:row.dataset.client}:{})};
   })};
 if(old)Object.assign(bill,{id:old.id,version:Number(f.dataset.version)});
 const result=await pricing('bill',{bill,requestId:requestKey(f,bill)});
 data=await api('workspace');render();billDetail(data.bills.find(b=>b.id===result.documentId));toast('Document saved');
}
function line(l={description:'',qty:1,cents:0}){return `<div class="line">${field('Description','description',l.description)}${field('Qty','qty',l.qty,'number',true,'min="1" max="10000"')}${field('Unit $','dollars',(l.cents/100).toFixed(2),'number',true,'min="0" step=".01"')}${button('×','remove-line')}</div>`;}
function billForm(b,jobId){if(!data.jobs.length)return dialog('New billing document',`<p>Create a work order first.</p>${button('New work order','new-job')}`);
 dialog(b?'Edit '+b.type.toLowerCase():'New billing document',form('bill',b,(b?`<p>${e(docsLabel(b))}</p>`:select('Work order','job',data.jobs.map(j=>[j.id,code(j)+' · '+j.title]),jobId)+select('Document','type',['Invoice','Estimate']))+field('Due / valid through','due',b?.due||shift(centralDay(),30),'date')+`<div id="lines">${(b?.lines||[undefined]).map((l,i)=>l?.labor?laborLine(l,i,b.client):line(l)).join('')}</div>`+button('Add hourly labor','add-labor')+button('Add line item','add-line')+field('Tax amount ($)','tax',(b?.taxCents||0)/100,'number',true,'min="0" step=".01"')+field('Stripe or Square payment link (invoice only)','link',b?.link,'url',false),'Save document'));}
function billDetail(b){const license=FoxInvoiceTerms.licenseLabel(b);const job=data.jobs.find(j=>j.id===b.job);dialog(docsLabel(b),`${pill(billState(b))}${license?'<p class="meta">'+e(license)+'</p>':''}<p class="facts">${e(person(b.client))}<br>${e(job?.title)} · ${e(site(job?.site))}<br>${e(data.sites.find(s=>s.id===job?.site)?.address)}<br>Due ${e(dateText(b.due,{month:'long',day:'numeric',year:'numeric'}))}</p><table class="billtable"><thead><tr><th>Item</th><th>Qty</th><th>Unit</th><th>Amount</th></tr></thead><tbody>${b.lines.map(l=>`<tr><td>${e(l.description)}</td><td>${l.qty}</td><td>${money(l.cents)}</td><td>${money(l.amountCents??l.qty*l.cents)}</td></tr>`).join('')}</tbody></table><p class="facts">Subtotal ${money(b.subtotal)}<br>Tax ${money(b.taxCents)}<br><strong>Total ${money(b.total)}</strong>${b.type==='Invoice'?`<br>Balance ${money(amountOpen(b))}`:''}</p>${b.payments.map(p=>`<p>${e(p.reference)} · ${money(p.cents)} · ${e(new Date(p.at).toLocaleDateString())}</p>`).join('')}<div class="actions">${FoxDocuments.link(b.type==='Invoice'?'invoice':'estimate',b.id,'View / print '+b.type.toLowerCase())}${manager()&&b.type==='Estimate'&&b.decision==='Approved'&&!b.invoiceId?button('Convert to invoice','convert',b.id,'primary'):''}${b.invoiceId?button('View invoice','bill-detail',b.invoiceId):''}${b.estimateId?button('View estimate','bill-detail',b.estimateId):''}${manager()&&!b.decision&&!b.payments.length?button('Edit','bill-form',b.id):''}${manager()&&b.type==='Invoice'&&amountOpen(b)>0?button('Record payment','payment',b.id):''}${client()&&b.type==='Estimate'&&!b.decision?button('Approve estimate','approve',b.id,'primary')+button('Decline estimate','decline',b.id):''}${b.link&&amountOpen(b)>0?`<a class="button primary" href="${e(b.link)}" target="_blank" rel="noopener noreferrer">Pay invoice</a>`:''}</div>${FoxInvoiceTerms.html(b)}`);}
async function calendarDialog(){
 const state=await api('calendar/status');
 const title=state.connected?'Fox Dispatch is connected':'Connect Fox Dispatch';
 const info=state.connected?'Scheduled visits sync to the owner’s Google Calendar. Edit appointments in Fox.':'Connect the owner’s Google account to create a Fox Dispatch calendar for scheduled visits.';
 let controls='';
 if(state.canManage && state.configured){
   controls=button(state.connected?'Reconnect Google account':'Connect Google Calendar','calendar-connect','','primary');
   if(state.connected)controls+=button('Sync now','calendar-sync')+button('Disconnect','calendar-disconnect');
 }
 const note=!state.configured?'Google setup is pending in Vercel.':!state.canManage?'The designated calendar owner manages this connection.':'';
 dialog('Google Calendar','<h3>'+title+'</h3><p>'+info+'</p><p>'+e(note)+'</p>'+
   (state.last_sync?'<p>Last checked '+e(new Date(state.last_sync).toLocaleString())+'</p>':'')+
   (state.issue?'<p role="status">'+e(state.issue)+'</p>':'')+'<div class="actions">'+controls+'</div>');
}
async function submitCommand(action,p){
 const list=({job:'jobs',bill:'bills',convert:'bills',plan:'plans'})[action];
 const before=list?new Set(data[list].map(r=>r.id)):null;
 data=await api('command',{action,data:p});modal.close();render();toast('Saved');
 if(!list)return;
 // Identify an unambiguous matching saved record, even when another dispatcher creates one concurrently.
 const candidates=data[list].filter(r=>p.id&&action!=='convert'?r.id===p.id:!before.has(r.id)&&
   (action==='convert'?r.estimateId===p.id:action==='bill'?r.job===p.job&&r.type===p.type:r.site===p.site&&r.title===p.title));
 if(candidates.length!==1)return;
 const r=candidates[0],kind=list==='jobs'?'work-order':list==='plans'?'plan':r.type==='Invoice'?'invoice':'estimate';
 const toastBox=document.querySelector('#toast');toastBox.insertAdjacentHTML('beforeend',' · '+FoxDocuments.link(kind,r.id,'Open document'));
 clearTimeout(toastBox.timer);toastBox.timer=setTimeout(()=>toastBox.textContent='',12000);
}
async function act(a,id,el){const j=data?.jobs.find(x=>x.id===id),b=data?.bills.find(x=>x.id===id),s=data?.sites.find(x=>x.id===id),p=data?.plans.find(x=>x.id===id);
 switch(a){
 case 'page':page=id;search='';filter='';if(id==='Schedule')day=centralDay();modal.close();render();return;
 case 'refresh':data=await api('workspace');render();toast('Up to date');return;
 case 'google-calendar':return calendarDialog();
 case 'calendar-connect':{const link=await api('calendar/start',{});location.assign(link.url);return;}
 case 'calendar-sync':await api('calendar/sync',{});return calendarDialog();
 case 'calendar-disconnect':return dialog('Disconnect Google Calendar?','<p>Existing events stay in Google Calendar. Future schedule changes will stop syncing.</p>'+button('Disconnect calendar','calendar-confirm')+button('Keep connected','google-calendar'));
 case 'calendar-confirm':await api('calendar/disconnect',{});return calendarDialog();
 case 'activation':return activateForm();
 case 'signin':return login();
 case 'resend':return verifyForm(await api('resend',{challenge:challenge.challenge}));
 case 'assign-client':case 'new-customer':return customerForm();
 case 'hourly-tiers':return hourlyTiers();case 'customer-rate':return customerRate(id);case 'add-labor':return addLabor(el.form);
 case 'delete-property-form':return confirmDeletion(s);
 case 'edit-customer-sites':return editCustomerProperties(data.people.find(c=>c.id===id));
 case 'customer-detail':return customerDetail(data.people.find(c=>c.id===id));
 case 'property-row':{const list=el.form.querySelector('[data-property-rows]');list.insertAdjacentHTML('beforeend',newAddressRow());list.lastElementChild.querySelector('input').focus();return;}
 case 'remove-address':el.closest('.new-address').remove();return;
 case 'more-jobs':jobLimit+=40;document.querySelector('#joblist').innerHTML=jobList();return;
 case 'close':modal.close();return;
 case 'today':day=centralDay();render();return;
 case 'week':day=shift(day,Number(id));render();return;
 case 'day':day=id;render();return;
 case 'statement':return statement(id);
 case 'aging-detail':if(manager())return dialog(id+' · Receivables',data.bills.filter(b=>b.type==='Invoice'&&amountOpen(b)>0&&agingBucket(b.due,centralDay())===id).map(b=>record('bill-detail',b.id,docsLabel(b)+' · '+money(amountOpen(b)),person(b.client)+' · Due '+dateText(b.due),'','Billing')).join('')||empty('No outstanding invoices in this group.'));return;
 case 'tech-week':{
   if(!manager())return;
   const start=centralDay(),end=shift(start,6);
   const visits=data.jobs.filter(j=>j.tech===id&&j.day>=start&&j.day<=end&&j.status!=='Cancelled').sort((a,b)=>(a.day+a.start).localeCompare(b.day+b.start));
   return dialog(person(id)+' · Next 7 days',visits.map(j=>record('job-detail',j.id,dateText(j.day)+' · '+timeText(j.start),j.title+' · '+site(j.site),j.status,'Schedule')).join('')||empty('No scheduled visits.'));
 }
 case 'profile':dialog('Account',`<p>${e(data.me.name)} · ${e(data.me.email)}</p>`+form('password',null,field('Current password','oldPassword','','password')+field('New password','password','','password',true,'minlength="12" maxlength="128"'),'Change password')+iphoneInstallHelp()+button('Sign out','logout'));return;
 case 'trip-start':return dialog('Share trip ETA?', '<p>Your iPhone estimates travel time to this property while this page is open. The client and dispatch see the estimated arrival. Only the estimate leaves your device. It uses distance and an assumed travel speed.</p>'+button('Start sharing ETA','trip-confirm',id,'primary'));
 case 'trip-confirm':return shareTrip(j);
 case 'trip-stop':haltTrip();data=await api('command',{action:'trip-eta',data:{id,version:j.version,stop:true}});return jobDetail(data.jobs.find(x=>x.id===id));
 case 'logout':haltTrip();await api('logout',{});modal.close();data=null;page='Overview';login();return;
 case 'inquiry':{
   const r=data.inquiries.find(item=>item.id===id);if(!r)return;
   return dialog(r.topic+' · '+r.reference,`<p><strong>${e(r.name)}</strong><br><a href="mailto:${e(encodeURIComponent(r.replyEmail).replace("%40","@"))}">${e(r.replyEmail)}</a>${r.phone?'<br>'+e(r.phone):''}</p><p class="facts">${e(r.message).replace(/\n/g,'<br>')}</p>${r.reviewed?'Reviewed':button('Mark reviewed','review-inquiry',id)}`);
 }
 case 'review-inquiry':return submitCommand('review-inquiry',{id,version:data.inquiries.find(r=>r.id===id).version});
 case 'service-media':dialog(code(j)+' · Service media','<p>'+e(site(j.site))+' · '+e(j.title)+'</p><div id="work-media-panel"></div>');FoxMedia.mount(modal.querySelector('#work-media-panel'),j.id,manager()||data.me.role==='Technician'&&j.tech===data.me.id);return;
 case 'new-job':return newJob();case 'job-detail':return jobDetail(j);case 'dispatch':case 'progress':case 'edit-job':return jobForm(a,j);
 case 'site-link':return linkProperty(s);case 'customer-property':return manageProperties(data.people.find(c=>c.id===id));case 'site-form':return propertyForm(s);case 'site-detail':return propertyDetail(s);
 case 'plan-form':return planForm(p);
 case 'plan-detail':return dialog(p.title,`<p class="facts">${e(site(p.site))}<br>Every ${p.interval} days · Next due ${e(p.due)}</p><p class="pre">${e(p.details)}</p>${FoxDocuments.link('plan',p.id)}${manager()?button('Edit plan','plan-form',id):''}`);
 case 'generate':return submitCommand('generate',{});
 case 'account-form':return accountForm(data.people.find(x=>x.id===id));
 case 'bill-form':return billForm(b);case 'bill-job':return billForm(null,id);case 'bill-detail':return billDetail(b);
 case 'add-line':document.querySelector('#lines').insertAdjacentHTML('beforeend',line());return;
 case 'remove-line':if(document.querySelectorAll('.line').length>1)el.closest('.line').remove();return;
 case 'approve':case 'decline':return dialog(a==='approve'?'Approve this estimate?':'Decline this estimate?',form('decision',b,`<p>${e(docsLabel(b))} · ${money(b.total)}</p><input type="hidden" name="decision" value="${a==='approve'?'Approved':'Declined'}">`,'Confirm decision'));
 case 'convert':return dialog('Invoice approved estimate',form('convert',b,`<p>${e(docsLabel(b))} · ${money(b.total)}</p>`+field('Invoice due date','due',shift(centralDay(),30),'date'),'Create invoice'));
 case 'payment':return dialog('Record payment',form('payment',b,field('Amount received ($)','amount',(amountOpen(b)/100).toFixed(2),'number',true,`step=".01" min=".01" max="${amountOpen(b)/100}"`)+field('Receipt / check reference','reference'),'Record payment'));
 case 'print':window.print();return;
 }}
document.addEventListener('click',async ev=>{const el=ev.target.closest('[data-act]');if(!el||pending)return;pending=true;try{await act(el.dataset.act,el.dataset.id,el);}catch(err){const box=modal.open?modal.querySelector('#dialogerror'):null;if(box)box.textContent=err.message;else toast(err.message);}finally{pending=false;}});
document.addEventListener('submit',async ev=>{const f=ev.target;if(!f.dataset.form)return;ev.preventDefault();if(pending)return;pending=true;const submit=f.querySelector('[type=submit]');if(submit)submit.disabled=true;
 const fd=new FormData(f),p=Object.fromEntries(fd);if(f.dataset.id){p.id=f.dataset.id;p.version=Number(f.dataset.version);}if('active'in p)p.active=p.active==='true';const action=f.dataset.form;
 try{if(action==='delete-property'){await deleteSite(f,p);return;}if(['set-tiers','assign-rate'].includes(action)){await savePricing(f,p);return;}if(action==='bill'&&f.querySelector('[data-hourly]')){await saveLaborBill(f,p);return;}if(action==='edit-customer-sites'){await updateCustomerSites(f,ev.submitter?.value==='remove'?'remove':'edit');return;}if(['customer-sites','customer-create'].includes(action)){await saveCustomerProperties(f,p);return;}if(action==='property-email'){await savePropertyEmail(f,p);return;}if(['login','activate','verify'].includes(action)){if(action==='verify')p.challenge=challenge.challenge;const reply=await api(action,p);if(reply.verificationRequired)verifyForm(reply);else{challenge=null;data=reply;openWorkspace();}}else{
 if(action==='bill'){p.lines=fd.getAll('description').map((description,i)=>({description,qty:Number(fd.getAll('qty')[i]),cents:Math.round(Number(fd.getAll('dollars')[i])*100)}));p.taxCents=Math.round(Number(p.tax)*100);}
 if(action==='payment')p.cents=Math.round(Number(p.amount)*100);await submitCommand(action,p);}
 }catch(err){const box=f.querySelector('.error');if(box)box.textContent=err.message;if(err.status===409){data=await api('workspace');render();}}
 finally{pending=false;if(submit)submit.disabled=action==='delete-property'&&f.elements.confirmation.value!==deletePhrase;}});
for(const event of ['copy','cut','paste','drop','dragstart','beforeinput']){
 document.addEventListener(event,ev=>{
   if(!ev.target.matches?.('form[data-form="delete-property"] [name=confirmation]'))return;
   if(event!=='beforeinput'||/paste|drop|yank|replacement/i.test(ev.inputType||''))ev.preventDefault();
 });
}
document.addEventListener('input',ev=>{
 if(ev.target.name==='confirmation'&&ev.target.form?.dataset.form==='delete-property'){
   ev.target.form.querySelector('[type=submit]').disabled=ev.target.value!==deletePhrase;
 }
 const editRow=ev.target.closest('[data-edit-site]');
 if(editRow&&['editName','editAddress'].includes(ev.target.name))editRow.querySelector('[name=editSite]').checked=true;
 if(ev.target.name==='allSites')for(const box of ev.target.form.querySelectorAll('[name=editSite]'))box.checked=ev.target.checked;
 const listId=ev.target.dataset.filterList;
 if(listId){
   const query=ev.target.value.trim().toLowerCase();
   const list=document.getElementById(listId);
   for(const row of list.children)row.hidden=!row.textContent.toLowerCase().includes(query);
 }
 const form=ev.target.closest('form[data-form="property-email"]');
 if(form&&['email','createClient'].includes(ev.target.name))matchCustomer(form);
 if(form&&ev.target.name==='mode'){
   const correction=ev.target.value==='correct',check=form.elements.confirmCorrection;
   check.closest('label').hidden=!correction;check.checked=false;check.required=correction;
   form.querySelector('[data-link-help]').textContent=correction?'Use this to fix an incorrect assignment on a property with no service history.':'For another customer at this address, Fox creates a separate property record with its own work and billing history.';
 }
 if(ev.target.id==='jobsearch'){search=ev.target.value;jobLimit=40;document.querySelector('#joblist').innerHTML=jobList();}});
document.addEventListener('change',ev=>{if(ev.target.id==='jobfilter'){filter=ev.target.value==='All statuses'?'':ev.target.value;document.querySelector('#joblist').innerHTML=jobList();}if(ev.target.id==='pickday'&&ev.target.value){day=ev.target.value;render();}});
function openWorkspace(){if(ownerEntry&&manager())page='Work orders';
 const documentRef=FoxDocuments.parse(location.hash);
 if(documentRef){location.replace(FoxDocuments.view(documentRef.kind,documentRef.id));return;}
 const params=new URLSearchParams(location.search);
 if(params.get('view')==='customers'&&manager())page='Customers';
 if(params.get('field')==='1'){const sign=/^#sign\/[a-z0-9_-]{1,120}$/i.test(location.hash)?location.hash:'';location.replace('/field-desk.html'+sign);return;}
 if(params.has('calendar')&&manager()){page='Schedule';render();calendarDialog().catch(err=>toast(err.message));return;}
 if(params.has('bill')){const bill=data.bills.find(b=>b.id===params.get('bill'));render();if(bill)billDetail(bill);else toast('Document unavailable.');return;}
 if(params.has('workOrder')){const job=data.jobs.find(j=>j.id===params.get('workOrder'));render();if(job)jobDetail(job);else toast('Work order unavailable.');return;}
 render();const intent=new URLSearchParams(location.search).get('service');if(['heating','cooling','maintenance','plumbing','electrical','inspection','duct-cleaning'].includes(intent)){history.replaceState(null,'',location.pathname);newJob(intent);}}
window.addEventListener('hashchange',()=>{if(data&&FoxDocuments.parse(location.hash))openWorkspace();});
api('workspace').then(d=>{data=d;openWorkspace();}).catch(err=>login(err.status===401?'':err.message));
})();
