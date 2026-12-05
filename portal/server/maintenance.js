module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET'||!process.env.CRON_SECRET||req.headers.authorization!=='Bearer '+process.env.CRON_SECRET)return res.status(403).end();
  if(process.env.STRAPI_URL&&!process.env.DATABASE_URL)return res.status(200).json({scheduler:'Strapi'});
  const service=await require('./runtime')();await service.maintenance();
  const calendar=await require('./calendar-store').drain();
  return res.status(200).json({ok:true,calendar:calendar.state});
};
