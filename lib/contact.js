'use strict';
const {createHmac}=require('node:crypto');
const {required,fail}=require('./domain');
const topics=['Heating','Cooling','Air quality & duct cleaning','Building maintenance','Plumbing','Electrical','Inspection','General question'];

async function receive(store,body,ip,secret){
  if(body.website)fail('Unable to send this inquiry.');
  if(typeof body.requestId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body.requestId))fail('Reload the form and try again.');
  const name=required(body.name,'name',100),replyEmail=required(body.email,'email address',254).toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(replyEmail))fail('Enter a valid email address.');
  const phone=body.phone?required(body.phone,'phone number',32):'';
  if(phone&&(!/^[+\d() .-]+$/.test(phone)||phone.replace(/\D/g,'').length<7))fail('Check your phone number.');
  if(!topics.includes(body.topic))fail('Choose a service or general question.');
  const message=required(body.message||(body.formType==='quote'?body.scope:''),'message',3000);
  const intake=body.formType==='quote'?{
    scope:required(body.scope,'project scope',1400),location:required(body.location,'service location',220),
    budget:required(body.budget,'budget range',90),preferred:body.preferred?required(body.preferred,'preferred date',10):'',
    equipment:String(body.equipment||'').slice(0,200)
  }:null;
  if(intake?.preferred&&!/^\d{4}-\d{2}-\d{2}$/.test(intake.preferred))fail('Choose a valid preferred date.');
  const id='contact-'+body.requestId,created=new Date().toISOString(),since=new Date(Date.now()-3600000).toISOString();
  const contactSource=createHmac('sha256',secret).update(String(ip||'unknown')).digest('hex').slice(0,32);
  const reference='FOX-'+body.requestId.slice(0,8).toUpperCase();
  return store.transaction(rows=>{
    const existing=rows.find(r=>r.id===id);
    if(existing){
      if(existing.name!==name||existing.replyEmail!==replyEmail||existing.phone!==phone||existing.message!==message||existing.topic!==body.topic||!!existing.intake!==!!intake||(intake&&Object.keys(intake).some(key=>existing.intake?.[key]!==intake[key])))fail('This form was already sent. Start a new message.',409);
    }else{
      const recent=rows.filter(r=>r.kind==='inquiry'&&r.created>=since);
      if(recent.filter(r=>r.contactSource===contactSource).length>=15||recent.filter(r=>r.replyEmail===replyEmail).length>=5)fail('Too many messages. Please call Fox or try again later.',429);
      rows.push({id,kind:'inquiry',version:1,created,contactSource,reference,name,replyEmail,phone,topic:body.topic,message,intake,assignee:rows.find(x=>x.kind==='leadroute'&&x.topic===body.topic)?.assignee||''});
    }
    return {status:existing?200:201,body:{reference}};
  },{action:'publicContact',id,replyEmail,contactSource,since,topic:body.topic});
}
module.exports={receive,topics};
