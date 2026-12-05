const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const crypto=require('node:crypto');
const {Client}=require('pg');
const g=require('../portal/server/calendar-google');
const store=require('../portal/server/calendar-store');
async function run(){
  const db=new Client({connectionString:process.env.DATABASE_URL});
  await db.connect();
  try {
    assert.equal((await db.query('SELECT current_database() AS name')).rows[0].name,'fox_calendar_ci');
    await db.query(readFileSync('db/dispatch-calendar.sql','utf8'));
    await db.query('CREATE TABLE public.fox_field_records(record_key text PRIMARY KEY,payload jsonb NOT NULL)');
    Object.assign(process.env,{GOOGLE_CALENDAR_CLIENT_ID:'ci',GOOGLE_CALENDAR_CLIENT_SECRET:'test',
      FOX_CALENDAR_OWNER_EMAIL:'owner@example.test',FOX_CALENDAR_KEY:crypto.randomBytes(32).toString('base64')});
    async function put(key,value){await db.query('INSERT INTO public.fox_field_records VALUES($1,$2) ON CONFLICT(record_key) DO UPDATE SET payload=excluded.payload',[key,value]);}
    await put('owner',{kind:'account',role:'Manager',active:true,email:'owner@example.test'});
    await put('site',{kind:'site',address:'QA address'});
    const job={kind:'job',day:'2099-03-10',start:'09:00',duration:60,title:'QA visit',site:'site',status:'Scheduled',number:1001};
    await put('job',job);
    const writes=[];
    g.tokens=async()=>({access_token:'test',refresh_token:'test-refresh',scope:'openid '+g.scope});
    g.request=async()=>({sub:'google-owner'});
    g.api=async()=>({id:'ci-calendar'});
    const original=g.syncEvent;
    g.syncEvent=(token,cal,row)=>original(token,cal,row,async(_,path,method)=>{writes.push([method,path]);return {};});
    const state=new URL((await store.start('owner')).url).searchParams.get('state');
    await assert.rejects(store.finish('other-owner',{state,code:'ci'}));
    await store.finish('owner',{state,code:'ci'});await assert.rejects(store.finish('owner',{state,code:'ci'}));
    await store.sync();await store.sync();assert.deepEqual(writes.map(x=>x[0]),['POST']);
    await put('job',{...job,start:'11:00'});await store.sync();
    await put('job',{...job,status:'Cancelled'});await store.sync();
    assert.equal(writes[1][1],writes[2][1]);assert.deepEqual(writes.map(x=>x[0]),['POST','PATCH','DELETE']);
    await store.disconnect();assert.equal((await store.status(true)).connected,false);
    assert.equal((await store.sync()).state,'disconnected');console.log('PASS calendar database lifecycle and single-use owner authorization');
  } finally {await db.end();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
