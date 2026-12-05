// Give the CI Strapi instance a trusted HTTPS origin, as in production.
const https=require('node:https');
const http=require('node:http');
const fs=require('node:fs');
const [cert,key]=process.argv.slice(2);
https.createServer({cert:fs.readFileSync(cert),key:fs.readFileSync(key)},(req,res)=>{
  const upstream=http.request({hostname:'127.0.0.1',port:1444,path:req.url,method:req.method,headers:req.headers},reply=>{
    res.writeHead(reply.statusCode,reply.headers);reply.pipe(res);
  });
  upstream.on('error',()=>{res.writeHead(502);res.end();});
  req.pipe(upstream);
}).listen(4443,'127.0.0.1');
