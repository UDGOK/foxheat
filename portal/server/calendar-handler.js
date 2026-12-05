'use strict';
const calendar = require('./calendar-store');
module.exports = async (req,res) => {
  res.setHeader('Cache-Control','private, no-store');
  try {
    const op=req.query.operation;
    if (!['status','start','finish','sync','disconnect'].includes(op) || req.method!==(op==='status'?'GET':'POST'))
      throw calendar.failure(404,'Route unavailable.');
    if (req.headers['x-fox-portal']!=='service-desk') throw calendar.failure(403,'Open the Fox service desk.');
    const cookie=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('fox_session='));
    if (!cookie) throw calendar.failure(401,'Please sign in.');
    const target=new URL('/api/fox/identity',process.env.STRAPI_URL);
    if (target.protocol!=='https:') throw new Error('Invalid backend origin');
    const identity=await fetch(target,{redirect:'error',headers:{Cookie:cookie,'X-Fox-Portal':'service-desk'},signal:AbortSignal.timeout(75000)});
    if (identity.status===401) throw calendar.failure(401,'Please sign in.');
    if (!identity.ok) throw calendar.failure(503,'The Fox service desk is unavailable.');
    const actor=await identity.json();
    if (actor.role!=='Manager') throw calendar.failure(403,'Manager access required.');
    const allowed=!!process.env.FOX_CALENDAR_OWNER_EMAIL && actor.email?.toLowerCase()===process.env.FOX_CALENDAR_OWNER_EMAIL.toLowerCase();
    if (op==='status') return res.json(await calendar.status(allowed));
    if (!allowed) throw calendar.failure(403,'Only the designated Fox calendar owner can change this connection.');
    if (op==='disconnect') { await calendar.disconnect(); return res.json({ok:true}); }
    if (!calendar.configured()) throw calendar.failure(503,'Google Calendar setup is pending in Vercel.');
    if (op==='start') return res.json(await calendar.start(actor.id));
    if (op==='finish') await calendar.finish(actor.id,req.body || {});
    return res.json(await calendar.sync());
  } catch (err) {
    return res.status(err.status || 503).json({error:err.status ? err.message : 'Calendar service unavailable. Try again shortly.'});
  }
};
