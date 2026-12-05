if(process.env.VERCEL_ENV==='production'&&process.env.VERCEL_GIT_COMMIT_MESSAGE?.includes('[verify-production]')) {
(async()=>{const origin='https://foxheat.vercel.app/api/fox/',headers={'Content-Type':'application/json','X-Fox-Portal':'service-desk'};
const r=await fetch(origin+'login',{method:'POST',headers,body:JSON.stringify({email:process.env.FOX_MANAGER_EMAIL,password:process.env.FOX_MANAGER_PASSWORD})});if(!r.ok)throw Error('Manager login returned '+r.status+' '+(await r.json()).error);
if((await r.json()).me.role!=='Manager')throw Error('Unexpected role');headers.Cookie=r.headers.get('set-cookie').split(';')[0];
if(!(await fetch(origin+'workspace',{headers})).ok)throw Error('Workspace unavailable');console.log('Live production manager login and workspace passed.');
})().catch(e=>{console.error(e.message);process.exitCode=1});}
