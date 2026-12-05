'use strict';
const root=document.querySelector('#view'),tabs=document.querySelector('#tabs'),statusBox=document.querySelector('#status');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=c=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(c/100);
const fmt=d=>String(d||'').slice(0,10);
let data,section=['Inventory','Agreements','Quotes','Routes','Leads'].includes(location.hash.slice(1))?location.hash.slice(1):'Equipment',busy=false,preview=null,tracks=null,strokes=[],attempt=null;
const manager=()=>data.me.role==='Manager',staff=()=>data.me.role!=='Client';
const sel=(label,key,items,blank=false)=>'<label>'+esc(label)+'<select name="'+key+'" '+(blank?'':'required')+'><option value="">Select…</option>'+items.map(([id,name])=>'<option value="'+esc(id)+'">'+esc(name)+'</option>').join('')+'</select></label>';
const inp=(label,key,type='text',extra='required')=>'<label>'+esc(label)+'<input name="'+key+'" type="'+type+'" '+extra+'></label>';
const form=(name,act,fields,submit='Save')=>'<details><summary>'+esc(name)+'</summary><form data-action="'+act+'">'+fields+'<button type="submit">'+esc(submit)+'</button></form></details>';
const act=(label,action,id='')=>'<button type="button" data-click="'+action+'" data-id="'+esc(id)+'">'+esc(label)+'</button>';
const card=(title,body)=>'<article><strong>'+esc(title)+'</strong>'+body+'</article>';
const items=(rows,fn,empty)=>rows.length?rows.map(fn).join(''):'<p>'+esc(empty)+'</p>';
const person=id=>data.people.find(p=>p.id===id)?.name||'Dispatch queue';
const site=id=>data.sites.find(s=>s.id===id)?.name||'Property';
const siteList=()=>data.sites.filter(s=>!s.removedFromCustomer).map(s=>[s.id,s.name+' · '+s.address]);
const jobList=()=>data.jobs.map(j=>[j.id,'WO-'+j.number+' · '+j.title]);
const techs=()=>data.people.filter(t=>t.role==='Technician').map(t=>[t.id,t.name]);
async function api(operation,fields={}){
 const r=await fetch('/api/fox/field',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'X-Fox-Portal':'service-desk','Content-Type':'application/json'},body:JSON.stringify({operation,data:fields})});
 if(r.status===401){location.replace('/desk.html?field=1'+(/^#sign\/[a-z0-9_-]{1,120}$/i.test(location.hash)?location.hash:''));throw Error('Please sign in.');}
 const out=await r.json();if(!r.ok)throw Error(out.error?.message||out.error||'Request failed.');return out;
}
function stopScan(){if(tracks)tracks.getTracks().forEach(t=>t.stop());tracks=null;}
function paint(){
 document.body.classList.toggle('client-standard',data.me.role==='Client');
 stopScan();strokes=[];
 const names=staff()?['Equipment','Quotes','Inventory','Agreements','Leads',...(manager()?['Routes']:[])]:['Equipment','Quotes','Agreements'];
 if(!names.includes(section))section='Equipment';
 tabs.innerHTML=names.map(n=>'<button data-tab="'+n+'" '+(n===section?'aria-current="page"':'')+'>'+n+'</button>').join('');
 root.innerHTML='<h2>'+section+'</h2>'+({Equipment:equipment,Quotes:quotes,Inventory:inventory,Agreements:agreements,Leads:leads,Routes:routes}[section])();
 bindPad();
}
function equipment(){
 const fields=sel('Property','site',siteList())+inp('Unit label','name')+inp('Model number','model')+inp('Serial number','serial')+inp('Refrigerant type','refrigerant','text','')+sel('Warranty status','warranty',['Unknown','In warranty','Out of warranty','Extended'].map(v=>[v,v]))+inp('Warranty ends','warrantyEnd','date','');
 const repairs=sel('Unit','asset',data.assets.map(a=>[a.id,site(a.site)+' · '+a.name]))+sel('Related work order','job',jobList(),true)+inp('Repair or inspection notes','note')+inp('Repair photo','photo','file','accept="image/*"');
 return (staff()?form('Register equipment','equipment',fields)+form('Record repair and photo','repair',repairs):'')+
 items(data.sites.filter(s=>!s.deletedAt),s=>card(s.name,'<p>'+esc(s.address)+'</p>'+data.assets.filter(a=>a.site===s.id).map(a=>'<details><summary>'+esc(a.name+' · '+a.model)+'</summary><p>Serial '+esc(a.serial)+' · '+esc(a.refrigerant||'Refrigerant unrecorded')+' · '+esc(a.warranty)+' '+esc(a.warrantyEnd)+'</p>'+(staff()?act('Edit unit','edit-equipment',a.id):'')+data.repairs.filter(r=>r.asset===a.id).map(r=>'<p>'+esc(fmt(r.created)+' · '+r.by+' · '+r.note)+' '+(r.photoId?act('View photo','photo',r.id):'')+'</p>').join('')+'</details>').join('')+'<details><summary>Work order history</summary>'+items(data.jobs.filter(j=>j.site===s.id),j=>'<p>'+esc('WO-'+j.number+' · '+j.title+' · '+j.status)+'</p>'+ (j.history||[]).map(h=>'<small>'+esc(fmt(h.at)+' · '+h.text)+'</small><br>').join(''),'No work orders.')+'</details>'),'No assigned properties.');
}
function monthly(cents,apr,months){const r=apr/120000;return Math.round(r?cents*r/(1-(1+r)**(-months)):cents/months);}
function quotes(){
 const prices=data.prices.map(p=>[p.id,p.name+' · '+money(p.cents)]);
 return (manager()?form('Add or update flat-rate item','price',inp('Item name','name')+inp('Flat price ($)','price','number','min=".01" step=".01" required')):'')+
 (staff()?form('Build field quote','quote',sel('Work order','job',jobList())+['Good','Better','Best'].map((k,i)=>sel(k,'tier'+i,prices)).join('')+inp('Illustrative APR (%)','rate','number','min="0" max="100" step=".01" value="0" required')+inp('Term (months)','months','number','min="1" max="360" value="36" required'),'Create quote'):'')+
 items(data.quotes,q=>card('WO-'+(data.jobs.find(j=>j.id===q.job)?.number||'')+' · '+site(q.site),q.choices.map(c=>'<p><b>'+c.tier+'</b> · '+esc(c.item)+' · '+money(c.cents)+' · '+money(monthly(c.cents,q.apr,q.months))+'/mo</p>').join('')+'<small>Illustrative payment at '+esc(q.apr/100)+'% APR over '+esc(q.months)+' months. Financing requires separate approval.</small><p>'+(q.signed?esc(q.selected+' accepted by '+q.signer+' · '+fmt(q.signedAt))+' '+act('View signature','signature',q.id):act('Choose and sign','sign',q.id))+' '+FoxDocuments.link('quote',q.id,'View / print quote')+'</p>'),'No field quotes.');
}
function inventory(){
 const bins=[...new Set(data.parts.flatMap(r=>r.locations.map(l=>l.name)))].map(n=>[n,n]);
 return (manager()?form('Set up part and stock location','part',inp('Barcode / SKU','sku')+inp('Part name','name')+inp('Warehouse or van name','location')+inp('Low-stock threshold','minimum','number','min="0" value="1" required')):'')+
 form('Receive, use, or transfer stock','move',inp('Scan or type barcode / SKU','sku')+act('Scan with camera','scan')+sel('From · blank for receipt','from',bins,true)+sel('To · blank for usage','to',bins,true)+inp('Quantity','qty','number','min="1" value="1" required'),'Post movement')+
 items(data.parts,p=>card(p.name+' · '+p.sku,p.locations.map(l=>'<p>'+esc(l.name)+' · '+l.onHand+' on hand · minimum '+l.minimum+(l.onHand<=l.minimum?' <span class="alert">Low stock</span>':'')+'</p>').join('')),'No parts registered.')+
 '<details><summary>Movement history</summary>'+data.movements.map(m=>'<p>'+esc(fmt(m.created)+' · '+m.sku+' × '+m.qty+' · '+m.from+' → '+m.to+' · '+m.by)+'</p>').join('')+'</details>';
}
function agreements(){
 const soon=new Date(data.day+'T12:00Z');soon.setUTCDate(soon.getUTCDate()+30);
 return (manager()?form('Create maintenance agreement','agreement',inp('Agreement name','name')+sel('Customer work order','job',jobList())+sel('Seasonal visit technician','tech',techs())+inp('First tune-up','visit','date')+inp('Visit time CT','start','time','value="09:00" required')+inp('Duration in minutes','duration','number','min="15" max="720" value="60" required')+inp('Months between tune-ups','visitMonths','number','value="6" min="1" max="12" required')+inp('First invoice date','bill','date')+inp('Invoice amount ($)','price','number','min=".01" step=".01" required')+inp('Invoice every (months)','billMonths','number','min="1" max="12" value="1" required')+inp('Agreement end / renewal','renew','date')):'')+
 items(data.agreements,a=>card(a.name+' · '+site(a.site),'<p>'+money(a.amount)+' every '+a.billMonths+' month(s) · next invoice '+esc(a.nextBill)+'<br>Next tune-up to schedule '+esc(a.nextVisit)+' · renewal '+esc(a.renew)+'</p>'+(!a.active?'Ended':a.renew<=soon.toISOString().slice(0,10)?'<p class="alert">Renewal needs attention</p>':'')+FoxDocuments.link('agreement',a.id,'View / print agreement')+(manager()?form('Extend agreement','renew',inp('New end date','renew','date')+'<input type="hidden" name="id" value="'+esc(a.id)+'">')+(a.active?act('End agreement','end-agreement',a.id):''):'')),'No agreements.');
}
function leads(){
 return (manager()?form('Route new leads by service','lead-route',sel('Service','topic',data.topics.map(t=>[t,t]))+sel('Team member','assignee',data.people.map(p=>[p.id,p.name])))+data.routes.map(r=>'<p>'+esc(r.topic+' → '+person(r.assignee))+'</p>').join(''):'')+
 items(data.leads,l=>card(l.reference+' · '+l.name,'<p>'+esc(l.topic+' · '+person(l.assignee))+'<br>'+esc(l.replyEmail)+' · '+esc(l.phone)+'</p><p>'+esc(l.message)+'</p>'+(l.intake?'<p>'+esc([l.intake.scope,l.intake.budget,l.intake.location,l.intake.preferred,l.intake.equipment].filter(Boolean).join(' · '))+'</p>':'')),'No leads in your queue.');
}
function routes(){
 return '<p>Plan requested visits with a preferred date and property map pin. The planner fits stops around booked visits using estimated travel distance. Shift hours are 8 am–5 pm Central.</p>'+
 '<form data-action="route-preview">'+inp('Visit date','day','date','value="'+esc(data.day)+'" required')+sel('Start / end property','depot',data.sites.filter(s=>s.pin&&!s.removedFromCustomer).map(s=>[s.id,s.name]))+sel('Truck 1 technician','tech1',techs())+sel('Truck 2 technician','tech2',techs())+'<button type="submit">Optimize stops</button></form>'+
 (preview?card('Dispatch preview',preview.result.stops.map(s=>'<p>'+esc(person(s.tech)+' · '+s.start+' · WO-'+s.number+' · '+s.title)+'</p>').join('')+'<p>'+preview.result.unrouted+' requested stops could not fit or need a map pin.</p>'+(preview.result.stops.length?act('Apply this dispatch plan','apply-route') :'')):'');
}
async function refresh(){data=await api('view');paint();}
async function compressed(file){
 if(!file?.size)return undefined;
 const img=new Image(),url=URL.createObjectURL(file);
 try{img.src=url;await img.decode();const ratio=Math.min(1,1080/Math.max(img.width,img.height)),el=document.createElement('canvas');el.width=Math.max(1,Math.round(img.width*ratio));el.height=Math.max(1,Math.round(img.height*ratio));el.getContext('2d').drawImage(img,0,0,el.width,el.height);for(const q of [.76,.55,.34]){const s=el.toDataURL('image/jpeg',q).split(',')[1];if(s.length<=320000)return s;}throw Error('Select a smaller repair photo.');}finally{URL.revokeObjectURL(url);}
}
function bindPad(){const pad=root.querySelector('canvas[data-pad]');if(!pad)return;const ctx=pad.getContext('2d');let drawing=false;const point=(ev,move)=>{if(strokes.length>=1200)return;const b=pad.getBoundingClientRect(),x=Math.min(1000,Math.max(0,Math.round((ev.clientX-b.left)/b.width*1000))),y=Math.min(1000,Math.max(0,Math.round((ev.clientY-b.top)/b.height*1000)));strokes.push([x,y,move]);if(!move){ctx.beginPath();ctx.moveTo(x*.46,y*.13);}else{ctx.lineTo(x*.46,y*.13);ctx.stroke();}};
 pad.onpointerdown=ev=>{drawing=true;pad.setPointerCapture(ev.pointerId);point(ev,0);};pad.onpointermove=ev=>{if(drawing)point(ev,1);};pad.onpointerup=pad.onpointercancel=()=>{drawing=false;};}
async function scan(btn){
 const input=btn.form.elements.sku;input.focus();
 if(!('BarcodeDetector' in window)){
   if(!window.ZXingBrowser)await new Promise((ok,no)=>{const script=document.createElement('script');script.src='/fox-barcode.js';script.onload=ok;script.onerror=()=>no(Error('Scanner unavailable. Enter the barcode or use a scanner.'));document.head.append(script);});
   const video=document.createElement('video');video.playsInline=true;video.muted=true;btn.after(video);
   try{
     const reader=new window.ZXingBrowser.BrowserMultiFormatReader();
     let finish;const done=new Promise(resolve=>{finish=resolve;});
     const controls=await reader.decodeFromConstraints({video:{facingMode:'environment'}},video,result=>{if(result){input.value=result.getText();finish();}});
     try{await Promise.race([done,new Promise(resolve=>setTimeout(resolve,20000))]);}finally{controls.stop();}
   }finally{video.remove();}
   return;
 }
 stopScan();const video=document.createElement('video');video.playsInline=true;video.muted=true;btn.after(video);
 tracks=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});video.srcObject=tracks;await video.play();
 const detector=new BarcodeDetector();const end=Date.now()+20000;try{while(tracks&&Date.now()<end){const [r]=await detector.detect(video);if(r){input.value=r.rawValue;return;}await new Promise(ok=>setTimeout(ok,160));}}finally{stopScan();video.remove();}
}
async function write(op,fields){const stamp=JSON.stringify([op,fields]);if(attempt?.stamp!==stamp)attempt={stamp,id:crypto.randomUUID()};await api(op,{...fields,requestId:attempt.id});attempt=null;preview=null;await refresh();statusBox.textContent='Saved.';}
document.addEventListener('submit',async ev=>{const f=ev.target;if(!f.dataset.action)return;ev.preventDefault();if(busy)return;busy=true;try{
 const op=f.dataset.action,p=Object.fromEntries(new FormData(f));if(p.price!==undefined)p.cents=Math.round(Number(p.price)*100);
 if(op==='repair'){p.image=await compressed(p.photo);delete p.photo;}if(op==='quote'){p.items=[p.tier0,p.tier1,p.tier2];p.apr=Math.round(Number(p.rate)*100);}
 if(op==='sign'){p.consent=!!p.consent;p.signature=strokes;}
 if(op==='route-preview'){preview={p,result:await api(op,p)};paint();}else await write(op,p);
 }catch(e){statusBox.textContent=e.message;statusBox.scrollIntoView({block:'nearest'});}finally{busy=false;}});
document.addEventListener('click',async ev=>{
 const tab=ev.target.closest('[data-tab]');if(tab){section=tab.dataset.tab;statusBox.textContent='';paint();return;}
 const btn=ev.target.closest('[data-click]');if(!btn||busy)return;
 const op=btn.dataset.click,id=btn.dataset.id;busy=true;
 try{
 if(op==='edit-equipment'){const unit=data.assets.find(u=>u.id===id);const f=root.querySelector('[data-action="equipment"]');f.closest('details').open=true;for(const k of ['site','name','model','serial','refrigerant','warranty','warrantyEnd'])f.elements[k].value=unit[k]||'';for(const k of ['id','version']){let el=f.elements[k];if(!el){el=document.createElement('input');el.type='hidden';el.name=k;f.append(el);}el.value=unit[k];}f.scrollIntoView();}
 if(op==='scan')await scan(btn);
 if(op==='photo'){const out=await api(op,{id});if(!out.image)throw Error('Photo unavailable.');const img=new Image();img.className='repair-photo';img.alt='Repair history photograph';img.src='data:image/jpeg;base64,'+out.image;btn.replaceWith(img);}
 if(op==='signature'){const out=await api(op,{id});const c=document.createElement('canvas');c.width=460;c.height=130;const ctx=c.getContext('2d');for(const [x,y,m] of out.points){if(!m){ctx.beginPath();ctx.moveTo(x*.46,y*.13);}else{ctx.lineTo(x*.46,y*.13);ctx.stroke();}}btn.replaceWith(c);}
 if(op==='sign'){const q=data.quotes.find(x=>x.id===id);strokes=[];root.innerHTML='<h2>Approve field quote</h2><form data-action="sign"><input type="hidden" name="id" value="'+esc(id)+'">'+sel('Selected option','choice',q.choices.map((c,i)=>[i,c.tier+' · '+c.item+' · '+money(c.cents)]))+inp('Customer signer name','signer')+'<label class="wide"><input type="checkbox" name="consent" required>I authorize the selected work at the displayed flat price.</label><label class="wide">Draw your signature<canvas data-pad width="460" height="130"></canvas></label>'+act('Clear signature','clear')+'<button type="submit">Approve and sign</button></form>';bindPad();}
 if(op==='clear'){strokes=[];const c=root.querySelector('canvas');c.getContext('2d').clearRect(0,0,c.width,c.height);}
 if(op==='apply-route'&&preview)await write('route-apply',{...preview.p,checksum:preview.result.checksum});
 if(op==='end-agreement'&&confirm('End future billing and tune-up generation for this agreement?'))await write(op,{id});
 }catch(e){statusBox.textContent=e.message;}finally{busy=false;}
});
window.addEventListener('pagehide',stopScan);refresh().then(()=>{
 const match=/^#sign\/([a-z0-9_-]{1,120})$/i.exec(location.hash);
 if(match){section='Quotes';paint();const btn=[...root.querySelectorAll('[data-click="sign"]')].find(b=>b.dataset.id===match[1]);if(btn)btn.click();else statusBox.textContent='This quote is unavailable for signature.';}
}).catch(e=>{statusBox.textContent=e.message;});
