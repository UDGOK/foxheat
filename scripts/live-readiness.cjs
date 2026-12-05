const assert=require('node:assert/strict');
const {chromium,webkit,request}=require('playwright');
const origin='https://www.okheatair.com';

async function crawl(api,browser){
  const sitemap=await api.get('/sitemap.xml');
  assert.equal(sitemap.status(),200);
  const urls=[...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>new URL(m[1]));
  const robots=await (await api.get('/robots.txt')).text();
  assert.ok(robots.includes('Sitemap: '+origin+'/sitemap.xml'));
  assert.ok(urls.length>=13);
  const titles=new Set(),descriptions=new Set(),links=new Set(),publicPages=new Set(urls.map(u=>u.pathname));
  const page=await browser.newPage({javaScriptEnabled:false});
  for(const url of urls){
    assert.equal(url.origin,origin);
    const response=await page.goto(url.href,{waitUntil:'domcontentloaded'});
    assert.equal(response.status(),200,url.href);
    const meta=await page.evaluate(()=>({
      language:document.documentElement.lang,title:document.title,description:document.querySelector('meta[name="description"]')?.content,
      canonical:document.querySelector('link[rel="canonical"]')?.href,h1:document.querySelectorAll('h1').length,
      links:[...document.links].filter(a=>a.origin===location.origin).map(a=>a.pathname),
      schema:[...document.querySelectorAll('script[type="application/ld+json"]')].map(n=>JSON.parse(n.textContent)['@type'])
    }));
    assert.match(meta.language,/^en/);
    assert.equal(meta.h1,1,url.href);
    assert.equal(meta.canonical,url.href);
    assert.ok(meta.title&&!titles.has(meta.title),'duplicate title '+url.href+' '+meta.title);
    assert.ok(meta.description&&!descriptions.has(meta.description),'duplicate description '+url.href);
    if(url.pathname==='/')assert.ok(meta.schema.includes('HVACBusiness'));
    if(url.pathname.startsWith('/services/'))assert.ok(meta.schema.includes('Service'));
    titles.add(meta.title);descriptions.add(meta.description);meta.links.forEach(p=>links.add(p));
  }
  for(const path of publicPages)assert.ok(links.has(path),'No internal link to '+path);
  for(const path of links)if(!publicPages.has(path))assert.ok((await api.get(path)).ok(),path);
  for(const path of ['/desk.html','/field-desk.html','/document.html','/calendar-callback.html']){
    const r=await api.get(path);assert.equal(r.status(),200);
    assert.match(await r.text(),/name="robots" content="noindex/);
  }
  for(const path of ['/services/fox-qa-missing','/service-areas/glenpool/fox-qa-missing'])assert.equal((await api.get(path)).status(),404,path);
  console.log('Server-rendered SEO passed for',urls.length,'pages and',links.size,'distinct internal link paths.');
  await page.close();
}

async function journey(browser,width,height,name){
  const page=await browser.newPage({viewport:{width,height},hasTouch:width<500,reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  let sessionChecks=0;
  page.on('response',r=>{
    if(r.url()===origin+'/api/fox/workspace'&&r.status()===401){sessionChecks++;return;}
    if(r.url().startsWith(origin+'/')&&r.status()>=400)errors.push(r.status()+' '+r.url());
  });
  const fits=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow at '+width+' '+page.url());
  try{
    await page.goto(origin);
    await fits();
    assert.match(await page.locator('.material-plate').evaluate(e=>getComputedStyle(e).backgroundImage),/air.webp/);
    assert.equal(await page.getByRole('dialog').count(),0);
    if(width<500){
      const banner=await page.locator('.fox-urgent-call').boundingBox();
      const cue=page.locator('.journey-controls .scroll-cue');
      await cue.scrollIntoViewIfNeeded();
      assert.ok(await cue.evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),'Tour link obscured');
      assert.ok(banner);
    }
    const nav=page.getByRole('navigation',{name:'Main navigation'});
    await nav.getByRole('link',{name:'Services',exact:true}).click();
    await page.getByRole('button',{name:'Next service'}).click();
    await page.getByRole('heading',{name:'Heating installation & repair',exact:true}).waitFor();
    await page.getByRole('link',{name:/Explore this service/}).click();
    assert.equal(new URL(page.url()).pathname,'/services/heating');
    await fits();
    await page.getByRole('link',{name:/Send a message/}).click();
    await page.waitForFunction(()=>document.querySelector('select[name="topic"]')?.value==='Heating');
    await page.getByLabel('Request type').selectOption('quote');
    await page.getByLabel('Project scope').waitFor();await fits();
    await page.getByRole('navigation',{name:'Footer navigation'}).getByRole('link',{name:/Owner \/ manager login/}).click();
    await page.getByRole('heading',{name:'Owner / manager login'}).waitFor();await fits();
    await page.goto(origin+'/desk.html');await page.getByRole('button',{name:'Activate client account'}).click();
    await page.getByLabel('Assigned email').waitFor();await fits();
    assert.ok(sessionChecks>=2,'Both private portal entry points must request a session');
    assert.deepEqual(errors,[]);
    console.log(name,width+'x'+height,'navigation, intake, activation and owner entry passed');
  }finally{await page.close();}
}

(async()=>{
  const api=await request.newContext({baseURL:origin});
  const chrome=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
  try{
    await crawl(api,chrome);
    await journey(chrome,1440,900,'Chromium');
    await journey(chrome,320,640,'Chromium');
    const safari=await webkit.launch();
    try{await journey(safari,390,844,'WebKit');}finally{await safari.close();}
  }finally{await chrome.close();await api.dispose();}
})().catch(e=>{console.error(e);process.exitCode=1;});
