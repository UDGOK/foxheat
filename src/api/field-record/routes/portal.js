const endpoint = (method, path, action) => ({ method, path: '/fox/' + path, handler: 'portal.' + action, config: { auth: false } });
module.exports = { routes: [
  endpoint('POST','contact','contact'),endpoint('POST','login','login'),endpoint('POST','activate','activate'),endpoint('POST','verify','verify'),endpoint('POST','resend','resend'), endpoint('POST','logout','logout'), endpoint('POST','field','field'), endpoint('GET','identity','identity'), endpoint('GET','workspace','workspace'), endpoint('POST','command','command')
] };
