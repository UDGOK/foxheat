'use strict';
const google = require('./calendar-google');
const table = 'fox_calendar.connection';
const lockId = 971882101;
let pool;
function database() {
  if (!pool) pool = new (require('pg').Pool)({connectionString:process.env.DATABASE_URL,max:2,idleTimeoutMillis:10000,connectionTimeoutMillis:5000});
  return pool;
}
function configured() {
  return !!(process.env.GOOGLE_CALENDAR_CLIENT_ID && process.env.GOOGLE_CALENDAR_CLIENT_SECRET &&
    process.env.FOX_CALENDAR_OWNER_EMAIL && Buffer.from(process.env.FOX_CALENDAR_KEY || '', 'base64').length===32);
}
function failure(status,message) { return Object.assign(new Error(message),{status}); }
async function transaction(fn) {
  const db=await database().connect();
  try { await db.query('BEGIN'); const result=await fn(db); await db.query('COMMIT'); return result; }
  catch (err) { await db.query('ROLLBACK').catch(()=>{}); throw err; }
  finally { db.release(); }
}
async function status(allowed) {
  const {rows:[row]}=await database().query('SELECT refresh_token IS NOT NULL AS connected, last_sync, issue FROM '+table);
  return {...row,configured:configured(),canManage:allowed};
}
async function start(owner) {
  const state=google.random(), verifier=google.random();
  await database().query('UPDATE '+table+' SET owner_id=$1,state_hash=$2,verifier=$3,state_until=now()+interval \'10 minutes\'',
    [owner,google.digest(state),google.seal(verifier)]);
  return {url:google.authorize(state,verifier)};
}
async function finish(owner,body) {
  if (typeof body.state!=='string' || body.state.length>256 || typeof body.code!=='string' || !body.code || body.code.length>4096)
    throw failure(400,'Start the Google connection again.');
  const row=await transaction(async db=>{
    const {rows:[pending]}=await db.query('SELECT verifier FROM '+table+' WHERE owner_id=$1 AND state_hash=$2 AND state_until>now() FOR UPDATE',
      [owner,google.digest(body.state)]);
    if (!pending) throw failure(400,'The connection request expired. Start again from Schedule.');
    await db.query('UPDATE '+table+' SET state_hash=NULL,verifier=NULL,state_until=NULL');
    return pending;
  });
  const auth=await google.tokens({grant_type:'authorization_code',code:body.code,redirect_uri:google.redirect,code_verifier:google.unseal(row.verifier)});
  if (!auth.refresh_token || !auth.scope?.split(' ').includes(google.scope)) throw failure(400,'Google needs permission to manage the Fox Dispatch calendar. Connect again and approve calendar access.');
  const profile=await google.request('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+auth.access_token}});
  if (!profile.sub) throw failure(400,'Google could not confirm your account.');
  await transaction(async db=>{
    const {rows:[conn]}=await db.query('SELECT google_subject,refresh_token IS NOT NULL AS connected,owner_id FROM '+table+' FOR UPDATE');
    if (conn.owner_id!==owner) throw failure(409,'Connection changed. Start again.');
    if (conn.google_subject && conn.google_subject!==profile.sub) {
      if (conn.connected) throw failure(409,'Disconnect the existing Google account before switching calendars.');
      await db.query('DELETE FROM fox_calendar.events');
      await db.query('UPDATE '+table+' SET calendar_id=NULL,last_sync=NULL');
    }
    await db.query('UPDATE '+table+' SET refresh_token=$1,google_subject=$2,issue=NULL',[google.seal(auth.refresh_token),profile.sub]);
  });
}
async function disconnect() {
  await transaction(async db=>{
    await db.query('SELECT pg_advisory_xact_lock($1)',[lockId]);
    await db.query('UPDATE '+table+' SET refresh_token=NULL,owner_id=NULL,state_hash=NULL,verifier=NULL,state_until=NULL,issue=NULL');
  });
}
// Compare scheduling fields with the last confirmed Google write. Failed writes stay eligible for retry.
const visits = `
  WITH visits AS (
    SELECT j.record_key AS id,j.payload->>'day' AS day,j.payload->>'start' AS start,
      j.payload->>'duration' AS duration,j.payload->>'number' AS number,j.payload->>'title' AS title,
      s.payload->>'address' AS address,t.payload->>'name' AS tech_name,
      coalesce(j.payload->>'day','')<>'' AND coalesce(j.payload->>'start','')<>'' AND
        j.payload->>'status' NOT IN ('Cancelled','Requested') AS scheduled,
      e.fingerprint AS previous,e.event_id,e.generation
    FROM public.fox_field_records j
    LEFT JOIN public.fox_field_records s ON s.record_key=j.payload->>'site'
    LEFT JOIN public.fox_field_records t ON t.record_key=j.payload->>'tech'
    LEFT JOIN fox_calendar.events e ON e.job_id=j.record_key
    WHERE j.payload->>'kind'='job' AND (e.job_id IS NOT NULL OR j.payload->>'day'>=to_char(now() AT TIME ZONE 'America/Chicago','YYYY-MM-DD'))
  ), changes AS (
    SELECT *,md5(jsonb_build_array(scheduled,day,start,duration,number,title,address,tech_name)::text) AS fingerprint FROM visits
  )
  SELECT * FROM changes WHERE (scheduled OR event_id IS NOT NULL) AND fingerprint IS DISTINCT FROM previous
  ORDER BY (event_id IS NULL), day, id LIMIT 24`;
async function sync() {
  if (!configured()) return {state:'setup'};
  const until=Date.now()+30000;
  return transaction(async db=>{
    const {rows:[lock]}=await db.query('SELECT pg_try_advisory_xact_lock($1) AS acquired',[lockId]);
    if (!lock.acquired) return {state:'busy'};
    const {rows:[conn]}=await db.query(`SELECT c.* FROM ${table} c JOIN public.fox_field_records a ON a.record_key=c.owner_id
      WHERE c.refresh_token IS NOT NULL AND a.payload->>'active'='true' AND a.payload->>'role'='Manager'
      AND lower(a.payload->>'email')=lower($1) FOR UPDATE OF c`,[process.env.FOX_CALENDAR_OWNER_EMAIL]);
    if (!conn) return {state:'disconnected'};
    try {
      const {rows}=await db.query(visits);
      if (!rows.length && conn.calendar_id) {
        await db.query('UPDATE '+table+' SET last_sync=now(),issue=NULL'); return {state:'synced'};
      }
      const auth=await google.tokens({grant_type:'refresh_token',refresh_token:google.unseal(conn.refresh_token)});
      if (!conn.calendar_id) {
        const cal=await google.api(auth.access_token,'/calendars','POST',{summary:'Fox Dispatch',timeZone:google.zone});
        if (!cal.id) throw new Error('Calendar creation incomplete');
        conn.calendar_id=cal.id;
        await db.query('UPDATE '+table+' SET calendar_id=$1',[cal.id]);
      }
      let synced=0;
      let hadError=false;
      for (const visit of rows) {
        if (Date.now()>=until) break;
        try {
          const event=await google.syncEvent(auth.access_token,conn.calendar_id,visit);
          await db.query(`INSERT INTO fox_calendar.events(job_id,fingerprint,event_id,generation) VALUES ($1,$2,$3,$4)
            ON CONFLICT(job_id) DO UPDATE SET fingerprint=excluded.fingerprint,event_id=excluded.event_id,generation=excluded.generation`,
            [visit.id,visit.fingerprint,event.id,event.generation]);
          synced++;
        } catch (error) {
          if ([401,403,429].includes(error.http)) throw error;
          hadError=true;
        }
      }
      const more=synced<rows.length || rows.length===24;
      const issue=hadError?'Some visits are awaiting retry.':more?'More visits are waiting to sync.':null;
      await db.query('UPDATE '+table+' SET last_sync=now(),issue=$1',[issue]);
      return {state:more?'pending':'synced',synced};
    } catch (error) {
      const issue=error.reason==='invalid_grant'?'Google access expired. Reconnect your account.':
        error.http===403?'Google denied calendar access. Check Calendar API setup and permissions.':'Google Calendar is temporarily unavailable. Retry sync.';
      await db.query('UPDATE '+table+' SET issue=$1',[issue]);
      return {state:'attention'};
    }
  });
}
async function drain() {
  const deadline=Date.now()+48000;
  let result=await sync();
  while (['busy','pending'].includes(result.state) && Date.now()<deadline && result.synced!==0) {
    if (result.state==='busy') await new Promise(resolve=>setTimeout(resolve,1200));
    result=await sync();
  }
  return result;
}
module.exports={configured,status,start,finish,disconnect,sync,drain,failure};
