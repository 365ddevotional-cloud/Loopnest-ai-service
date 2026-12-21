import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.BOOK_TEST_URL||'https://365dailydevotional.com';
const production='https://365dailydevotional.com';
const id='676c25eeca3c4de3ab5417f64d6947b6';
await mkdir('browser-evidence',{recursive:true});
const report=[];
for(const [name,engine] of [['chromium',chromium],['webkit',webkit]]){
 const browser=await engine.launch({headless:true});
 try{
  for(const viewport of [{width:1440,height:1000},{width:390,height:844}]){
   const context=await browser.newContext({viewport,serviceWorkers:'block'});
   // Anonymous contexts. Never allow checkout, subscription, audio synthesis,
   // account writes, analytics writes, or any other live mutation.
   await context.route('**/*',async route=>{
    try {
    const req=route.request();
    if(!['GET','HEAD'].includes(req.method()))return await route.abort();
    const url=new URL(req.url());
    if(base!==production&&url.origin===new URL(base).origin&&url.pathname.startsWith('/api/')){
     const response=await context.request.get(production+url.pathname+url.search);
     return await route.fulfill({response});
    }
    return await route.continue();
    } catch(error) {if(!/closed/i.test(String(error)))throw error;}
   });
   const page=await context.newPage();
   console.log('Checking',base,name,viewport.width);
   page.on('response',r=>{if(r.url().includes('/api/ministry-shop/catalog'))console.log('catalog HTTP',r.status())});
   page.on('pageerror',e=>console.log('page error',e.message.slice(0,160)));
   try {
   await page.goto(base+'/shop/natural-voice',{waitUntil:'domcontentloaded'});
   await page.getByRole('heading',{name:'Natural Voice Books',exact:true}).waitFor({timeout:60000});
   assert.match(await page.locator('main').last().innerText(),/\$8\.99 USD per month/);
   assert.match(await page.locator('main').last().innerText(),/No free trial/);
   assert.match(await page.locator('main').last().innerText(),/saved audio remains available/);
   await page.getByRole('link',{name:'Sign in to subscribe',exact:true}).waitFor();
   assert.equal(await page.getByText('Product not found',{exact:true}).count(),0);
   await page.screenshot({path:`browser-evidence/${name}-${viewport.width}-plan.png`,fullPage:true});
   await page.goto(base+'/shop/'+id,{waitUntil:'domcontentloaded'});
   await page.getByRole('heading',{name:'Before Eden: Creation, Satan, and the Questions We Ask',exact:true}).waitFor({timeout:60000});
   await page.getByText('293 pages',{exact:true}).waitFor();
   await page.getByText('Chapter 19 — Lucifer and the Fallen King',{exact:true}).click();
   await page.getByText('Natural voice · Sola',{exact:true}).waitFor();
   const choice=page.getByRole('link',{name:'Choose natural voice · $8.99/month',exact:true});
   assert.equal(await choice.getAttribute('href'),'/shop/natural-voice');
   const language=page.getByLabel('Preview language',{exact:true});
   assert.ok((await language.locator('option').count())>=7);
   await language.selectOption('es');
   assert.equal(await language.inputValue(),'es');
   await language.selectOption('en');
   await page.screenshot({path:`browser-evidence/${name}-${viewport.width}-book.png`,fullPage:true});
   await choice.click();
   await page.getByRole('heading',{name:'Natural Voice Books',exact:true}).waitFor();
   await page.goto(base+'/shop/listen/'+id,{waitUntil:'domcontentloaded'});
   await page.getByRole('link',{name:'Sign in to read',exact:true}).waitFor({timeout:60000});
   assert.ok((await page.getByRole('link',{name:'Sign in to read',exact:true}).getAttribute('href')).includes(encodeURIComponent('/shop/listen/'+id)));
   report.push({engine:name,viewport:viewport.width,plan899:true,noTrial:true,sola:true,book293:true,languageSelection:true,planLink:true,readerRoute:true,liveWritesAllowed:false});
   console.log('Passed',name,viewport.width);
   } catch(e) {
     console.log('Page:',(await page.locator('body').innerText()).slice(0,480));
     await page.screenshot({path:'browser-evidence/'+name+'-'+viewport.width+'-failure.png'});
     throw e;
   }
   await context.unrouteAll({behavior:'ignoreErrors'});
   await context.close();
  }
 }finally{await browser.close();}
}
await writeFile('browser-evidence/results.json',JSON.stringify({base,checkedAt:new Date().toISOString(),checks:report},null,2));
console.log(JSON.stringify(report));
