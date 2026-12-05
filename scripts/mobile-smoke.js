const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const fs=require('node:fs');
if(fs.existsSync('.env'))process.loadEnvFile('.env');
async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true});
    const iphone=await browser.newPage({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',isMobile:true,viewport:{width:390,height:844}});
    const origin='http://127.0.0.1:4173';
    await iphone.goto(origin+'/desk.html?entry=owner');
    await iphone.getByText('Add Fox Portal to Home Screen',{exact:true}).click();
    await iphone.getByText(/In Safari, tap Share/).waitFor();
    const manifest=await (await iphone.request.get(origin+await iphone.locator('link[rel="manifest"]').getAttribute('href'))).json();
    assert.equal(manifest.display,'standalone');
    assert.equal(manifest.start_url,'/desk.html');
    assert.equal(await iphone.locator('meta[name="apple-mobile-web-app-title"]').getAttribute('content'),'Fox Portal');
    const icon=await iphone.request.get(origin+await iphone.locator('link[rel="apple-touch-icon"]').getAttribute('href'));
    assert.equal(icon.headers()['content-type'],'image/png');
    await iphone.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
    await iphone.goto(origin+manifest.start_url);
    await iphone.getByRole('button',{name:'Sign in',exact:true}).waitFor();
    assert.equal(await iphone.getByText('Add Fox Portal to Home Screen',{exact:true}).count(),0);
    await iphone.close();
    const errors=[];page.on('pageerror',err=>errors.push(err.message));
    await page.goto('http://127.0.0.1:4173');
    await page.getByLabel('Email address').fill(process.env.FOX_MANAGER_EMAIL);
    await page.getByLabel('Password',{exact:true}).fill(process.env.FOX_MANAGER_PASSWORD);
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    await page.getByRole('heading',{name:'Dispatch overview'}).waitFor();
    for(const name of ['Work orders','Schedule','Properties','Maintenance','Billing','People']){
      await page.getByRole('navigation').getByRole('button',{name,exact:true}).click();
      await page.getByRole('heading',{name,exact:true,level:1}).waitFor();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'Page overflow: '+name);
    }
    await page.getByRole('button',{name:'Add person'}).click();
    await page.getByLabel('Full name / company').fill('Mobile test customer');
    await page.getByLabel('Email',{exact:true}).fill('mobile@example.test');
    await page.getByLabel('Initial password').fill('temporary-ui-test-secret');
    await page.getByRole('button',{name:'Save changes'}).click();
    await page.getByRole('button',{name:/Mobile test customer/}).waitFor();
    await page.getByRole('navigation').getByRole('button',{name:'Properties'}).click();
    await page.getByRole('button',{name:'Add property'}).click();
    await page.getByLabel('Customer email',{exact:true}).fill('mobile@example.test');
    await page.getByLabel('Property name').fill('Mobile test property');
    await page.getByLabel('Service address').fill('100 Example Ave');
    await page.getByRole('button',{name:'Save changes'}).click();
    await page.getByRole('button',{name:/Mobile test property/}).click();
    const dialog=page.getByRole('dialog');
    await dialog.getByText(/mobile@example.test/).waitFor();
    await dialog.getByRole('button',{name:'Link customer email'}).click();
    await dialog.getByLabel('Customer email',{exact:true}).fill('second-property@example.test');
    await dialog.getByLabel('Create a client for this email').check();
    await dialog.getByLabel('Customer name / company').fill('Second property customer');
    await dialog.getByRole('button',{name:'Link property'}).click();
    await dialog.getByText(/second-property@example.test/).waitFor();
    await dialog.getByRole('button',{name:'Close',exact:true}).click();
    await page.getByRole('navigation').getByRole('button',{name:'Work orders'}).click();
    await page.getByRole('button',{name:'New work order'}).click();
    await page.getByLabel('Work order title').fill('Inspect air handler');
    await page.getByRole('button',{name:'Submit request'}).click();
    await page.getByRole('button',{name:/Inspect air handler/}).click();
    await page.getByRole('heading',{name:'Progress history'}).waitFor();
    await dialog.getByRole('button',{name:'Close',exact:true}).click();
    await page.goto(origin+'/desk.html?entry=owner&view=customers');
    await page.getByRole('heading',{name:'Customers',exact:true}).waitFor();
    await page.getByRole('button',{name:'Add customer'}).click();
    await dialog.getByLabel('Full name / company').fill('Portfolio Customer');
    await dialog.getByLabel('Customer email').fill('portfolio@example.test');
    await dialog.getByRole('checkbox',{name:/Mobile test property/}).check();
    for(const name of ['West','East']){
      await dialog.getByRole('button',{name:'Add another address'}).click();
      await dialog.getByLabel('Property name',{exact:true}).last().fill(name+' Office');
      await dialog.getByLabel('Service address',{exact:true}).last().fill(name+' Street');
    }
    await dialog.getByRole('button',{name:'Save customer'}).click();
    await dialog.getByRole('heading',{name:'Portfolio Customer'}).waitFor();
    await dialog.getByRole('button',{name:/East Office/}).waitFor();
    await dialog.getByRole('button',{name:'Edit or remove properties'}).click();
    for(const name of ['West','East']){
      const row=dialog.locator('[data-edit-site]').filter({hasText:name+' Office'});
      await row.getByLabel('Property name',{exact:true}).fill(name+' Warehouse');
    }
    await dialog.getByRole('button',{name:'Save selected edits'}).click();
    await dialog.getByRole('button',{name:/West Warehouse/}).waitFor();
    await dialog.getByRole('button',{name:'Edit or remove properties'}).click();
    await dialog.getByLabel('Select West Warehouse').check();
    await dialog.getByLabel('Select East Warehouse').check();
    page.once('dialog',prompt=>prompt.accept());
    await dialog.getByRole('button',{name:'Remove selected properties'}).click();
    await dialog.getByRole('heading',{name:'Portfolio Customer'}).waitFor();
    assert.equal(await dialog.getByRole('button',{name:/Warehouse/}).count(),0);
    await dialog.getByRole('button',{name:/Mobile test property/}).waitFor();
    await dialog.getByRole('button',{name:'Add properties'}).click();
    await dialog.getByRole('checkbox',{name:/West Warehouse/}).check();
    await dialog.getByRole('checkbox',{name:/East Warehouse/}).check();
    await dialog.getByRole('button',{name:'Save properties'}).click();
    await dialog.getByRole('button',{name:/West Warehouse/}).waitFor();
    await dialog.getByRole('button',{name:/East Warehouse/}).waitFor();
    await dialog.getByRole('button',{name:'Close',exact:true}).click();
    await page.getByRole('button',{name:'Hourly rates',exact:true}).click();
    for(const [i,rate] of ['155','125','99'].entries())await dialog.locator('[name=tier'+i+']').fill(rate);
    await dialog.getByRole('button',{name:'Save hourly rates'}).click();
    await page.getByRole('button',{name:/Mobile test customer/}).click();
    await dialog.getByRole('button',{name:'Customer billing rate'}).click();
    await dialog.getByLabel('Hourly rate tier').selectOption('2');
    await dialog.getByRole('button',{name:'Save customer rate'}).click();
    await dialog.getByRole('button',{name:'Close',exact:true}).click();
    await page.getByRole('navigation').getByRole('button',{name:'Billing',exact:true}).click();
    await page.getByRole('button',{name:'New document'}).click();
    await dialog.getByRole('button',{name:'Add hourly labor'}).click();
    await dialog.getByLabel('Labor hours').fill('1.25');
    await dialog.getByRole('button',{name:'Save document'}).click();
    await dialog.getByText('Service labor',{exact:true}).waitFor();
    assert.match(await dialog.innerText(),/156\.25/);
    await dialog.getByRole('button',{name:'Close',exact:true}).click();
    await page.getByRole('navigation').getByRole('button',{name:'Customers',exact:true}).click();
    await page.getByRole('button',{name:/Portfolio Customer/}).click();
    await dialog.getByRole('button',{name:/West Warehouse/}).click();
    await dialog.getByRole('button',{name:'Delete property',exact:true}).click();
    const phrase='I WANT TO DELETE THIS PROPERTY',confirmation=dialog.getByLabel('Deletion confirmation');
    const destroy=dialog.getByRole('button',{name:'Permanently delete property'});
    assert.ok(await destroy.isDisabled());
    for(const type of ['copy','cut','paste','drop','dragstart']){
      assert.ok(await confirmation.evaluate((el,t)=>!el.dispatchEvent(new Event(t,{bubbles:true,cancelable:true})),type));
    }
    assert.ok(await confirmation.evaluate(el=>!el.dispatchEvent(new InputEvent('beforeinput',{inputType:'insertFromPaste',bubbles:true,cancelable:true}))));
    await confirmation.pressSequentially(phrase.toLowerCase());
    assert.ok(await destroy.isDisabled());
    await confirmation.fill('');await confirmation.pressSequentially(phrase);
    await destroy.click();
    await dialog.getByRole('heading',{name:'Portfolio Customer'}).waitFor();
    assert.equal(await dialog.getByRole('button',{name:/West Warehouse/}).count(),0);
    await dialog.getByRole('button',{name:/East Warehouse/}).waitFor();
    assert.deepEqual(errors,[]);console.log('Mobile navigation, layout, account, property, and service request passed at 390 × 844.');
  }finally{await browser.close();}
}
main().catch(err=>{console.error(err.message);process.exitCode=1;});

