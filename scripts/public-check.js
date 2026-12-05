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
      await page.getByRole('heading',{name:/Follow.*air/i}).waitFor();
      for(const [element,service] of [['Fire','heating'],['Cold','cooling']]){
        await page.getByRole('button',{name:element,exact:true}).click();
        assert.equal(await page.locator('.opening .book').getAttribute('href'),'/desk.html?service='+service);
      }
      await page.locator('.scroll-cue').click();
      for(const [chapterId,service] of [['cooling','cooling'],['gas','heating'],['heating','heating'],['maintenance','maintenance'],['plumbing','plumbing'],['duct-cleaning','duct-cleaning']]){
        const chapter=page.locator('#'+chapterId);
        await chapter.scrollIntoViewIfNeeded();
        assert.equal(await chapter.getByRole('link',{name:/Request service/}).getAttribute('href'),'/desk.html?service='+service);
      }
      await page.locator('footer').getByRole('link',{name:/Owner \/ manager login/}).click();
      await page.getByRole('heading',{name:'Owner / manager login'}).waitFor();
      await page.goto(origin+'/desk.html');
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
