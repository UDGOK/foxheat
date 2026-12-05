const test=require('node:test');
const assert=require('node:assert/strict');
const g=require('../portal/server/calendar-google');
const visit={id:'fox-test-job',number:1024,title:'Cooling repair',address:'Example property',tech_name:'Test crew',
  day:'2026-12-07',start:'09:15',duration:90,scheduled:true};
test('calendar events use Central time, elapsed duration and authenticated work order links',()=>{
  const event=g.eventBody(visit);
  assert.equal(event.start.dateTime,'2026-12-07T15:15:00.000Z');
  assert.equal(event.end.dateTime,'2026-12-07T16:45:00.000Z');
  assert.equal(event.start.timeZone,'America/Chicago');
  assert.equal(event.location,visit.address);
  assert.match(event.description,/Test crew/);
  assert.match(event.source.url,/entry=owner&workOrder=fox-test-job$/);
  assert.equal(g.eventBody({...visit,day:'2026-03-08',start:'01:30',duration:120}).end.dateTime,'2026-03-08T09:30:00.000Z');
  assert.equal(g.eventBody({...visit,day:'2026-11-01',start:'01:15'}).start.dateTime,'2026-11-01T06:15:00.000Z');
});
test('reschedule edits the same event; repeated cancellation is safe; rebooking gets a fresh ID',async()=>{
  const calls=[];
  const fake=async (_,path,method,body)=>{calls.push({path,method,body});return {};};
  const first=await g.syncEvent('token','owned@example.test',visit,fake);
  const moved=await g.syncEvent('token','owned@example.test',{...visit,start:'10:00',event_id:first.id},fake);
  assert.deepEqual(first,moved);assert.equal(calls[1].method,'PATCH');
  const cancelled=await g.syncEvent('token','owned@example.test',{...visit,event_id:first.id,scheduled:false},fake);
  assert.equal(calls[2].method,'DELETE');
  assert.deepEqual(await g.syncEvent('token','owned@example.test',{...visit,event_id:first.id,scheduled:false},async()=>{throw {http:410};}),cancelled);
  const rebooked=await g.syncEvent('token','owned@example.test',{...visit,generation:cancelled.generation},fake);
  assert.notEqual(rebooked.id,first.id);
});
test('retry after an ambiguous insert updates its existing event',async()=>{
  const methods=[];
  const result=await g.syncEvent('token','calendar',visit,async (_,p,m)=>{
    methods.push(m||'GET');
    if(m==='POST')throw {http:409};
    return {extendedProperties:{private:{foxWorkOrder:visit.id}}};
  });
  assert.deepEqual(methods,['POST','GET','PATCH']);assert.ok(result.id);
});
test('authorization uses offline access, PKCE and only the app-created calendar scope',()=>{
  const state=g.random(), verifier=g.random(), params=new URL(g.authorize(state,verifier)).searchParams;
  assert.equal(params.get('state'),state);assert.equal(params.get('scope'),'openid '+g.scope);
  assert.equal(params.get('access_type'),'offline');assert.equal(params.get('code_challenge_method'),'S256');
  assert.notEqual(params.get('code_challenge'),verifier);
});
test('stored credentials are encrypted and tampering is rejected',()=>{
  process.env.FOX_CALENDAR_KEY=require('node:crypto').randomBytes(32).toString('base64');
  const sealed=g.seal('mock-refresh');assert.notEqual(sealed,'mock-refresh');
  assert.equal(g.unseal(sealed),'mock-refresh');const bytes=Buffer.from(sealed,'base64url');bytes[13]^=1;
  assert.throws(()=>g.unseal(bytes.toString('base64url')));
});
