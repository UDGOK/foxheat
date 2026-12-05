const defaults=require('../../lib/seo-defaults');
const baseline={areas:[defaults.area],services:defaults.services.map(s=>({...s,areas:[defaults.area.slug]}))};
module.exports=async function directory(){
  if(!process.env.STRAPI_URL)return baseline;
  let response;
  try {response=await fetch(new URL('/api/fox/service-directory',process.env.STRAPI_URL),{signal:AbortSignal.timeout(4500)});}catch{return baseline;}
  if(!response.ok)return baseline;
  return response.json();
};
