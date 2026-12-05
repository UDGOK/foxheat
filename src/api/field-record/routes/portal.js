const endpoint = (method, path, action) => ({ method, path: '/fox/' + path, handler: 'portal.' + action, config: { auth: false } });
module.exports = { routes: [
  endpoint('POST','login','login'), endpoint('POST','logout','logout'), endpoint('GET','workspace','workspace'), endpoint('POST','command','command')
] };
