'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const evidence = path.resolve('test-results/mobile-label');
async function main() {
  fs.mkdirSync(evidence, { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const language of ['ja', 'en']) for (const [width, height] of [[1360,900],[821,740],[820,740],[320,568],[393,252]]) {
      const context = await browser.newContext({ viewport: {width,height}, locale: language, reducedMotion:'reduce' });
      const page = await context.newPage();
      const errors=[], requests=[];
      const label=`${language}-${width}x${height}`;
      page.on('pageerror', e=>errors.push(e.message));
      page.on('console', m=>{if(m.type()==='error')errors.push(m.text());});
      page.on('request', r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
      try {
        await page.goto(pathToFileURL(path.resolve(__dirname,'../dist/index.html')).href);
        await page.locator('#langButton').waitFor();
        if(await page.locator('html').getAttribute('lang')!==language)await page.locator('#langButton').click();
        const badge=page.locator('[data-i18n="localOnly"]');
        assert.equal(await badge.innerText(),language==='ja'?'完全ローカル処理':'Fully local processing');
        assert.equal(await badge.isVisible(), width > 820, label+': preserve existing mobile badge hiding');
        if (await badge.isVisible()) assert.ok(await badge.evaluate(el=>{const r=el.getBoundingClientRect(),p=el.parentElement.getBoundingClientRect();return r.left>=p.left&&r.right<=p.right+1;}), label+': badge not clipped');
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label+': page width');
        assert.equal(await page.locator('.page-intro h2,header .version-badge').count(),0,label+': no redundant headings or version');
        assert.ok(await page.locator('.page-intro p').isVisible());
        assert.equal(await page.locator('.drop-sub').isVisible(),width>760);
        assert.ok(await page.locator('#chooseFilesButton').isVisible());
        const title=await page.locator('h1').boundingBox(),bar=await page.locator('header').boundingBox();
        assert.ok(title.y>=bar.y && title.y+title.height<=bar.y+bar.height+1,label+': header title fits');
        const {version,utc}=await page.evaluate(()=>({version:JSON.parse(document.querySelector('#app-config').textContent).version,utc:JSON.parse(document.querySelector('#build-manifest').textContent).generatedAtUtc}));
        assert.equal(await page.locator('footer').isVisible(),page.viewportSize().width > 820);
        assert.equal(await page.locator('#footerVersion').textContent(),'v'+version);
        assert.equal(await page.locator('footer a').getAttribute('href'),'https://github.com/ttomohisa/htmlapps-photo-privacy-inspector');
        if(width!==393) await page.screenshot({path:path.join(evidence,label+'.png')});
        await page.locator('#helpButton').click();
        const body=page.locator('#helpDialog .dialog-body');
        const details=page.locator('#helpDialog .help-more');
        assert.equal(await details.count(),3);
        for(const el of await details.all())assert.equal(await el.evaluate(x=>x.open),false);
        await details.last().locator(':scope > summary').click();
        assert.equal(await page.locator('#appVersion').innerText(),'v'+version);
        assert.equal(await page.locator('#appBuildUtc').innerText(),utc.slice(0,16).replace('T',' ')+' UTC');
        assert.match(await page.locator('#buildInfo').innerText(),/exifreader.*MPL-2.0.*fflate.*MIT/s);
        const license=page.locator('#appInfo .license-text');
        await license.locator('summary').click();
        assert.match(await license.locator('pre').innerText(),/Copyright \(c\) 2026 ttomohisa/);
        await license.locator('summary').click();
        await body.evaluate(el=>{el.scrollTop=el.scrollHeight;});
        await license.locator('summary').scrollIntoViewIfNeeded();
  const helpEnd=await license.locator('summary').evaluate(el=>{const r=el.getBoundingClientRect(),body=el.closest('.dialog-body').getBoundingClientRect(),dialog=el.closest('dialog').getBoundingClientRect();return{top:r.top,bottom:r.bottom,clipTop:Math.max(0,body.top,dialog.top),clipBottom:Math.min(innerHeight,body.bottom,dialog.bottom)};});
        assert.ok(helpEnd.top>=helpEnd.clipTop-1&&helpEnd.bottom<=helpEnd.clipBottom+1,label+': final Help details reachable '+JSON.stringify(helpEnd));
        assert.notEqual(await page.locator('#buildInfo').innerText(), '-');
        assert.equal(await page.locator('#helpDialog .help-more:last-child #buildInfo').count(),1);
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#helpDialog').isVisible(),false);
        await page.locator('#helpButton').click();
        assert.ok(await body.evaluate(el=>el.scrollTop<=1));
        assert.ok(await details.last().evaluate(el=>!el.open));
        await page.locator('#helpDialog [data-close]').click();assert.ok(!await body.isVisible());
        await page.locator('#helpButton').click();await page.mouse.click(2,2);assert.ok(!await body.isVisible());
        assert.deepEqual(errors,[],label+': runtime errors');
        assert.deepEqual(requests,[],label+': external requests');
        console.log('PASS '+label);
      } catch(error) {
        await page.screenshot({path:path.join(evidence,'failure-'+label+'.png')}).catch(()=>{});
        throw error;
      } finally {await context.close();}
    }
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
