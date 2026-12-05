const test=require('node:test'),assert=require('node:assert/strict');
const {createService}=require('../lib/service');
test('server-verified field requests still require an active matching operational account',async()=>{
 const actor={id:'staff',kind:'account',active:true,role:'Manager',email:'owner@example.test',name:'Test owner'};
 const store={fieldView:async id=>id===actor.id?[actor]:[]};
 const svc=createService(store,{FOX_SESSION_SECRET:'x'.repeat(48)});
 const p={...actor};
 assert.equal((await svc.fieldForVerifiedAccount(p,{})).body.me.id,actor.id);
 await assert.rejects(svc.fieldForVerifiedAccount({...p,email:'different@example.test'},{}),/sign in/i);
 actor.active=false;await assert.rejects(svc.fieldForVerifiedAccount(p,{}),/sign in/i);
});
