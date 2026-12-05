'use strict';
const {createHash,randomBytes}=require('node:crypto');
const {account,execute,fail,required}=require('./domain');
const normalize=value=>String(value||'').trim().toLowerCase();
async function link(rows,actor,p,hash){
  if(actor.role!=='Manager'||!actor.active)fail('Manager access required.',403);
  const email=normalize(p.email);
  if(email.length>180||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||email.split('@').length!==2)fail('Enter a valid customer email.');
  if(!/^[a-f0-9-]{36}$/i.test(p.requestId||''))fail('Reopen the form and try again.');
  const receiptId='field-'+actor.id+'-'+p.requestId;
  const mode=p.mode;
  if(!['new','register','correct'].includes(mode))fail('Choose how to link the property.');
  const fingerprint=createHash('sha256').update(JSON.stringify([
    mode,email,p.source||'',p.version??null,p.expectedClient||'',p.createClient===true,p.confirmCorrection===true,
    ...['customerName','name','address','contact','equipment','latitude','longitude'].map(k=>String(p[k]??'').trim())
  ])).digest('hex');
  const prior=rows.find(r=>r.id===receiptId);
  if(prior){
    if(prior.fingerprint!==fingerprint)fail('Reopen the form before changing customers.',409);
    return prior.result;
  }
  const source=mode==='new'?null:rows.find(r=>r.kind==='site'&&!r.deletedAt&&r.id===p.source);
  if(mode!=='new'&&(!source||source.version!==p.version))fail('Property changed. Reopen it and try again.',409);
  let customer=rows.find(r=>r.kind==='account'&&normalize(r.email)===email);
  if(customer&&(customer.role!=='Client'||!customer.active))fail('Use an active client email. Staff and disabled accounts cannot be linked.');
  if(!customer){
    if(!p.createClient)fail('No client has this email. Choose Create client to set up email activation.');
    const name=required(p.customerName,'customer name');
    customer=account(rows,{role:'Client',email,name,activateOnly:true,passwordHash:await hash(randomBytes(32).toString('base64url'))});
  }else if(p.createClient&&p.expectedClient!==customer.id){
    fail('This email already has an account. Refresh and select the existing client.',409);
  }
  if(p.expectedClient&&p.expectedClient!==customer.id)fail('Customer changed. Reopen the form.',409);
  const name=required(source?source.name:p.name,'property name');
  const address=required(source?source.address:p.address,'service address');
  const existing=rows.find(r=>r.kind==='site'&&!r.deletedAt&&r.client===customer.id&&normalize(r.address)===normalize(address)&&normalize(r.name)===normalize(name));
  let site=existing;
  if(source?.client===customer.id)site=source;
  else if(mode==='correct'){
    if(p.confirmCorrection!==true)fail('Confirm the change to the customer assignment.');
    if(existing)fail('This customer already has this property. Use Link address instead.',409);
    if(rows.some(r=>r.site===source.id))fail('This property has service history. Choose Link address to keep each customer’s records separate.',409);
    source.client=customer.id;source.version++;site=source;
  }else if(!site){
    const info=source?{name,address}:{name,address,contact:p.contact,equipment:p.equipment};
    if(!source&&('latitude' in p||'longitude' in p))Object.assign(info,{latitude:p.latitude,longitude:p.longitude});
    execute(rows,actor,'site',{...info,client:customer.id});
    site=rows.at(-1);
    if(source?.pin)site.pin={...source.pin};
  }
  if(site.removedFromCustomer){delete site.removedFromCustomer;site.version++;}
  const result={siteId:site.id,clientId:customer.id,needsActivation:!!customer.needsActivation};
  rows.push({id:receiptId,kind:'fieldreceipt',fingerprint,result,created:new Date().toISOString()});
  return result;
}
function batchItems(p){
  if(!Array.isArray(p.properties)||!p.properties.length||p.properties.length>200)fail('Select or enter between 1 and 200 properties per save.');
  return p.properties.map(item=>{
    if(!item||typeof item!=='object')fail('Reopen the property selection.');
    if(item.source){
      if(typeof item.source!=='string'||item.source.length>100||!Number.isInteger(item.version))fail('Reopen the property selection.');
      if(p.change==='edit')return {source:item.source,version:item.version,name:required(item.name,'property name'),address:required(item.address,'service address')};
      return {source:item.source,version:item.version};
    }
    return {name:required(item.name,'property name'),address:required(item.address,'service address')};
  });
}
async function assignProperties(rows,actor,p,items,hash){
  if(!actor?.active||actor.role!=='Manager')fail('Manager access required.',403);
  if(!/^[a-f0-9-]{36}$/i.test(p.requestId||''))fail('Reopen the form and try again.');
  const receiptId='field-'+actor.id+'-'+p.requestId;
  const email=normalize(p.email);
  const fingerprint=createHash('sha256').update(JSON.stringify(['customer-properties',p.change||'add',email,p.client||'',p.customerName||'',items])).digest('hex');
  const prior=rows.find(r=>r.id===receiptId);
  if(prior){
    if(prior.fingerprint!==fingerprint)fail('Reopen the selection before saving again.',409);
    return prior.result;
  }
  if(p.change&&!['add','edit','remove'].includes(p.change))fail('Choose a property action.');
  if(p.change==='edit'||p.change==='remove'){
    const customer=rows.find(r=>r.kind==='account'&&r.id===p.client&&r.role==='Client'&&normalize(r.email)===email);
    if(!customer)fail('Reopen the customer.',409);
    const selected=items.map(item=>{
      const site=rows.find(r=>r.kind==='site'&&!r.deletedAt&&r.id===item.source&&r.client===customer.id);
      if(!site||site.removedFromCustomer||site.version!==item.version)fail('A property assignment changed. Reopen the customer and try again.',409);
      return site;
    });
    if(new Set(selected.map(s=>s.id)).size!==items.length)fail('Choose each property once.');
    for(const [index,site] of selected.entries()){
      if(p.change==='remove')site.removedFromCustomer=true;
      else {
        if(normalize(site.address)!==normalize(items[index].address))delete site.pin;
        Object.assign(site,{name:items[index].name,address:items[index].address});
      }
      site.version++;
    }
    const result={clientId:customer.id,siteIds:selected.map(s=>s.id)};
    rows.push({id:receiptId,kind:'fieldreceipt',fingerprint,result,created:new Date().toISOString()});
    return result;
  }
  const locations=items.map(item=>{
    if(!item.source)return item;
    const site=rows.find(r=>r.kind==='site'&&!r.deletedAt&&r.id===item.source);
    if(!site||site.version!==item.version)fail('A selected property changed. Reopen the selection and try again.',409);
    return {name:site.name,address:site.address,pin:site.pin};
  });
  let customer;
  if(p.client){
    customer=rows.find(r=>r.kind==='account'&&r.id===p.client);
    if(!customer?.active||customer.role!=='Client'||normalize(customer.email)!==email)fail('Reopen this customer and check their account.',409);
  }else{
    if(rows.some(r=>r.kind==='account'&&normalize(r.email)===email))fail('This email already has an account. Open that customer in People.',409);
    customer=account(rows,{email,name:p.customerName,role:'Client',activateOnly:!p.password,passwordHash:await hash(p.password||randomBytes(32).toString('base64url'))});
  }
  const identity=(s)=>JSON.stringify([normalize(s.name),normalize(s.address)]);
  const linked=new Map(rows.filter(r=>r.kind==='site'&&!r.deletedAt&&r.client===customer.id).map(s=>[identity(s),s]));
  const ids=new Set();
  for(const location of locations){
    const key=identity(location);
    let site=linked.get(key);
    if(!site){
      execute(rows,actor,'site',{client:customer.id,name:location.name,address:location.address});
      site=rows.at(-1);
      if(location.pin)site.pin={...location.pin};
      linked.set(key,site);
    }
    if(site.removedFromCustomer){delete site.removedFromCustomer;site.version++;}
    ids.add(site.id);
  }
  const result={clientId:customer.id,siteIds:[...ids]};
  rows.push({id:receiptId,kind:'fieldreceipt',fingerprint,result,created:new Date().toISOString()});
  return result;
}
function deleteProperty(rows,actor,p){
  if(actor?.role!=='Manager'||!actor.active)fail('Manager access required.',403);
  if(p.confirmation!=='I WANT TO DELETE THIS PROPERTY')fail('Type the exact deletion phrase to continue.');
  if(!/^[a-f0-9-]{36}$/i.test(p.requestId||''))fail('Reopen the property and try again.');
  const receiptId='field-'+actor.id+'-'+p.requestId;
  const prior=rows.find(r=>r.id===receiptId);
  if(prior){
    if(prior.event!=='property-deleted'||prior.source!==p.site||prior.versionAtDelete!==p.version)fail('Reopen the property before deleting.',409);
    return prior.result;
  }
  const i=rows.findIndex(r=>r.kind==='site'&&!r.deletedAt&&r.id===p.site);
  if(i<0)fail('This property is no longer available.',404);
  const site=rows[i];
  if(site.version!==p.version)fail('The property changed. Reopen it and confirm the current details.',409);
  const children=rows.filter(r=>r.site===site.id);
  if(children.some(r=>r.kind==='job'&&!['Complete','Cancelled'].includes(r.status)))fail('Complete or cancel the open work orders before deleting this property.',409);
  if(children.some(r=>['plan','agreement'].includes(r.kind)&&r.active))fail('Pause active maintenance plans and end active agreements before deleting this property.',409);
  const now=new Date().toISOString(),historical=children.length>0;
  if(historical){
    rows[i]={id:site.id,kind:'site',version:site.version+1,client:site.client,name:site.name,address:site.address,created:site.created,deletedAt:now,removedFromCustomer:true};
  }else rows.splice(i,1);
  const result={id:site.id,historical};
  rows.push({id:receiptId,kind:'fieldreceipt',event:'property-deleted',source:site.id,versionAtDelete:p.version,result,created:now});
  return result;
}
module.exports={link,batchItems,assignProperties,deleteProperty};
