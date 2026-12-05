const defaults=require('../../lib/seo-defaults');
const baseline={areas:[defaults.area],services:defaults.services.map(s=>({...s,areas:[defaults.area.slug]}))};
let cached,expires=0,inflight;

async function refresh(){
  try{
    const url=new URL('/api/fox/service-directory',process.env.STRAPI_URL);
    const response=await fetch(url,{signal:AbortSignal.timeout(4500)});
    if(!response.ok)throw Error('Service directory unavailable');
    const data=await response.json();
    if(!Array.isArray(data.areas)||!Array.isArray(data.services)||!data.services.every(s=>Array.isArray(s?.areas))){
      throw Error('Invalid service directory');
    }
    cached=data;
    expires=Date.now()+60000;
  }catch{
    expires=Date.now()+10000;
  }
  return cached||baseline;
}

module.exports=async function directory(){
  if(!process.env.STRAPI_URL)return baseline;
  if(Date.now()<expires)return cached||baseline;
  if(!inflight)inflight=refresh().finally(()=>{inflight=null;});
  return inflight;
};
