const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const gateway=require('../portal/server/gateway'),cron=require('../portal/server/maintenance');
const root=path.resolve(__dirname,'../portal/public');
const mime={'.html':'text/html','.css':'text/css','.js':'application/javascript','.webp':'image/webp','.png':'image/png','.webmanifest':'application/manifest+json'};
http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    res.status=function(code){this.statusCode=code;return this;};
    res.json=function(body){this.setHeader('Content-Type','application/json');this.end(JSON.stringify(body));};
    const m=/^\/api\/fox\/([a-z]+)$/.exec(url.pathname);
    if(m){let body='';for await(const chunk of req){body+=chunk;if(body.length>(m[1]==='field'?720000:100000))return res.status(413).end();}
      req.body=body?JSON.parse(body):undefined;req.query={action:m[1]};return await gateway(req,res);}
    if(url.pathname==='/api/maintenance')return await cron(req,res);
    const f=path.join(root,url.pathname==='/'?'desk.html':url.pathname.slice(1));
    if(!f.startsWith(root+path.sep)||!fs.existsSync(f))return res.status(404).end();
    res.setHeader('Content-Type',mime[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res);
  }catch(err){console.error(err.message);res.status(500).end();}
}).listen(4175,'127.0.0.1');

