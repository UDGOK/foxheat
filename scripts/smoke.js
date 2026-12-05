const assert=require('node:assert/strict');
if(require('node:fs').existsSync('.env'))process.loadEnvFile('.env');
const origin=process.env.TEST_ORIGIN||'http://127.0.0.1:1337';
async function main(){
  let ready=false;
  for(let n=0;n<120;n++){try{const r=await fetch(origin+'/api/fox/workspace',{headers:{'X-Fox-Portal':'service-desk'}});if(r.status===401){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,1000));}
  assert.ok(ready,'Strapi portal route did not become ready.');
  async function request(route,body,cookie){
    const r=await fetch(origin+'/api/fox/'+route,{method:body?'POST':'GET',headers:{'X-Fox-Portal':'service-desk','Content-Type':'application/json',Cookie:cookie||''},body:body?JSON.stringify(body):undefined});
    const payload=await r.json();assert.ok([200,202].includes(r.status),JSON.stringify(payload));return {payload,cookie:r.headers.get('set-cookie')?.split(';')[0]};
  }
  const {cookie}=await request('login',{email:process.env.FOX_MANAGER_EMAIL,password:process.env.FOX_MANAGER_PASSWORD});
  const suffix=Date.now()+'@example.test';
  const {payload:directory}=await request('command',{action:'account',data:{role:'Client',name:'CI customer',email:'customer'+suffix,password:'One-time-Test-'+suffix}},cookie);
  const client=directory.people.find(p=>p.email==='customer'+suffix);
  const {payload:properties}=await request('command',{action:'site',data:{client:client.id,name:'CI property',address:'Example test address'}},cookie);
  const step=await request('login',{email:client.email,password:'One-time-Test-'+suffix});assert.ok(step.payload.verificationRequired);assert.ok(!step.cookie);
  const captured=JSON.parse(require('node:fs').readFileSync(process.env.FOX_TEST_INBOX,'utf8'));assert.equal(captured.to,client.email);
  const {cookie:clientCookie}=await request('verify',{challenge:step.payload.challenge,code:captured.code});
  const {payload}=await request('command',{action:'job',data:{site:properties.sites.find(s=>s.client===client.id).id,title:'CI inspection',priority:'Routine',category:'Inspection'}},clientCookie);
  assert.equal(payload.jobs.length,1);assert.equal(payload.jobs[0].client,client.id);assert.equal(payload.me.role,'Client');
  await request('logout',{},clientCookie);console.log('Live sign-in, client provisioning, property creation, scoped work request and logout passed.');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});

