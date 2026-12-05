'use strict';
// Integration test for the configured provider. Creates a private, disposable QA inbox on Mail.tm.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {setTimeout:sleep}=require('node:timers/promises');
if(fs.existsSync('.env'))process.loadEnvFile('.env');
async function mail(path,body,token,method=body?'POST':'GET'){
  const r=await fetch('https://api.mail.tm'+path,{method,headers:{Accept:'application/ld+json','Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('QA inbox '+path.split('/')[1]+' returned '+r.status);
  return r.status===204?{}:r.json();
}
async function main(){
  const domains=(await mail('/domains'))['hydra:member'];const domain=domains.find(d=>d.isActive)?.domain;assert.ok(domain,'No test inbox domain available.');
  const creds={address:'fox-qa-'+crypto.randomUUID()+'@'+domain,password:crypto.randomUUID()+crypto.randomUUID()};
  const mailbox=await mail('/accounts',creds),access=await mail('/token',creds);
  try{
    const origin=process.env.TEST_ORIGIN||'http://127.0.0.1:4173';
    async function api(path,body,cookie=''){
      const r=await fetch(origin+'/api/fox/'+path,{method:'POST',headers:{'X-Fox-Portal':'service-desk','Content-Type':'application/json',cookie},body:JSON.stringify(body)});
      const d=await r.json();if(!r.ok)throw Error('Portal '+path+' returned '+r.status+' '+(d.error||''));
      return {body:d,cookie:r.headers.get('set-cookie')?.split(';')[0]};
    }
    const mgr=await api('login',{email:process.env.FOX_MANAGER_EMAIL,password:process.env.FOX_MANAGER_PASSWORD});
    await api('command',{action:'account',data:{name:'Synthetic inbox QA',email:creds.address,role:'Client'}},mgr.cookie);
    const step=await api('activate',{email:creds.address});assert.ok(step.body.verificationRequired);assert.ok(!step.cookie);
    let code='';
    for(let i=0;i<28&&!code;i++){
      await sleep(4000);
      const messages=(await mail('/messages',null,access.token))['hydra:member'];
      for(const m of messages){
        const full=await mail('/messages/'+m.id,null,access.token);
        code=(full.subject+' '+full.text).match(/\b\d{6}\b/)?.[0];if(code)break;
      }
    }
    assert.ok(code,'No verification code arrived in the test mailbox within 112 seconds.');
    const pass=crypto.randomUUID()+crypto.randomUUID();const signed=await api('verify',{challenge:step.body.challenge,code,newPassword:pass});
    assert.ok(signed.cookie);assert.equal(signed.body.me.role,'Client');assert.ok(signed.body.me.verified);
    assert.ok((await api('login',{email:creds.address,password:pass})).cookie);
    console.log('PASS · actual provider delivery to a private synthetic inbox, OTP redemption, password activation, and repeat sign-in.');
  }finally{await mail('/accounts/'+mailbox.id,null,access.token,'DELETE');}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});

