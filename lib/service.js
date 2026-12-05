const crypto = require('node:crypto');
const scrypt = require('node:util').promisify(crypto.scrypt);
const {execute, visible, generate, account, fail} = require('./domain');
const {strapiStore}=require('./store');
const services=new WeakMap();
const lifetime=12*3600;
const wait=new Map();
const otp=require('./verification');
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
function claims(cookies,secret) {
  const raw=(cookies||'').match(/(?:^|;\s*)fox_session=([^;]+)/)?.[1]||'';
  const [p,s]=raw.split('.'), expected=sign(p,secret);
  if(!s||!/^[A-Za-z0-9_-]{43}$/.test(s)||!crypto.timingSafeEqual(Buffer.from(s,'utf8'),Buffer.from(expected)))fail('Please sign in.',401);
  const [id,v,expiry]=JSON.parse(Buffer.from(p,'base64url'));
  if(Date.now()>expiry)fail('Please sign in.',401);return {id,v};
}
function identify(rows,{id,v}) {
  const a=rows.find(x=>x.id===id&&x.kind==='account'&&x.active&&x.sessionVersion===v);
  if(!a||a.needsActivation||(a.role==='Client'&&!a.emailVerifiedAt))fail('Please sign in.',401);return a;
}
function throttle(ip) {
  const now=Date.now();
  if(wait.size>3000)for(const [key,val] of wait)if(val.expires<now)wait.delete(key);
  let r=wait.get(ip);if(!r||r.expires<now){r={n:0,expires:now+600000};wait.set(ip,r);}
  if(++r.n>70)fail('Too many attempts. Try again in ten minutes.',429);
}
function createService(store,env,options={}) {
  const secret=env.FOX_SESSION_SECRET;
  if(!secret||secret.length<32)throw new Error('Set FOX_SESSION_SECRET to at least 32 random characters.');
  const cookies=(value,age)=>'fox_session='+value+'; Path=/api/fox; HttpOnly; SameSite=Strict; Max-Age='+age+(env.NODE_ENV==='production'?'; Secure':'');
  const lookup=(field,value)=>store.lookup?store.lookup(field,value):store.transaction(rows=>rows.find(r=>r.kind==='account'&&r[field]===value));
  const snapshot=async claim=>{
    const rows=store.snapshot?await store.snapshot(claim.id):await store.transaction(rows=>rows);
    const a=identify(rows,claim);return visible(rows,a);
  };
  const signed=async a=>({status:200,cookie:cookies(token(a,secret),lifetime),body:await snapshot({id:a.id,v:a.sessionVersion})});
  const mutate=(id,fn)=>store.transaction(rows=>fn(rows.find(r=>r.id===id&&r.kind==='account')),{only:id});
  const external=!!env.FOX_NEON_AUTH_URL&&!env.RESEND_API_KEY;
  async function neon(path,body){
    const url=env.FOX_NEON_AUTH_URL.replace(/\/$/,'')+path;
    let r;try{r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Origin:env.FOX_PORTAL_ORIGIN||new URL(url).origin},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});}
    catch{fail('The email verification service is unavailable. Try again.',503);}
    const out=await r.json().catch(()=>({}));return {ok:r.ok,body:out};
  }
  async function challengeResponse(account,challenge){
    if(challenge.delivery){
      try{
        if(external){const r=await neon('/email-otp/send-verification-otp',{email:account.email,type:'sign-in'});if(!r.ok)fail('Email delivery is unavailable. Try again or contact dispatch.',503);}
        else await (options.sendCode||((mail)=>otp.deliver(env,mail)))(challenge.delivery);
      }catch(err){
        await mutate(account.id,a=>{if(a?.challenge?.key===challenge.challenge)delete a.challenge;});throw err;
      }
    }
    return {status:202,body:{verificationRequired:true,activate:!!account.needsActivation,challenge:challenge.challenge,email:account.email,expires:challenge.expires}};
  }
  async function login(body){
    const email=String(body.email||'').trim().toLowerCase(),candidate=await lookup('email',email);
    if(candidate?.lockedUntil>Date.now())fail('Too many attempts. Try again in ten minutes.',429);
    const valid=await matches(body.password,candidate?.passwordHash||'ffffffffffffffffffffffffffffffff:'+'00'.repeat(64));
    if(!candidate)fail('Check your email and password.',401);
    const response=await mutate(candidate.id,a=>{
      if(!a?.active||a.email!==email||a.passwordHash!==candidate.passwordHash)return {bad:true};
      if(a.lockedUntil>Date.now())fail('Too many attempts. Try again in ten minutes.',429);
      if(a.role==='Manager'&&a.needsActivation)return {bad:true};
      if(!valid){a.failed=(a.failed||0)+1;if(a.failed>=10){a.failed=0;a.lockedUntil=Date.now()+600000;}return {bad:true};}
      a.failed=0;a.lockedUntil=0;
      if(a.role==='Client'&&!a.emailVerifiedAt)return {a,challenge:otp.issue(a,secret)};
      return {a};
    });
    if(response.bad)fail('Check your email and password.',401);
    return response.challenge?challengeResponse(response.a,response.challenge):signed(response.a);
  }
  async function activation(body){
    const email=String(body.email||'').trim().toLowerCase(),a=await lookup('email',email);
    if(!otp.canActivate(a)){
      return {status:202,body:{verificationRequired:true,activate:true,email,challenge:crypto.randomUUID()+'.'+crypto.randomBytes(24).toString('base64url'),expires:Date.now()+600000}};
    }
    const issued=await mutate(a.id,current=>{if(!otp.canActivate(current)||current.email!==email)fail('Request a new activation.',400);return otp.issue(current,secret);});
    return challengeResponse(a,issued);
  }
  async function verification(action,body){
    const key=typeof body.challenge==='string'?body.challenge:'';
    if(!/^[a-f0-9-]{36}\.[A-Za-z0-9_-]{32}$/.test(key))fail('Sign in again to request a code.',401);
    const id=key.split('.')[0];
    if(action==='resend'){
      const result=await mutate(id,a=>{otp.resolve(a,key);return {a,challenge:otp.issue(a,secret,{resend:true})};});
      return challengeResponse(result.a,result.challenge);
    }
    const pending=await lookup('id',id);otp.resolve(pending,key);
    const activationHash=pending.needsActivation?await hash(body.newPassword):null;
    let providerOk=false;
    if(external&&/^[0-9]{6}$/.test(String(body.code))){
      const r=await neon('/sign-in/email-otp',{email:pending.email,otp:String(body.code)});
      providerOk=r.ok&&r.body.user?.email?.toLowerCase()===pending.email&&r.body.user?.emailVerified===true;
    }
    const account=await mutate(id,a=>{
      otp.resolve(a,key);
      if(external){
        if(!providerOk){if(++a.challenge.tries>=5)delete a.challenge;return null;}
        a.emailVerifiedAt=new Date().toISOString();delete a.challenge;delete a.codeSends;a.version++;
      }else if(!otp.verify(a,key,body.code,secret))return null;
      if(a.needsActivation){if(!activationHash)fail('Enter your new password.');a.passwordHash=activationHash;a.needsActivation=false;a.sessionVersion++;}
      return a;
    });
    if(!account)fail('Incorrect code. Check the latest email or sign in again.',400);
    return signed(account);
  }
  async function field(id,resolveActor,body){
    const ops=require('./field-operations'),cmd=body.operation||'view',p={...(body.data||{})};
    delete p.photoId;
    if(cmd==='work-media'){
      const media=require('./work-media'),scope=media.scope(id,p);
      const perform=rows=>media.run(rows,resolveActor(rows),p);
      const read=['list','read'].includes(p.action)&&store.readMedia;
      return {status:200,body:read?perform(await store.readMedia(scope)):await store.transaction(perform,scope)};
    }
    if(cmd==='delete-property'){
      if(typeof p.site!=='string'||!p.site||p.site.length>120)fail('Choose a property.');
      const scope={action:'delete-property',actor:id,site:p.site,receipt:'field-'+id+'-'+p.requestId};
      return {status:200,body:await store.transaction(rows=>require('./property-email').deleteProperty(rows,resolveActor(rows),p),scope)};
    }
    if(cmd==='customer-pricing'){
      const scope={action:'pricing',actor:id,client:p.client,job:p.bill?.job,bill:p.bill?.id,receipt:'field-'+id+'-'+p.requestId};
      return {status:200,body:await store.transaction(rows=>require('./customer-pricing').run(rows,resolveActor(rows),p),scope)};
    }
    if(cmd==='customer-properties'){
      const properties=require('./property-email'),items=properties.batchItems(p);
      const scope={action:'link-property-email',actor:id,emailKey:String(p.email||'').trim().toLowerCase(),sources:items.map(i=>i.source).filter(Boolean),receipt:'field-'+id+'-'+p.requestId};
      return {status:200,body:await store.transaction(rows=>properties.assignProperties(rows,resolveActor(rows),p,items,hash),scope)};
    }
    if(cmd==='link-property-email'){
      return {status:200,body:await store.transaction(rows=>
        require('./property-email').link(rows,resolveActor(rows),p,hash),
        {action:'link-property-email',actor:id,emailKey:String(p.email||'').trim().toLowerCase(),source:p.source,receipt:'field-'+id+'-'+p.requestId})};
    }
    if(['view','alerts','photo','signature','route-preview'].includes(cmd)){
      const read=rows=>ops.run(rows,resolveActor(rows),cmd,p);
      let result=store.fieldView?read(await store.fieldView(id)):await store.transaction(read);
      if(cmd==='photo')result={image:result.photoId&&(store.photo?await store.photo(result.photoId):await store.transaction(rows=>rows.find(r=>r.id===result.photoId&&r.kind==='photoData')?.image))};
      if(cmd==='route-preview')result={...result,checksum:crypto.createHash('sha256').update(JSON.stringify(result)).digest('hex')};
      return {status:200,body:result};
    }
    const receipt='field-'+id+'-'+p.requestId;
    const result=await store.transaction(rows=>{
      const actor=resolveActor(rows);
      if(rows.some(r=>r.id===receipt))return {ok:true};
      if(cmd==='repair'&&p.image){
        if(typeof p.image!=='string'||p.image.length>320000||!/^\/9j\/[A-Za-z0-9+/=]+$/.test(p.image))fail('Choose a smaller JPEG repair photo.');
        p.photoId=crypto.randomUUID();
        rows.push({kind:'photoData',id:p.photoId,image:p.image});
      }
      const saved=ops.run(rows,actor,cmd,p);
      if(cmd==='agreement'||cmd==='renew')ops.automate(rows);
      return saved;
    },{action:'field',receipt});
    return {status:200,body:result};
  }
  return {
    // Called only after Vercel verifies the request's cookie with the configured Strapi origin.
    fieldForVerifiedAccount(principal,body){
      return field(principal.id,rows=>{
        const a=rows.find(r=>r.id===principal.id&&r.kind==='account');
        if(!a?.active||a.needsActivation||a.role!==principal.role||a.email!==principal.email||
           (a.role==='Client'&&!a.emailVerifiedAt))fail('Please sign in.',401);
        return a;
      },body);
    },
    async init(){
      await store.open();if(store.hasManager&&await store.hasManager())return;
      await store.transaction(async rows=>{
        if(rows.some(r=>r.kind==='account'&&r.role==='Manager'))return;
        account(rows,{role:'Manager',name:env.FOX_MANAGER_NAME||'Fox dispatch',email:env.FOX_MANAGER_EMAIL,passwordHash:await hash(env.FOX_MANAGER_PASSWORD)});
      });
    },
    async maintenance(){
      await store.transaction(rows=>generate(rows),{action:'generate'});
      await store.transaction(rows=>require('./field-operations').automate(rows),{action:'agreements'});
    },
    async handle(action,req){
      try{
        if(req.intent!=='service-desk')fail('Open the Fox service portal.',403);
        const body=req.body||{};
        if(action==='contact')return await require('./contact').receive(store,body,req.ip,secret);
        if(['login','verify','resend','activate'].includes(action)){
          throttle(req.ip||'unknown');return await (action==='login'?login(body):action==='activate'?activation(body):verification(action,body));
        }
        const claim=claims(req.cookie,secret);
        if(action==='field')return await field(claim.id,rows=>identify(rows,claim),body);
        if(action==='identity'){
          const person=await lookup('id',claim.id);
          const actor=identify(person?[person]:[],claim);
          return {status:200,body:{id:actor.id,email:actor.email,role:actor.role}};
        }
        if(action==='workspace')return {status:200,body:await snapshot(claim)};
        if(action==='logout'){
          await mutate(claim.id,a=>{identify([a].filter(Boolean),claim);a.sessionVersion++;});
          return {status:200,cookie:cookies('',0),body:{ok:true}};
        }
        if(action!=='command')fail('Route unavailable.',404);
        const actionName=body.action,data={...body.data};delete data.passwordHash;
        const initial=await lookup('id',claim.id);identify([initial].filter(Boolean),claim);
        if(actionName==='account'){
          if(initial.role!=='Manager')fail('Manager access required.',403);
          delete data.activateOnly;
          if(!data.id&&data.role==='Client'&&!data.password){data.activateOnly=true;data.passwordHash=await hash(crypto.randomBytes(32).toString('base64url'));}
          else if(data.password)data.passwordHash=await hash(data.password);delete data.password;
        }
        if(actionName==='password'){
          if(!await matches(data.oldPassword,initial.passwordHash))fail('Current password is incorrect.',403);
          const newHash=await hash(data.password);
          const updated=await mutate(claim.id,a=>{identify([a],claim);a.passwordHash=newHash;a.sessionVersion++;a.version++;return a;});
          return await signed(updated);
        }
        await store.transaction(rows=>{const actor=identify(rows,claim);execute(rows,actor,actionName,data);},{actor:claim.id,action:actionName,p:data});
        return {status:200,body:await snapshot(claim)};
      }catch(err){
        if(!err.status)console.error('Fox portal error',err.name,err.message);
        return {status:err.status||500,body:{error:err.status?err.message:'Unable to complete the request.'}};
      }
    }
  };
}


function instance(strapi){if(!services.has(strapi))services.set(strapi,createService(strapiStore(strapi),process.env));return services.get(strapi);}
module.exports={createService,hash,initialize:s=>instance(s).init(),maintenance:s=>instance(s).maintenance(),handle:(s,...args)=>instance(s).handle(...args)};

