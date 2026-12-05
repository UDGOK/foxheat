'use strict';
const crypto=require('node:crypto');
const {fail}=require('./domain');
const TTL=10*60*1000, COOLDOWN=60000, WINDOW=30*60*1000;
function digest(secret,challenge,code){
  return crypto.createHmac('sha256',secret).update(challenge+':'+code).digest('hex');
}
function issue(account,secret,{resend=false,now=Date.now()}={}){
  const prev=account.challenge;
  if(prev&&prev.expires>now&&prev.sent+COOLDOWN>now){
    if(resend)fail('Wait a minute before requesting another code.',429);
    return {challenge:prev.key,expires:prev.expires};
  }
  const recent=(account.codeSends||[]).filter(t=>t>now-WINDOW);
  if(recent.length>=5)fail('Too many codes requested. Try again in 30 minutes.',429);
  const challenge=account.id+'.'+crypto.randomBytes(24).toString('base64url');
  const code=String(crypto.randomInt(0,1000000)).padStart(6,'0');
  account.challenge={key:challenge,digest:digest(secret,challenge,code),expires:now+TTL,sent:now,tries:0};
  account.codeSends=[...recent,now];
  return {challenge,expires:now+TTL,delivery:{to:account.email,code,id:challenge}};
}
function canActivate(a){
  return !!(a?.active&&a.needsActivation&&['Client','Manager'].includes(a.role));
}
function resolve(account,key,now=Date.now()){
  if(!account?.active||(account.role!=='Client'&&!canActivate(account))||account.emailVerifiedAt||!account.challenge||account.challenge.key!==key||account.challenge.expires<=now)
    fail('This verification request expired. Sign in to request a new code.',401);
}
function verify(account,key,code,secret,now=Date.now()){
  resolve(account,key,now);
  const expected=Buffer.from(account.challenge.digest,'hex');
  const actual=Buffer.from(digest(secret,key,String(code||'')),'hex');
  if(!/^[0-9]{6}$/.test(String(code))||!crypto.timingSafeEqual(actual,expected)){
    if(++account.challenge.tries>=5)delete account.challenge;
    return false;
  }
  account.emailVerifiedAt=new Date(now).toISOString();delete account.challenge;delete account.codeSends;account.version++;
  return true;
}
async function deliver(env,{to,code,id}){
  if(!env.RESEND_API_KEY||!env.FOX_EMAIL_FROM)fail('Email delivery is not configured. Contact Fox dispatch.',503);
  let response;
  try{
    response=await fetch('https://api.resend.com/emails',{method:'POST',signal:AbortSignal.timeout(12000),
      headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'fox-verify/'+id},
      body:JSON.stringify({from:env.FOX_EMAIL_FROM,to:[to],subject:'Your Fox Heat & Air verification code',
        text:'Your Fox Heat & Air sign-in code is '+code+'. It expires in 10 minutes. If you did not request this code, you can ignore this email.'})});
  }catch{fail('Fox could not send the code. Try again or contact dispatch.',503);}
  if(!response.ok)fail('Fox could not send the code. Try again or contact dispatch.',503);
}
module.exports={canActivate,issue,resolve,verify,deliver};

