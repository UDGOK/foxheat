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
  const source=mode==='new'?null:rows.find(r=>r.kind==='site'&&r.id===p.source);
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
  const existing=rows.find(r=>r.kind==='site'&&r.client===customer.id&&normalize(r.address)===normalize(address)&&normalize(r.name)===normalize(name));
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
  const result={siteId:site.id,clientId:customer.id,needsActivation:!!customer.needsActivation};
  rows.push({id:receiptId,kind:'fieldreceipt',fingerprint,result,created:new Date().toISOString()});
  return result;
}
module.exports={link};
