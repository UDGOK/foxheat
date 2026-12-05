'use strict';
(async function(){
  const root=document.querySelector('#document'),toolbar=document.querySelector('#actions');
  const ref=FoxDocuments.parse(location.hash);
  window.addEventListener('hashchange',()=>location.reload());
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
  window.addEventListener('pagehide',()=>{root.textContent='Opening your document…';toolbar.replaceChildren();});
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=c=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(c/100);
  const date=d=>d?new Date(d.slice(0,10)+'T12:00Z').toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'}):'';
  const detail=(label,value,sub)=>'<div><span class="label">'+esc(label)+'</span><strong>'+esc(value||'—')+'</strong><p>'+esc(sub)+'</p></div>';
  const row=(title,desc,note='')=>'<div class="row"><strong>'+esc(title)+'</strong><p>'+esc(desc)+'</p><small>'+esc(note)+'</small></div>';
  const h=t=>'<h2>'+esc(t)+'</h2>';
  const total=(label,value)=>'<div class="total"><span class="label">'+esc(label)+'</span><b>'+esc(value)+'</b></div>';
  const actions=[];
  function action(label,url,primary=false){actions.push('<a '+(primary?'class="action-primary" ':'')+'href="'+esc(url)+'">'+esc(label)+'</a>');}
  async function api(name,body){
    const r=await fetch('/api/fox/'+name,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:{'X-Fox-Portal':'service-desk','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
    if(r.status===401){location.replace(FoxDocuments.portal(ref.kind,ref.id));throw Error('Please sign in to open your document.');}
    if(!r.ok)throw Error('Fox could not load this document. Please try again.');
    return r.json();
  }
  try{
    if(!ref)throw Error('Open a document from your Fox portal or scan its QR code.');
    const ws=await api('workspace'),{kind,id}=ref;
    const field=['quote','agreement'].includes(kind)?await api('field',{operation:'view'}):null;
    const records={invoice:ws.bills,estimate:ws.bills,'work-order':ws.jobs,closeout:ws.jobs,plan:ws.plans,quote:field?.quotes,agreement:field?.agreements};
    const statementOwner=kind==='statement'&&(ws.me.role==='Manager'||ws.me.id===id)&&ws.people.find(p=>p.id===id&&p.role==='Client');
    const item=statementOwner?{client:id}:records[kind]?.find(r=>r.id===id);
    if(!item||(kind==='invoice'&&item.type!=='Invoice')||(kind==='estimate'&&item.type!=='Estimate'))throw Error('This document is unavailable for the signed-in account.');
    const job=['work-order','closeout'].includes(kind)?item:ws.jobs.find(j=>j.id===item.job);
    const site=ws.sites.find(s=>s.id===(item.site||job?.site));
    const person=id=>ws.people.find(p=>p.id===id)?.name||field?.people.find(p=>p.id===id)?.name;
    const client=person(item.client||site?.client)||ws.me.role==='Client'&&ws.me.name||'Customer';
    const name={closeout:'Service closeout',statement:'Account statement',invoice:'Invoice',estimate:'Service estimate','work-order':'Work order',quote:'Service quote',agreement:'Maintenance agreement',plan:'Maintenance plan'}[kind];
    const tag={closeout:'CO',statement:'ST',invoice:'INV',estimate:'EST','work-order':'WO',quote:'QT',agreement:'MA',plan:'MP'}[kind]+'-'+(item.number||id.slice(0,8).toUpperCase());
    const sub=job?'WO-'+job.number+' · '+job.title:site?.address||'';
    let meta=detail(kind==='invoice'?'Billed to':'Customer',client,site?.name)+detail('Service property',site?.address||site?.name,sub);
    let content='',qrTitle='Scan for document details';
    if(['invoice','estimate'].includes(kind)){
      const paid=item.payments.reduce((sum,p)=>sum+p.cents,0),due=item.total-paid;
      content=h('Service detail')+'<table><thead><tr><th>Description</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead><tbody>'+item.lines.map(l=>'<tr><td>'+esc(l.description)+'</td><td>'+esc(l.qty)+(l.labor?' hr':'')+'</td><td>'+money(l.cents)+(l.labor?'/hr':'')+'</td><td>'+money(l.amountCents??l.qty*l.cents)+'</td></tr>').join('')+'</tbody></table>'+
        '<div class="numbers"><p>Subtotal <b>'+money(item.subtotal)+'</b></p><p>Tax <b>'+money(item.taxCents)+'</b></p>'+(kind==='invoice'?'<p>Total <b>'+money(item.total)+'</b></p><p>Payments <b>'+money(paid)+'</b></p>':'')+'</div>'+total(kind==='invoice'?'Balance due':'Estimate total',money(kind==='invoice'?due:item.total))+
        '<p class="note">'+esc((kind==='invoice'?'Due ':'Valid through ')+date(item.due)+(item.decision?' · '+item.decision:''))+'</p>';
      if(kind==='invoice'&&due>0&&item.link){
        const checkout=new URL(item.link);
        if(checkout.protocol==='https:'&&!checkout.username&&!checkout.password&&['buy.stripe.com','invoice.stripe.com','square.link','squareup.com'].includes(checkout.hostname)){action('Pay invoice',checkout.href,true);qrTitle='Scan to view or pay';}
      }
      if(kind==='invoice'&&due>0&&!actions.length)content+='<p class="note">For payment arrangements, call <a href="tel:+19188073829">(918) 807-3829</a> and reference '+esc(tag)+'.</p>';
      if(kind==='estimate'&&ws.me.role==='Client'&&!item.decision)action('Review estimate','/desk.html?bill='+encodeURIComponent(id),true);
      if(item.payments.length)content+=h('Payments received')+item.payments.map(p=>row(money(p.cents),p.reference,date(p.at))).join('');
    }else if(kind==='statement'){
      const invoices=ws.bills.filter(b=>b.type==='Invoice'&&b.client===id).sort((a,b)=>a.due.localeCompare(b.due));
      const outstanding=b=>b.total-b.payments.reduce((s,p)=>s+p.cents,0);
      meta=detail('Customer',statementOwner.name,statementOwner.email)+detail('Statement date',new Date().toLocaleDateString('en-US',{timeZone:'America/Chicago'}));
      content=h('Invoices')+'<table><thead><tr><th>Invoice</th><th>Due</th><th>Total</th><th>Balance</th></tr></thead><tbody>'+invoices.map(b=>'<tr><td>'+esc('INV-'+b.number)+'</td><td>'+esc(date(b.due))+'</td><td>'+money(b.total)+'</td><td>'+money(outstanding(b))+'</td></tr>').join('')+'</tbody></table>'+total('Balance due',money(invoices.reduce((s,b)=>s+outstanding(b),0)))+h('Service properties')+ws.sites.filter(s=>s.client===id&&!s.removedFromCustomer).map(s=>row(s.name,s.address)).join('');
    }else if(kind==='work-order'||kind==='closeout'){
      content=h('Scope of work')+row(item.title,item.details,item.category+' · '+item.priority)+h('Visit')+row(item.day?date(item.day)+' · '+item.start+' CT':'Awaiting dispatch',item.day?item.duration+' minutes · '+(person(item.tech)||'Unassigned'):'Preferred date: '+(date(item.preferred)||'Unspecified'),item.status)+h('Progress history')+item.history.map(x=>row(x.text,x.by,date(x.at))).join('');
      action('Work order details','/desk.html?workOrder='+encodeURIComponent(id));
    }else if(kind==='quote'){
      content=h('Repair options')+item.choices.map(c=>row(c.tier+' · '+money(c.cents),c.item,item.selected===c.tier?'Selected option':'')).join('');
      const rate=item.apr/120000;
      content+=h('Illustrative financing')+item.choices.map(c=>row(c.tier+' · '+money(Math.round(rate?c.cents*rate/(1-(1+rate)**(-item.months)):c.cents/item.months))+' / month',item.months+' months · '+item.apr/100+'% APR')).join('')+'<small>Financing requires separate approval.</small>';
      if(item.signed){
        content+=h('Customer authorization')+row(item.signer,item.selected+' · '+date(item.signedAt));
        const sig=await api('field',{operation:'signature',data:{id}});
        let path='';for(const [x,y,draw] of sig.points||[])if(Number.isFinite(x)&&Number.isFinite(y))path+=(draw?'L':'M')+x+' '+y+' ';
        if(path)content+='<svg class="signature" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-label="Customer signature"><path d="'+path+'" stroke="#16363d" stroke-width="3" vector-effect="non-scaling-stroke" fill="none"/></svg>';
      }else action('Choose and sign','/field-desk.html#sign/'+id,true);
    }else if(kind==='agreement'){
      content=h('Coverage and renewal')+row(item.name,'Agreement end: '+date(item.renew),item.active?'Active':'Ended')+h('Scheduled care')+row('Seasonal tune-up every '+item.visitMonths+' month(s)','Next visit to schedule: '+date(item.nextVisit),item.start+' CT · '+item.duration+' minutes · '+(person(item.tech)||'Assigned technician'))+h('Plan billing')+row('Next invoice: '+date(item.nextBill),'Invoice interval: '+item.billMonths+' month(s)')+total('Recurring invoice',money(item.amount));
    }else{
      content=h('Preventive service')+row(item.title,item.details,item.category)+total('Service interval',item.interval+' days')+row('Next due',date(item.due),item.active?'Active':'Paused');
    }
    let evidence={items:[],html:''},evidenceFailed=false;
    if(job&&['invoice','closeout'].includes(kind)){
      try{evidence=await FoxMedia.evidence(job.id,kind);}
      catch{evidenceFailed=true;content+=h('Service documentation')+row('Attachments could not be loaded.','Reload the document before printing or emailing it.');}
      if(evidence.items.length)content+='<h2>Service documentation</h2>'+evidence.html;
    }
    const portal='https://www.okheatair.com'+FoxDocuments.portal(kind,id);
    const qr=qrcode(0,'M');qr.addData(portal,'Byte');qr.make();
    const qrSvg=qr.createSvgTag({cellSize:4,margin:16,scalable:true});
    document.title=tag+' · '+name+' | Fox Heat & Air';
    const license=FoxInvoiceTerms.licenseLabel(item);
    root.innerHTML='<header class="mast"><div class="brand"><img src="/fox-mark.webp" alt=""><div><strong>FOX HEAT &amp; AIR</strong><small>Glenpool / Oklahoma</small>'+(license?'<small data-invoice-license>'+esc(license)+'</small>':'')+'</div></div><span class="ref">'+esc(tag)+'</span></header><h1>'+name+'</h1><div class="subtitle">'+esc(({closeout:'Service completion report',statement:'Account summary',invoice:'Service invoice',estimate:'Estimate',quote:'Repair authorization','work-order':'Service visit',agreement:'Seasonal service plan',plan:'Preventive maintenance'})[kind])+' / Field services</div><section class="document-body"><img class="watermark" src="/fox-mark.webp" alt=""><div class="meta">'+meta+'</div>'+content+'</section><div class="document-end"><div class="qr">'+qrSvg+'<div><b>'+qrTitle+'</b><small>Sign in to your Fox client portal.</small></div></div><div class="brand-foot"><strong>(918) 807-3829</strong>www.okheatair.com</div></div>'+FoxInvoiceTerms.html(item)+'<footer>Fox Heat &amp; Air · '+esc(tag)+'</footer>';
    FoxMedia.bindPlayers(root,evidence.items);
    toolbar.innerHTML=actions.join('')+'<button type="button" id="print">Print</button><button type="button" id="download-pdf" disabled>Download PDF</button><button type="button" id="email-pdf" disabled>Email PDF</button><small role="status" id="export-status"></small>';
    if(evidenceFailed){
      document.querySelector('#print').disabled=true;
      const retry=document.createElement('button');retry.textContent='Reload document';retry.onclick=()=>location.reload();toolbar.append(retry);return;
    }
    document.querySelector('#print').onclick=()=>window.print();
    if(!window.FoxExport){document.querySelector('#export-status').textContent='Use Print, or reload to prepare the downloadable PDF.';return;}
    FoxExport.prepare({root,qr,tag,name,portal}).catch(()=>{document.querySelector('#export-status').textContent='PDF preparation failed. Use Print or reload this document to try again.';});
  }catch(err){root.textContent=err.message;toolbar.replaceChildren();}
})();
