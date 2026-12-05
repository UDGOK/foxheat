const routes={login:'POST',logout:'POST',workspace:'GET',command:'POST'};
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  const action=req.query.action;
  if(typeof action!=='string'||!Object.hasOwn(routes,action)||req.method!==routes[action])return res.status(404).json({error:'Route unavailable.'});
  if(req.headers['x-fox-portal']!=='service-desk')return res.status(403).json({error:'Open the Fox service portal.'});
  if(!process.env.STRAPI_URL)return res.status(503).json({error:'Set STRAPI_URL in the Vercel project to connect dispatch.'});
  try {
    const url=new URL('/api/fox/'+action,process.env.STRAPI_URL);
    if(url.protocol!=='https:')throw new Error('HTTPS origin required');
    const reply=await fetch(url,{method:req.method,redirect:'error',signal:AbortSignal.timeout(20000),
      headers:{'Content-Type':'application/json','X-Fox-Portal':'service-desk',Cookie:req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith('fox_session='))||''},
      body:req.method==='GET'?undefined:typeof req.body==='string'?req.body:JSON.stringify(req.body||{})});
    if(!reply.headers.get('content-type')?.includes('application/json'))return res.status(502).json({error:'Check the Strapi backend URL.'});
    const cookie=reply.headers.get('set-cookie');if(cookie)res.setHeader('Set-Cookie',cookie);
    return res.status(reply.status).json(await reply.json());
  }catch{return res.status(502).json({error:'The service desk could not reach Strapi. Please try again.'});}
};

