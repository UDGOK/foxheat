const test=require('node:test');
const assert=require('node:assert/strict');
const gateway=require('../portal/server/gateway');
test('Vercel forwards an allowed portal request and propagates a private session',async t=>{
  const url=process.env.STRAPI_URL;
  t.after(()=>{if(url===undefined)delete process.env.STRAPI_URL;else process.env.STRAPI_URL=url;});
  process.env.STRAPI_URL='https://service.example.test';
  const forwarded=[];
  t.mock.method(globalThis,'fetch',async(dest,options)=>{
    forwarded.push({dest:String(dest),options});
    return Response.json({ok:true},{headers:{'Set-Cookie':'fox_session=new; HttpOnly; Secure; Path=/api/fox'}});
  });
  const req={method:'POST',query:{action:'login'},headers:{'x-fox-portal':'service-desk',cookie:'other=private; fox_session=previous'},body:{email:'test@example.test'}};
  const res={headers:{},setHeader(k,v){this.headers[k]=v;},status(s){this.code=s;return this;},json(body){this.body=body;return this;}};
  await gateway(req,res);
  assert.equal(res.code,200);assert.match(res.headers['Cache-Control'],/no-store/);assert.match(res.headers['Set-Cookie'],/HttpOnly/);
  assert.equal(forwarded[0].dest,'https://service.example.test/api/fox/login');
  assert.equal(forwarded[0].options.headers.Cookie,'fox_session=previous');
  await gateway({...req,query:{action:'admin'}},res);assert.equal(res.code,404);
  await gateway({...req,headers:{}},res);assert.equal(res.code,403);
  assert.equal(forwarded.length,1);
});

