// Browser and print QA against the CI runner's disposable, loopback-only Fox service.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process'),{randomUUID}=require('node:crypto');
const {chromium}=require('playwright-core'),{PNG}=require('pngjs'),decode=require('jsqr');
const {sqliteStore}=require('./local'),{hash}=require('../lib/service');
async function main(){
 if(fs.existsSync('.env'))process.loadEnvFile('.env');
 const origin='http://127.0.0.1:4173',tmp=fs.mkdtempSync(path.join(os.tmpdir(),'fox-print-'));
 const store=sqliteStore('.tmp/local.sqlite'),pw=randomUUID(),id=randomUUID;
 const customer=id(),alt=id(),site=id(),job=id(),invoice=id(),estimate=id(),quote=id(),agreement=id(),plan=id(),longInvoice=id();
 const email='document-'+customer+'@example.test',other='other-'+alt+'@example.test';
 const hashed=await hash(pw);
 await store.transaction(rows=>{
   for(const [key,mail] of [[customer,email],[alt,other]])rows.push({kind:'account',id:key,role:'Client',name:'QA Client',email:mail,active:true,version:1,sessionVersion:1,passwordHash:hashed,emailVerifiedAt:new Date().toISOString()});
   rows.push({id:site,kind:'site',client:customer,name:'QA house',address:'Example service address'},
     {id:job,kind:'job',title:'QA cooling visit',site,client:customer,number:1042,status:'Requested',priority:'Routine',history:[]},
     ...[[invoice,'Invoice'],[estimate,'Estimate']].map(([key,type])=>({id:key,kind:'bill',type,job,client:customer,...(type==='Invoice'?{termsEdition:'OK-HVAC-2026-12-05'}:{}),number:1042,lines:[{description:'Service visit',qty:1,cents:33500}],subtotal:33500,taxCents:0,total:33500,payments:type==='Invoice'?[{cents:7500,at:'2027-06-15',reference:'QA credit'}]:[],due:'2027-06-30',link:type==='Invoice'?'https://square.link/u/qa-example':''})),
     {id:plan,kind:'plan',client:customer,site,title:'QA seasonal tune-up',category:'Heating & air',interval:90,due:'2027-04-01',active:true,details:'Inspect equipment.'},
     {id:longInvoice,kind:'bill',type:'Invoice',created:'2027-01-01T00:00:00Z',job,client:customer,number:1043,lines:Array.from({length:90},(_,i)=>({description:'Inspection item '+(i+1),qty:1,cents:100})),subtotal:9000,taxCents:0,total:9000,payments:[{cents:9000,reference:'QA',at:'2027-01-01'}],due:'2027-04-01'},
     {id:quote,kind:'offer',site,job,client:customer,choices:['Good','Better','Best'].map((tier,i)=>({tier,cents:10000*(i+1),item:'Repair option'})),apr:0,months:12},
     {id:agreement,kind:'agreement',site,job,client:customer,name:'QA agreement',active:true,nextVisit:'2027-04-01',nextBill:'2027-03-01',renew:'2027-12-31',amount:2400,billMonths:1,visitMonths:6,start:'09:00',duration:60});
 });store.db.close();
 const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox'],headless:true});
 const scan=buffer=>{const png=PNG.sync.read(buffer);return decode(new Uint8ClampedArray(png.data),png.width,png.height)?.data;};
 try{
   const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true}),page=await ctx.newPage();
   async function signin(page,mail){await page.getByLabel('Email address').fill(mail);await page.getByLabel('Password',{exact:true}).fill(pw);await page.getByRole('button',{name:'Sign in',exact:true}).click();}
   const hash='#doc/invoice/'+invoice;
   await page.goto(origin+'/desk.html'+hash);
   await signin(page,email);
   await page.getByRole('link',{name:'Pay invoice'}).waitFor();
   assert.equal(await page.getByRole('link',{name:'Pay invoice'}).getAttribute('href'),'https://square.link/u/qa-example');
   assert.match(await page.locator('.total').innerText(),/260\.00/);
   for(const [kind,key,title] of [['invoice',invoice,'Invoice'],['work-order',job,'Work order'],['quote',quote,'Service quote'],['agreement',agreement,'Maintenance agreement'],['estimate',estimate,'Service estimate'],['statement',customer,'Account statement'],['plan',plan,'Maintenance plan']]){
     await page.goto(origin+'/desk.html#doc/'+kind+'/'+key);
     await page.getByRole('heading',{name:new RegExp('^'+title+'$','i'),level:1}).waitFor();
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
     const want='https://www.okheatair.com/desk.html#doc/'+kind+'/'+key;
     assert.equal(scan(await page.locator('.qr svg').screenshot()),want);
     const downloadReady=page.waitForEvent('download');
     await page.getByRole('button',{name:'Download PDF',exact:true}).click();
     const download=await downloadReady,target=path.join(tmp,kind+'.pdf');
     await download.saveAs(target);assert.match(download.suggestedFilename(),/^Fox-.+\.pdf$/);
     const pdfText=execFileSync('pdftotext',[target,'-'],{encoding:'utf8'});
     assert.ok(pdfText.includes(title)&&pdfText.includes('QA Client'),kind+' download has the document text');
     const license='Oklahoma mechanical contractor license #048099';
     assert.equal(pdfText.includes(license),kind==='invoice');
     assert.deepEqual(await page.locator('header [data-invoice-license]').allTextContents(),kind==='invoice'?[license]:[]);
     assert.equal(pdfText.includes('Oklahoma service terms and conditions'),kind==='invoice');
     assert.equal(await page.locator('.invoice-terms').count(),kind==='invoice'?1:0);
     if(kind==='invoice'){
       assert.ok(pdfText.includes('Parts and workmanship')&&pdfText.includes('Oklahoma customer rights'));
       assert.match(pdfText,/260\.00/);
       const emailReady=page.waitForEvent('download');
       await page.evaluate(()=>Object.defineProperty(navigator,'canShare',{value:()=>false,configurable:true}));
       await page.getByRole('button',{name:'Email PDF'}).click();
       const emailDraft=await emailReady,eml=path.join(tmp,'mail.eml');await emailDraft.saveAs(eml);
       const mime=fs.readFileSync(eml,'utf8');
       const attach=mime.split('Content-Disposition: attachment;')[1].split('base64\r\n\r\n')[1].split('\r\n--')[0];
       assert.deepEqual(Buffer.from(attach,'base64'),fs.readFileSync(target));
       await page.evaluate(()=>{
         Object.defineProperty(navigator,'canShare',{value:()=>true,configurable:true});
         Object.defineProperty(navigator,'share',{value:args=>{window.sharedFile=args.files[0].name;return Promise.resolve();},configurable:true});
         window.print=()=>{window.printCalled=true;};
       });
       await page.getByRole('button',{name:'Email PDF'}).click();
       assert.equal(await page.evaluate(()=>window.sharedFile),download.suggestedFilename());
       await page.getByRole('button',{name:'Print',exact:true}).click();
       assert.ok(await page.evaluate(()=>window.printCalled));
       execFileSync('pdftoppm',['-f','1','-l','1','-singlefile','-r','150','-png',target,path.join(tmp,'export')]);
       assert.equal(scan(fs.readFileSync(path.join(tmp,'export.png'))),want);
       await page.pdf({path:path.join(tmp,'invoice.pdf'),preferCSSPageSize:true,printBackground:true});
       const printText=execFileSync('pdftotext',[path.join(tmp,'invoice.pdf'),'-'],{encoding:'utf8'}).replace(/\s+/g,' ').toLowerCase();
       for(const phrase of [license.toLowerCase(),'oklahoma service terms and conditions','authorized work','payment schedule','parts and workmanship','oklahoma customer rights'])assert.ok(printText.includes(phrase),'Missing '+phrase+' in print: '+printText);
       execFileSync('pdftoppm',['-f','1','-l','1','-singlefile','-r','130','-png',path.join(tmp,'invoice.pdf'),path.join(tmp,'paper')]);
       assert.equal(scan(fs.readFileSync(path.join(tmp,'paper.png'))),want);
     }
   }
   await page.goto(origin+'/document.html#doc/invoice/'+longInvoice);
   const longDownload=page.waitForEvent('download');
   await page.getByRole('button',{name:'Download PDF'}).click();
   const longPath=path.join(tmp,'long.pdf');await (await longDownload).saveAs(longPath);
   const pages=Number(/Pages:\s+(\d+)/.exec(execFileSync('pdfinfo',[longPath],{encoding:'utf8'}))[1]);
   assert.ok(pages>=3);const contents=execFileSync('pdftotext',[longPath,'-'],{encoding:'utf8'});
   for(let i=1;i<=90;i++)assert.ok(contents.includes('Inspection item '+i));
   assert.ok(contents.includes('Oklahoma customer rights'));
   const qrPage=contents.split('\f').findIndex(p=>p.includes('Scan for document details'))+1;
   assert.ok(qrPage>=pages-1);
   execFileSync('pdftoppm',['-f',String(qrPage),'-l',String(qrPage),'-singlefile','-r','150','-png',longPath,path.join(tmp,'long-last')]);
   assert.equal(scan(fs.readFileSync(path.join(tmp,'long-last.png'))),'https://www.okheatair.com/desk.html#doc/invoice/'+longInvoice);
   const staff=await browser.newContext({viewport:{width:390,height:844},permissions:['geolocation'],geolocation:{latitude:35.955,longitude:-96.009,accuracy:12}});
   const staffPage=await staff.newPage();
   await staffPage.goto(origin+'/desk.html?workOrder='+job);
   await staffPage.getByLabel('Email address').fill(process.env.FOX_MANAGER_EMAIL);
   await staffPage.getByLabel('Password',{exact:true}).fill(process.env.FOX_MANAGER_PASSWORD);
   await staffPage.getByRole('button',{name:'Sign in',exact:true}).click();
   await staffPage.getByRole('button',{name:'Service photos & videos'}).click();
   const form=staffPage.locator('.media-form');
   const raw=new PNG({width:77,height:55});raw.data.fill(235);
   await form.locator('[type=file]').setInputFiles({name:'coil.png',mimeType:'image/png',buffer:PNG.sync.write(raw)});
   await form.getByLabel('Equipment or area').fill('Rooftop unit 2');
   await form.getByLabel('Findings or work completed').fill('Coil fins cleaned');
   await form.getByLabel('Service stage').selectOption('After service');
   await form.getByRole('button',{name:'Add device location stamp'}).click();
   await form.getByText(/35.95500/).waitFor();
   await form.getByLabel('Include in customer closeout').check();await form.getByLabel('Include with invoices').check();
   await form.getByRole('button',{name:'Upload attachment'}).click();
   await staffPage.locator('.media-record').getByText('Coil fins cleaned').waitFor();
   const video=await staffPage.evaluate(async()=>{
     const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d'),stream=c.captureStream(10);
     const recorder=new MediaRecorder(stream,{mimeType:'video/webm'}),parts=[];
     const done=new Promise(resolve=>{recorder.ondataavailable=e=>parts.push(e.data);recorder.onstop=async()=>resolve(Array.from(new Uint8Array(await new Blob(parts).arrayBuffer())));});
     recorder.start();for(let i=0;i<4;i++){ctx.fillStyle=i%2?'red':'blue';ctx.fillRect(0,0,64,64);await new Promise(r=>setTimeout(r,120));}recorder.stop();stream.getTracks().forEach(t=>t.stop());return done;
   });
   await form.locator('[type=file]').setInputFiles({name:'operation.webm',mimeType:'video/webm',buffer:Buffer.from(video)});
   await form.getByLabel('Equipment or area').fill('Rooftop unit 2');await form.getByLabel('Findings or work completed').fill('Fan running test');
   await form.getByLabel('Service stage').selectOption('Test results');await form.getByLabel('Include in customer closeout').check();
   await form.getByRole('button',{name:'Upload attachment'}).click();await staffPage.locator('.media-record').getByText('Fan running test').waitFor();
   for(const [kind,key] of [['closeout',job],['invoice',invoice]]){
     await page.goto(origin+'/desk.html#doc/'+kind+'/'+key);
     await page.locator('.media-entry img').waitFor();
     assert.ok(await page.locator('.geo-stamp').first().innerText().then(t=>t.includes('35.95500')&&t.includes('12 m')));
     const saved=page.waitForEvent('download');await page.getByRole('button',{name:'Download PDF'}).click();
     const pathPdf=path.join(tmp,'evidence-'+kind+'.pdf');await (await saved).saveAs(pathPdf);
     const text=execFileSync('pdftotext',[pathPdf,'-'],{encoding:'utf8'});
     assert.ok(text.includes('Coil fins cleaned')&&text.includes('35.95500'));
     assert.match(execFileSync('pdfimages',['-list',pathPdf],{encoding:'utf8'}),/image\s+77\s+55/);
     assert.equal(text.includes('Fan running test'),kind==='closeout');
     if(kind==='closeout'){
       await page.getByRole('button',{name:'Play service video'}).click();
       await page.waitForFunction(()=>document.querySelector('.media-entry video')?.readyState>=2);
     }
   }
   await staff.close();
   await page.goto(origin+'/desk.html');await page.locator('.client-standard .client-summary').waitFor();
   assert.match(await page.locator('.client-summary').innerText(),/260\.00/);
   const otherPage=await browser.newPage();await otherPage.goto(origin+'/desk.html'+hash);await signin(otherPage,other);
   await otherPage.getByText('This document is unavailable for the signed-in account.').waitFor();
   assert.equal(await otherPage.getByRole('link',{name:'Pay invoice'}).count(),0);
   console.log('PASS · signed-out QR return, five document types, printed PDF QR decoding, hosted invoice payment link, client theme and cross-client isolation.');
 }finally{await browser.close();fs.rmSync(tmp,{recursive:true,force:true});}
}
main().catch(err=>{console.error(err.message);process.exitCode=1;});
