const fs=require('node:fs'), path=require('node:path'),http=require('node:http');
const {DatabaseSync}=require('node:sqlite');
const {createService}=require('../lib/service');
function sqliteStore(filename) {
  const db=new DatabaseSync(filename);let queue=Promise.resolve();
  return {db,async open(){db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY, payload TEXT NOT NULL)');},
    transaction(fn,scope){const task=queue.then(async()=>{
      db.exec('BEGIN IMMEDIATE');
      try{const found=db.prepare('SELECT id,payload FROM records').all(),before=new Map(found.map(x=>[x.id,x.payload]));
        const rows=found.map(x=>JSON.parse(x.payload));const result=await fn(rows);
        if(scope?.action==='delete-property'&&before.has(scope.site)&&!rows.some(r=>r.id===scope.site))db.prepare('DELETE FROM records WHERE id=?').run(scope.site);
        if(scope?.action==='work-media'&&scope.op==='cancel'&&result.discard){
          db.prepare("DELETE FROM records WHERE id=? OR json_extract(payload,'$.upload')=?").run(scope.id,scope.id);
        }
        const put=db.prepare('INSERT INTO records VALUES (?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload');
        for(const row of rows){const data=JSON.stringify(row);if(before.get(row.id)!==data)put.run(row.id,data);}
        db.exec('COMMIT');return result;
      }catch(e){db.exec('ROLLBACK');throw e;}
    });queue=task.catch(()=>{});return task;}
  };
}
async function start() {
  process.chdir(path.join(__dirname,'..'));if(fs.existsSync('.env'))process.loadEnvFile('.env');
  fs.mkdirSync('.tmp',{recursive:true});const service=createService(sqliteStore('.tmp/local.sqlite'),process.env);await service.init();
  await service.maintenance();setInterval(()=>service.maintenance().catch(console.error),900000).unref();
  const assets={'/':'desk.html','/desk.html':'desk.html','/app.js':'app.js','/app.css':'app.css','/fox-mark.webp':'fox-mark.webp','/app.webmanifest':'app.webmanifest','/icon.png':'icon.png'};
  for(const file of ['field-desk.html','field-desk.js','field-desk.css','client-standard.css','document.html','document.css','document.js','document-links.js','work-media.js','work-media.css','invoice-terms.js','fox-qr.js','fox-pdf.js','document-export.js'])assets['/'+file]=file;
  const types={html:'text/html',js:'application/javascript',css:'text/css',svg:'image/svg+xml',webmanifest:'application/manifest+json',png:'image/png',webp:'image/webp'};
  const server=http.createServer(async(req,res)=>{
    try{const route=req.url.split('?')[0];
      if(Object.hasOwn(assets,route)&&req.method==='GET'){const f=assets[route];res.setHeader('Content-Type',types[f.split('.').pop()]);return res.end(fs.readFileSync(path.join('portal/public',f)));}
      const match=/^\/api\/fox\/(login|command|workspace|logout|verify|resend|activate|field)$/.exec(route);
      if(!match||req.method!==(match[1]==='workspace'?'GET':'POST')){res.writeHead(404);return res.end();}
      let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>(match[1]==='field'?720000:100000)){res.writeHead(413);return res.end();}}
      const reply=await service.handle(match[1],{body:raw?JSON.parse(raw):{},cookie:req.headers.cookie,intent:req.headers['x-fox-portal'],ip:req.socket.remoteAddress});
      res.writeHead(reply.status,{'Content-Type':'application/json','Cache-Control':'no-store',...(reply.cookie?{'Set-Cookie':reply.cookie}:{})});res.end(JSON.stringify(reply.body));
    }catch{res.writeHead(400);res.end();}
  });
  server.listen(Number(process.env.LOCAL_PORT||4173),'127.0.0.1',()=>console.log('Fox portal running at http://127.0.0.1:'+server.address().port));
}
if(require.main===module)start().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={sqliteStore};

