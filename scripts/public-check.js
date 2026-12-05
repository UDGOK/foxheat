const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
async function main(){
  const origin='https://www.okheatair.com';
  const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox'],headless:true});
  try{
    for(const [width,height] of [[390,844],[1440,900]]){
      const page=await browser.newPage({viewport:{width,height},isMobile:width<500,hasTouch:width<500});
      const errors=[];page.on('pageerror',e=>errors.push(e.message));
      const r=await page.goto(origin);assert.equal(r.status(),200);
      await page.getByRole('heading',{name:/Comfort.*built in/i}).waitFor();
      for (const mode of ['Heating','Cooling']) {
        await page.getByRole('button',{name:mode,exact:true}).click();
        assert.equal(await page.getByRole('link',{name:/Schedule service/}).getAttribute('href'),'/desk.html?service='+mode.toLowerCase());
      }
      await page.getByRole('link',{name:/Explore services/}).click();
      for (const id of ['cooling','heating','maintenance','plumbing','electrical','inspection']) {
        const chapter=page.locator('#'+id);
        await chapter.scrollIntoViewIfNeeded();
        assert.equal(await chapter.getByRole('link',{name:/Request service/}).getAttribute('href'),'/desk.html?service='+id);
      }
      await page.getByRole('link',{name:/Back to the entrance/}).click();
      await page.getByRole('link',{name:/Client login/}).click();
      await page.getByRole('heading',{name:'Welcome back'}).waitFor();
      await page.locator('.herofox').evaluate(im=>im.decode());
      assert.ok(await page.locator('.herofox').evaluate(im=>im.naturalWidth>0));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.getByRole('button',{name:'Activate client account'}).click();
      await page.getByLabel('Assigned email').waitFor();
      await page.getByRole('button',{name:'Back to sign in'}).click();await page.getByRole('heading',{name:'Welcome back'}).waitFor();
      assert.deepEqual(errors,[]);await page.close();
    }
    console.log('Public Vercel URL passed desktop and phone-width asset, layout and onboarding navigation checks.');
  }finally{await browser.close();}
}
main().catch(err=>{console.error(err.message);process.exitCode=1;});

