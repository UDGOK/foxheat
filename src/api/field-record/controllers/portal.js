const service = require('../../../../lib/service');
module.exports = Object.fromEntries(['contact','login','activate','verify','resend','logout','field','identity','workspace','command'].map(action => [action, async ctx => {
  const reply = await service.handle(strapi, action, { body: ctx.request.body || {}, cookie: ctx.get('cookie'), intent: ctx.get('x-fox-portal'), ip: ctx.request.ip });
  ctx.set('Cache-Control','no-store'); if (reply.cookie) ctx.set('Set-Cookie', reply.cookie);
  ctx.status = reply.status; ctx.body = reply.body;
}]));
