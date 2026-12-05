'use strict';
const {createHash}=require('node:crypto');
const {billRecord,fail}=require('./domain');
const settingsId='fox-hourly-tiers';
const profileId=id=>'fox-hourly-client-'+id;
function cents(v){
  if(!Number.isSafeInteger(v)||v<=0||v>100000000)fail('Enter a positive hourly rate in dollars and cents.');
  return v;
}
function run(rows,actor,p){
  if(!actor?.active||actor.role!=='Manager')fail('Manager access required.',403);
  const settings=rows.find(r=>r.kind==='hourlytiers'&&r.id===settingsId);
  const rates=settings?.rates||[null,null,null];
  const bill=p.bill?.id?rows.find(r=>r.kind==='bill'&&r.id===p.bill.id):null;
  const job=p.bill?rows.find(r=>r.kind==='job'&&r.id===(bill?.job||p.bill.job)):null;
  const customerId=job?.client||p.client;
  const account=customerId?rows.find(r=>r.kind==='account'&&r.role==='Client'&&r.id===customerId):null;
  if(customerId&&!account)fail('Customer unavailable.',404);
  const profile=account&&rows.find(r=>r.kind==='hourlyprofile'&&r.id===profileId(account.id));
  const tier=profile?.tier||1,override=profile?.override??null;
  const rate=override??rates[tier-1];
  const state={rates,settingsVersion:settings?.version||0,tier,override,rate,profileVersion:profile?.version||0};
  if(p.action==='view')return state;
  if(!/^[a-f0-9-]{36}$/i.test(p.requestId||''))fail('Reopen the form and try again.');
  const key='field-'+actor.id+'-'+p.requestId;
  const fingerprint=createHash('sha256').update(JSON.stringify(p)).digest('hex');
  const previous=rows.find(r=>r.id===key);
  if(previous){
    if(previous.fingerprint!==fingerprint)fail('Reopen the form before saving again.',409);
    return previous.result;
  }
  let result={ok:true};
  if(p.action==='set-tiers'){
    if(p.version!==state.settingsVersion)fail('The hourly rates changed. Reopen the form.',409);
    if(!Array.isArray(p.rates)||p.rates.length!==3)fail('Enter the three hourly rates.');
    const amounts=p.rates.map(cents);
    if(amounts[0]<amounts[1]||amounts[1]<amounts[2])fail('Tier 2 must be at or below Tier 1, and Tier 3 at or below Tier 2.');
    const record={id:settingsId,kind:'hourlytiers',rates:amounts,version:p.version+1};
    if(settings)Object.assign(settings,record);else rows.push(record);
  }else if(p.action==='assign'){
    if(!account)fail('Choose a customer.');
    if(p.version!==state.profileVersion)fail('Customer pricing changed. Reopen the form.',409);
    if(![1,2,3].includes(p.tier))fail('Choose an hourly tier.');
    const record={id:profileId(account.id),kind:'hourlyprofile',tier:p.tier,override:p.override==null?null:cents(p.override),version:p.version+1};
    if(profile)Object.assign(profile,record);else rows.push(record);
  }else if(p.action==='bill'){
    if(!job||!account||!Array.isArray(p.bill.lines))fail('Select a work order.');
    const document=billRecord(rows,p.bill,(l)=>{
      if(!l.hourly)return null;
      const original=Number.isInteger(l.index)&&l.index>=0?bill?.lines[l.index]:null;
      const locked=original?.labor;
      const unit=locked?original.cents:rate;
      if(unit==null)fail('Configure an hourly rate for this customer first.');
      if(l.cents!==unit||(!locked&&l.client!==account.id))fail('Customer or rate changed. Remove this labor line and add it again.',409);
      const hours=Number(l.qty),hundredths=Math.round(hours*100);
      if(!Number.isFinite(hours)||hours<=0||hours>10000||hundredths/100!==hours)fail('Enter hours to at most two decimal places.');
      return {description:'Service labor',qty:hours,cents:unit,amountCents:Math.round(hundredths*unit/100),labor:locked||{tier,custom:override!=null}};
    });
    result={documentId:document.id};
  }else fail('Choose a pricing action.');
  rows.push({id:key,kind:'fieldreceipt',fingerprint,result,created:new Date().toISOString()});
  return result;
}
module.exports={run,settingsId,profileId};
