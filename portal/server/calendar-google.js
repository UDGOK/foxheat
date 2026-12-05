'use strict';
const crypto = require('node:crypto');

const scope = 'https://www.googleapis.com/auth/calendar.app.created';
const redirect = 'https://www.okheatair.com/calendar-callback.html';
const tokenUrl = 'https://oauth2.googleapis.com/token';
const zone = 'America/Chicago';
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const random = () => crypto.randomBytes(32).toString('base64url');
function key() {
  const k = Buffer.from(process.env.FOX_CALENDAR_KEY || '', 'base64');
  if (k.length !== 32) throw new Error('Calendar key unavailable');
  return k;
}
function seal(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  return Buffer.concat([iv, cipher.update(value, 'utf8'), cipher.final(), cipher.getAuthTag()]).toString('base64url');
}
function unseal(value) {
  const b = Buffer.from(value, 'base64url');
  const cipher = crypto.createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
  cipher.setAuthTag(b.subarray(-16));
  return Buffer.concat([cipher.update(b.subarray(12, -16)), cipher.final()]).toString('utf8');
}
function authorize(state, verifier) {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({client_id:process.env.GOOGLE_CALENDAR_CLIENT_ID, redirect_uri:redirect,
    response_type:'code', scope:'openid ' + scope, access_type:'offline', prompt:'consent select_account',
    code_challenge_method:'S256', code_challenge:crypto.createHash('sha256').update(verifier).digest('base64url'), state});
  return url.href;
}
async function request(url, opts) {
  const response = await fetch(url, {...opts, redirect:'error', signal:AbortSignal.timeout(6500)});
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const problem = new Error('Google Calendar request failed');
    problem.http = response.status;
    problem.reason = typeof data.error === 'string' ? data.error : data.error?.errors?.[0]?.reason;
    throw problem;
  }
  return data;
}
function tokens(fields) {
  return request(tokenUrl, {method:'POST',body:new URLSearchParams({...fields,
    client_id:process.env.GOOGLE_CALENDAR_CLIENT_ID,client_secret:process.env.GOOGLE_CALENDAR_CLIENT_SECRET})});
}
function api(token, path, method='GET', body) {
  return request('https://www.googleapis.com/calendar/v3' + path, {method,
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body && JSON.stringify(body)});
}
function eventBody(visit) {
  const wall = visit.day+'T'+visit.start+':00';
  // Resolve Central wall time first, then add elapsed minutes across DST boundaries.
  const wallMs=Date.parse(wall+'Z');
  const offsetAt=ms=>Number(new Intl.DateTimeFormat('en-US',{timeZone:zone,timeZoneName:'shortOffset'})
    .formatToParts(ms).find(part=>part.type==='timeZoneName').value.slice(3));
  const offsets=[offsetAt(wallMs-86400000),offsetAt(wallMs+86400000)];
  const candidates=offsets.map(offset=>wallMs-offset*3600000);
  const start=candidates.find(ms=>ms+offsetAt(ms)*3600000===wallMs) ?? Math.max(...candidates);
  const end=start+Number(visit.duration)*60000;
  const link = 'https://www.okheatair.com/desk.html?entry=owner&workOrder='+encodeURIComponent(visit.id);
  return {summary:'WO-'+visit.number+' · '+visit.title, location:visit.address || '',
    description:'Technician: '+(visit.tech_name || 'Unassigned')+'\nWork order: '+link,
    source:{title:'Fox service desk',url:link},start:{dateTime:new Date(start).toISOString(),timeZone:zone},end:{dateTime:new Date(end).toISOString(),timeZone:zone},
    extendedProperties:{private:{foxWorkOrder:visit.id}}};
}
async function syncEvent(token, calendar, visit, apiCall=api) {
  const collection = '/calendars/'+encodeURIComponent(calendar)+'/events';
  let generation = visit.generation || 0;
  if (!visit.scheduled) {
    if (visit.event_id) {
      try { await apiCall(token,collection+'/'+visit.event_id,'DELETE'); }
      catch (err) { if (![404,410].includes(err.http)) throw err; }
    }
    return {id:null,generation:generation+(visit.event_id ? 1 : 0)};
  }
  const body = eventBody(visit);
  if (visit.event_id) {
    try { await apiCall(token,collection+'/'+visit.event_id,'PATCH',body); return {id:visit.event_id,generation}; }
    catch (err) { if (![404,410].includes(err.http)) throw err; generation++; }
  }
  for (let i=0;i<3;i++,generation++) {
    const id = digest(calendar+'/'+visit.id+'/'+generation);
    try { await apiCall(token,collection,'POST',{...body,id}); }
    catch (err) {
      if (err.http !== 409) throw err;
      const prior = await apiCall(token,collection+'/'+id).catch(e => {
        if ([404,410].includes(e.http)) return {status:'cancelled'};
        throw e;
      });
      if (prior.status === 'cancelled') continue;
      if (prior.extendedProperties?.private?.foxWorkOrder !== visit.id) throw err;
      await apiCall(token,collection+'/'+id,'PATCH',body);
    }
    return {id,generation};
  }
  throw new Error('Event identity unavailable');
}
module.exports = {scope,redirect,zone,digest,random,seal,unseal,authorize,tokens,request,api,eventBody,syncEvent};
