const routes={field:'POST',contact:'POST',login:'POST',activate:'POST',verify:'POST',resend:'POST',logout:'POST',workspace:'GET',command:'POST'};
function scheduleSync(req,status){
  if(status!==200 || !['command','field'].includes(req.query.action) || !process.env.GOOGLE_CALENDAR_CLIENT_ID) return;
  try {
    const payload=typeof req.body==='string'?JSON.parse(req.body):req.body;
    if(!['dispatch','progress','site','account','route-apply','agreement','renew'].includes(payload?.action||payload?.operation))return;
    require('@vercel/functions').waitUntil(require('./calendar-store').drain().catch(()=>console.error('Calendar sync deferred')));
  } catch {console.error('Calendar sync deferred');}
}
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  const action=req.query.action;
  if(typeof action!=='string'||!Object.hasOwn(routes,action)||req.method!==routes[action])return res.status(404).json({error:'Route unavailable.'});
  if(req.headers['x-fox-portal']!=='service-desk')return res.status(403).json({error:'Open the Fox service portal.'});
  if(!process.env.STRAPI_URL){
    try{
      const service=await require('./runtime')();
      const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
      const result=await service.handle(action,{body,cookie:req.headers.cookie,intent:req.headers['x-fox-portal'],ip:req.headers['x-vercel-forwarded-for']||req.headers['x-real-ip']||'proxy'});
      if(result.cookie)res.setHeader('Set-Cookie',result.cookie);
      scheduleSync(req,result.status);
      return res.status(result.status).json(result.body);
    }catch(err){console.error('Service initialization failed:',err.name,err.code||'');return res.status(503).json({error:'The service desk is temporarily unavailable.'});}
  }
  try {
    if(['field','contact'].includes(action)){
      const session=require('./strapi-session');
      const body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
      const sharedAction=action==='field'&&process.env.FOX_RECORD_DATABASE_URL&&['link-property-email','customer-properties','customer-pricing','delete-property','work-media'].includes(body.operation);
      if(sharedAction||!await session.supportsFieldTools()){
        let result;
        if(action==='field'){
          const actor=await session.principal(req);
          const service=await require('./runtime')();
          result=await service.fieldForVerifiedAccount(actor,body);
        }else{
          const service=await require('./runtime')();
          result=await service.handle('contact',{body,intent:'service-desk',ip:req.headers['x-vercel-forwarded-for']||req.headers['x-real-ip']||'proxy'});
        }
        scheduleSync(req,result.status);
        return res.status(result.status).json(result.body);
      }
    }
    const url=new URL('/api/fox/'+action,process.env.STRAPI_URL);
    if(url.protocol!=='https:')throw new Error('HTTPS origin required');
    const reply=await fetch(url,{method:req.method,redirect:'error',signal:AbortSignal.timeout(85000),
      headers:{'Content-Type':'application/json','X-Fox-Portal':'service-desk',Cookie:req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith('fox_session='))||''},
      body:req.method==='GET'?undefined:typeof req.body==='string'?req.body:JSON.stringify(req.body||{})});
    if(!reply.headers.get('content-type')?.includes('application/json'))return res.status(502).json({error:'Fox is still connecting to its service backend. Please retry shortly.'});
    const cookie=reply.headers.get('set-cookie');if(cookie)res.setHeader('Set-Cookie',cookie);
    const data=await reply.json();
    if(action==='field'&&reply.status===400&&data.error==='Unknown field operation.'){
      const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
      if(['link-property-email','customer-properties','customer-pricing','delete-property','work-media'].includes(body?.operation)){
        const actor=await require('./strapi-session').principal(req);
        const service=await require('./runtime')();
        const result=await service.fieldForVerifiedAccount(actor,body);
        return res.status(result.status).json(result.body);
      }
    }
    scheduleSync(req,reply.status);
    return res.status(reply.status).json(data);
  }catch(err){if(err.status>=400&&err.status<500)return res.status(err.status).json({error:err.message});return res.status(502).json({error:'The service desk could not reach Strapi. Please try again.'});}
};
