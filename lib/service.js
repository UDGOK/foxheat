const crypto = require('node:crypto');
const scrypt = require('node:util').promisify(crypto.scrypt);
const {execute, visible, generate, account, fail} = require('./domain');
const {strapiStore}=require('./store');
const services=new WeakMap();
const lifetime=12*3600;
const wait=new Map();
async function hash(password) {
  if(typeof password!=='string'||password.length<12||password.length>128) fail('Use a password of 12 to 128 characters.');
  const salt=crypto.randomBytes(16).toString('hex');
  return salt+':'+(await scrypt(password,salt,64)).toString('hex');
}
async function matches(password, stored) {
  if(typeof password!=='string'||password.length>128)return false;
  const [salt,digest]=stored.split(':');
  return crypto.timingSafeEqual(await scrypt(password,salt,64),Buffer.from(digest,'hex'));
}
function sign(payload, secret) {return crypto.createHmac('sha256',secret).update(payload).digest('base64url');}
function token(a,secret) {
  const p=Buffer.from(JSON.stringify([a.id,a.sessionVersion,Date.now()+lifetime*1000])).toString('base64url');
  return p+'.'+sign(p,secret);
}
function identify(rows,cookies,secret) {
  const raw=(cookies||'').match(/(?:^|;\s*)fox_session=([^;]+)/)?.[1]||'';
  const [p,s]=raw.split('.'), expected=sign(p,secret);
  if(!s||!/^[A-Za-z0-9_-]{43}$/.test(s)||!crypto.timingSafeEqual(Buffer.from(s,'utf8'),Buffer.from(expected)))fail('Please sign in.',401);
  const [id,v,expiry]=JSON.parse(Buffer.from(p,'base64url'));
  const a=rows.find(x=>x.id===id&&x.kind==='account'&&x.active&&x.sessionVersion===v);
  if(!a||Date.now()>expiry)fail('Please sign in.',401);return a;
}
function throttle(ip) {
  const now=Date.now();
  if(wait.size>3000)for(const [key,val] of wait)if(val.expires<now)wait.delete(key);
  let r=wait.get(ip);if(!r||r.expires<now){r={n:0,expires:now+600000};wait.set(ip,r);}
  if(++r.n>70)fail('Too many attempts. Try again in ten minutes.',429);
}
function createService(store,env) {
  const secret=env.FOX_SESSION_SECRET;
  if(!secret||secret.length<32)throw new Error('Set FOX_SESSION_SECRET to at least 32 random characters.');
  const cookies=(value,age)=>'fox_session='+value+'; Path=/api/fox; HttpOnly; SameSite=Strict; Max-Age='+age+(env.NODE_ENV==='production'?'; Secure':'');
  return {
    async init() {
      await store.open();
      await store.transaction(async rows=>{
        if(rows.some(r=>r.kind==='account'&&r.role==='Manager'))return;
        account(rows,{role:'Manager',name:env.FOX_MANAGER_NAME||'Fox dispatch',email:env.FOX_MANAGER_EMAIL,passwordHash:await hash(env.FOX_MANAGER_PASSWORD)});
      });
    },
    maintenance:()=>store.transaction(rows=>generate(rows)),
    async handle(action, req) {
      try {
        if(req.intent!=='service-desk')fail('Open the Fox service portal.',403);
        if(action==='login')throttle(req.ip||'unknown');
        return await store.transaction(async rows=>{
          const body=req.body||{};
          if(action==='login') {
            const email=String(body.email||'').trim().toLowerCase();
            const a=rows.find(x=>x.kind==='account'&&x.email===email);
            if(a?.lockedUntil>Date.now())return {status:429,body:{error:'Too many attempts. Try again in ten minutes.'}};
            const valid=await matches(body.password,a?.passwordHash||'ffffffffffffffffffffffffffffffff:'+ '00'.repeat(64));
            if(!a?.active||!valid) {
              if(a){a.failed=(a.failed||0)+1;if(a.failed>=10){a.failed=0;a.lockedUntil=Date.now()+600000;}}
              return {status:401,body:{error:'Check your email and password.'}};
            }
            a.failed=0;a.lockedUntil=0;return {status:200,cookie:cookies(token(a,secret),lifetime),body:visible(rows,a)};
          }
          const actor=identify(rows,req.cookie,secret);
          if(action==='logout'){actor.sessionVersion++;return {status:200,cookie:cookies('',0),body:{ok:true}};}
          if(action==='command'){
            const data={...body.data};delete data.passwordHash;
            if(body.action==='account'){
              if(actor.role!=='Manager')fail('Manager access required.',403);
              if(data.password)data.passwordHash=await hash(data.password);delete data.password;
            }
            if(body.action==='password'){
              if(!await matches(data.oldPassword,actor.passwordHash))fail('Current password is incorrect.',403);
              actor.passwordHash=await hash(data.password);actor.sessionVersion++;actor.version++;
              return {status:200,cookie:cookies(token(actor,secret),lifetime),body:visible(rows,actor)};
            }
            execute(rows,actor,body.action,data);
          } else if(action!=='workspace')fail('Route unavailable.',404);
          return {status:200,body:visible(rows,actor)};
        });
      } catch(err) {
        if(!err.status)console.error('Fox portal error',err.name,err.message);
        return {status:err.status||500,body:{error:err.status?err.message:'Unable to complete the request.'}};
      }
    }
  };
}
function instance(strapi){if(!services.has(strapi))services.set(strapi,createService(strapiStore(strapi),process.env));return services.get(strapi);}
module.exports={createService,hash,initialize:s=>instance(s).init(),maintenance:s=>instance(s).maintenance(),handle:(s,...args)=>instance(s).handle(...args)};

