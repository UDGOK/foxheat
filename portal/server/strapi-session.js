'use strict';
function cookieFor(req) {
  return (req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('fox_session='))||'';
}
function problem(status,message){return Object.assign(new Error(message),{status});}
async function principal(req){
  const cookie=cookieFor(req);
  if(!cookie)throw problem(401,'Please sign in.');
  const origin=new URL(process.env.STRAPI_URL);
  if(origin.protocol!=='https:')throw problem(503,'The service desk is unavailable.');
  async function read(action){
    return fetch(new URL('/api/fox/'+action,origin),{headers:{Cookie:cookie,'X-Fox-Portal':'service-desk'},
      redirect:'error',signal:AbortSignal.timeout(75000)});
  }
  let response=await read('identity'),wrapped=false;
  if(response.status===404){await response.body?.cancel();response=await read('workspace');wrapped=true;}
  if(response.status===401||response.status===403)throw problem(response.status,'Please sign in.');
  if(!response.ok)throw problem(503,'The service desk is unavailable.');
  const data=await response.json();
  const actor=wrapped?data.me:data;
  if(!actor?.id||!actor.email||!['Manager','Technician','Client'].includes(actor.role))throw problem(403,'Account unavailable.');
  return {id:actor.id,email:actor.email,role:actor.role};
}
let directoryUntil=0,hasDirectory=false;
async function supportsFieldTools(){
  if(Date.now()<directoryUntil)return hasDirectory;
  const url=new URL('/api/fox/service-directory',process.env.STRAPI_URL);
  if(url.protocol!=='https:')throw problem(503,'The service desk is unavailable.');
  const r=await fetch(url,{method:'GET',redirect:'error',signal:AbortSignal.timeout(12000)});
  await r.body?.cancel();
  if(!r.ok&&r.status!==404)throw problem(503,'The service desk is starting. Please try again.');
  hasDirectory=r.ok;directoryUntil=Date.now()+60000;return hasDirectory;
}
module.exports={principal,supportsFieldTools};
