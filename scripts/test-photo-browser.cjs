'use strict';
/* Browser-level regression of the distributed HTML using actual photo fixtures.
 * No testing hooks are added to the application. Network access is observed.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const fflate = require(path.resolve(__dirname,'../.cache/fflate-0.8.3/extracted/package/umd/index.js'));
const fixtures=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../tests/fixtures/photo-clean.json'),'utf8')).cases;
const evidence=path.resolve(__dirname,'../test-results/photo-browser');
fs.mkdirSync(evidence,{recursive:true});
const fixture=name=>{
 const item=fixtures.find(x=>x.name===name);
 assert.ok(item,'Missing photo fixture: '+name);
 return Buffer.from(item.base64,'base64');
};
const mime=name=>name.endsWith('.jpg')?'image/jpeg':name.endsWith('.png')?'image/png':'image/webp';
const input=(name,as=name)=>({name:as,mimeType:mime(name),buffer:fixture(name)});
const originalMime=(name)=>mime(name);
async function open(browser,artifact,locale,viewport){
 const context=await browser.newContext({locale,viewport,acceptDownloads:true,reducedMotion:'reduce'});
 const page=await context.newPage(),pageErrors=[],externalRequests=[];
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.on('request',r=>{if(/^https?:/i.test(r.url()))externalRequests.push(r.url())});
 await page.goto(pathToFileURL(path.resolve(__dirname,'..',artifact)).href);
 await page.locator('#documentFileInput').waitFor({state:'attached',timeout:30000});
 const language=locale.startsWith('ja')?'ja':'en';
 await page.waitForFunction(expected=>document.documentElement.lang===expected,language);
 return {context,page,pageErrors,externalRequests};
}
async function finished(a,label){
 assert.deepEqual(a.pageErrors,[],label+': uncaught exceptions');
 assert.deepEqual(a.externalRequests,[],label+': unexpected external requests');
 await a.context.close();
}
async function noHorizontalOverflow(page,label){
 const dimensions=await page.evaluate(()=>({scrollWidth:document.documentElement.scrollWidth,innerWidth:innerWidth}));
 assert.ok(dimensions.scrollWidth<=dimensions.innerWidth+1,label+': horizontal overflow '+JSON.stringify(dimensions));
}
async function waitForCount(page,count){
 await page.waitForFunction(n=>document.querySelector('#fileCount')?.textContent.trim()===String(n),count,{timeout:45000});
}
async function choose(page,items){
 await page.locator('#documentFileInput').setInputFiles(items);
 await waitForCount(page,items.length);
 assert.equal(await page.locator('#analysisError').isVisible(),false);
 const low=await page.locator('#riskBanner').evaluate(el=>el.classList.contains('low'));
 assert.equal(await page.locator('#riskBanner .risk-check').isVisible(),low);
 assert.equal(await page.locator('#riskBanner .risk-alert').isVisible(),!low);
}
async function downloadAfter(page,trigger){
 const pending=page.waitForEvent('download',{timeout:45000});
 await trigger();
 const download=await pending;
 const downloaded=await download.path();
 assert.ok(downloaded,'Browser download missing path');
 return {name:download.suggestedFilename(),buffer:fs.readFileSync(downloaded)};
}
async function decodeComparison(page,source,clean,mimeType){
 return page.evaluate(async({before,after,mimeType})=>{
  const bitmap=async base64=>{
   const bin=atob(base64),bytes=new Uint8Array(bin.length);
   for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
   const object=await createImageBitmap(new Blob([bytes],{type:mimeType}),{imageOrientation:'from-image'});
   const canvas=document.createElement('canvas');canvas.width=object.width;canvas.height=object.height;
   canvas.getContext('2d').drawImage(object,0,0);object.close();
   return {width:canvas.width,height:canvas.height,pixels:Array.from(canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data)};
  };
  const a=await bitmap(before),b=await bitmap(after);
  return {width:a.width,height:a.height,otherWidth:b.width,otherHeight:b.height,equal:a.pixels.length===b.pixels.length&&a.pixels.every((v,i)=>v===b.pixels[i])};
 },{before:source.toString('base64'),after:clean.toString('base64'),mimeType});
}
async function singleLossless(browser,kind){
 const a=await open(browser,'dist/index.html','en-US',{width:1360,height:900}),page=a.page;
 try{
  const name=kind==='jpeg'?'control.jpg':kind==='png'?'control.png':'orientation-6.webp';
  await choose(page,[input(name)]);
  assert.equal(await page.locator('#photoName').innerText(),name);
  await page.locator('#cleanButton').click();
  assert.equal(await page.locator('#losslessClean').isEnabled(),true);
  await page.locator('#losslessClean').click();
  await page.locator('#verifyDialog').waitFor({state:'visible',timeout:45000});
  assert.ok((await page.locator('#verifyList').innerText()).includes('SHA-256'));
  // Deliberately enter a wrong extension. The resulting bytes and name must agree.
  await page.locator('#cleanFileName').fill('share-wrong-extension.txt');
  const out=await downloadAfter(page,()=>page.locator('#downloadCleanButton').click());
  assert.equal(await page.locator('#downloadCleanButton').isDisabled(),true);
  assert.equal(await page.locator('#downloadCleanButton').innerText(),'Download started');
  await page.locator('#cleanFileName').fill('another-copy');
  assert.equal(await page.locator('#downloadCleanButton').isEnabled(),true);
  const ext=kind==='jpeg'?'.jpg':kind==='png'?'.png':'.webp';
  assert.equal(out.name,'share-wrong-extension'+ext);
  const bytes=out.buffer;
  assert.ok(bytes.length>100,'Empty or truncated output');
  const compare=await decodeComparison(page,fixture(name),bytes,originalMime(name));
  assert.ok(compare.equal,'Lossless clean altered pixels: '+name+' '+JSON.stringify(compare));
  await noHorizontalOverflow(page,'single '+kind);
  console.log('PASS lossless '+kind+': '+bytes.length+' bytes, original pixels preserved');
 }catch(e){await page.screenshot({path:path.join(evidence,'failure-lossless-'+kind+'.png')}).catch(()=>{});throw e}
 finally{await finished(a,'lossless '+kind)}
}
async function deepCleanBrowser(browser){
 const a=await open(browser,'dist/index.html','en-US',{width:1280,height:850}),page=a.page;
 try{
  await choose(page,[input('control.jpg')]);
  await page.locator('#cleanButton').click();
  await page.locator('#deepClean').click();
  await page.locator('#verifyDialog').waitFor({state:'visible',timeout:45000});
  const out=await downloadAfter(page,()=>page.locator('#downloadCleanButton').click());
  assert.ok(out.name.endsWith('.jpg'));
  assert.equal(out.buffer[0],255);assert.equal(out.buffer[1],216);
  const after=await page.evaluate(async b64=>{
   const data=Uint8Array.from(atob(b64),s=>s.charCodeAt(0));
   const bm=await createImageBitmap(new Blob([data],{type:'image/jpeg'}));
   const r={width:bm.width,height:bm.height};bm.close();return r;
  },out.buffer.toString('base64'));
  assert.ok(after.width>0&&after.height>0);
  console.log('PASS Deep Clean JPEG: browser re-encoded and downloaded');
 }catch(e){await page.screenshot({path:path.join(evidence,'failure-deep.png')}).catch(()=>{});throw e}
 finally{await finished(a,'deep clean')}
}
async function batchBrowser(browser,count=3){
 const a=await open(browser,'dist/index.html','en-US',{width:1360,height:900}),page=a.page;
 try{
  const types=['control.jpg','control.png','orientation-6.webp'];
  const items=Array.from({length:count},(_,i)=>input(types[i%types.length],('photo-'+String(i).padStart(3,'0')+'.'+types[i%types.length].split('.').at(-1))));
  await choose(page,items);
  const out=await downloadAfter(page,()=>page.locator('#batchCleanButton').click());
  assert.equal(out.name,'photo-privacy-clean.zip');
  const entries=fflate.unzipSync(new Uint8Array(out.buffer));
  const names=Object.keys(entries).sort();
  assert.equal(names.length,count,'ZIP entry count');
  assert.equal(new Set(names).size,count,'ZIP names must remain unique');
  for(const [name,bytes] of Object.entries(entries)){
   assert.ok(bytes.length>100,'ZIP entry unexpectedly empty: '+name);
   if(name.endsWith('.jpg')){assert.equal(bytes[0],255);assert.equal(bytes[1],216)}
   else if(name.endsWith('.png'))assert.deepEqual(Array.from(bytes.subarray(0,4)),[137,80,78,71]);
   else if(name.endsWith('.webp'))assert.equal(Buffer.from(bytes).toString('ascii',8,12),'WEBP');
   else assert.fail('Unexpected ZIP output format '+name);
  }
  assert.equal(await page.locator('#batchError').isVisible(),false);
  console.log('PASS batch ZIP '+count+' real photos, verified ZIP entries and no overwrite');
 }catch(e){await page.screenshot({path:path.join(evidence,'failure-batch-'+count+'.png')}).catch(()=>{});throw e}
 finally{await finished(a,'batch '+count)}
}
async function corruptedFile(browser){
 const a=await open(browser,'dist/index.html','ja-JP',{width:390,height:844}),page=a.page;
 try{
  const picker=page.locator('#documentFileInput'),warning=page.locator('#analysisError');
  const heic=fs.readFileSync(path.resolve(__dirname,'../tests/fixtures/solid-green.heic'));
  await picker.setInputFiles({name:'partial.heic',mimeType:'image/heic',buffer:heic.subarray(0,44)});
  await warning.waitFor({state:'visible',timeout:30000});
  assert.match(await warning.innerText(),/判定できません.*partial\.heic/);
  assert.equal(await page.locator('#fileCount').innerText(),'0');
  assert.equal(await page.locator('#workspace').isVisible(),false);
  await page.locator('#dismissAnalysisErrors').click();
  assert.equal(await warning.isVisible(),false);
  assert.ok(await page.locator('#dropZone').evaluate(el=>el===document.activeElement));
  await choose(page,[input('control.png')]);
  await picker.setInputFiles({name:'broken.jpg',mimeType:'image/jpeg',buffer:Buffer.from([255,216,0,1,2,3])});
  await warning.waitFor({state:'visible'});
  await picker.setInputFiles(input('control.jpg'));
  await waitForCount(page,2);
  assert.match(await warning.innerText(),/判定できません.*broken\.jpg/);
  await page.locator('#langButton').click();
  assert.match(await warning.innerText(),/unavailable.*broken\.jpg/);
  await page.locator('#dismissAnalysisErrors').press('Enter');
  assert.equal(await warning.isVisible(),false);
  assert.ok(await page.locator('#addButton').evaluate(el=>el===document.activeElement));
  assert.equal(await page.locator('#fileList .file-item').count(),2);
  assert.equal(await page.locator('#photoName').innerText(),'control.png');
  console.log('PASS incomplete HEIC and broken JPEG stay unscored, warnings survive imports and language changes until dismissed');
 }catch(e){await page.screenshot({path:path.join(evidence,'failure-corrupt.png')}).catch(()=>{});throw e}
 finally{await finished(a,'corrupt file')}
}
async function inspectionFeedback(browser,viewport){
 const a=await open(browser,'dist/index.html','ja-JP',viewport),page=a.page;
 try{
  await choose(page,[input('control.jpg'),input('no-metadata.png')]);
  const more=page.locator('.batch-more > summary');
  await more.click();
  // Measure before Playwright can scroll a clipped menu action into view.
  assert.equal(await page.evaluate(()=>scrollY),0);
  for(const id of ['shareBatchSummary','batchReportButton']){
   assert.ok(await page.locator('#'+id).evaluate(el=>{
    const r=el.getBoundingClientRect();
    return r.top>=0&&r.left>=0&&r.bottom<=innerHeight&&r.right<=innerWidth&&
     el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
   }),id+' must be visible and reachable at '+viewport.width+'px');
  }
  await page.keyboard.press('Escape');
  assert.ok(await more.evaluate(el=>el===document.activeElement));
  const count=page.locator('#metaCount'),toggle=page.locator('#sensitiveOnly'),search=page.locator('#metaSearch');
  const rowCount=()=>page.locator('#metadataGroups tr').count();
  const sensitive=await rowCount();
  await toggle.uncheck();
  const total=await rowCount();
  assert.ok(sensitive>0&&sensitive<total);
  assert.ok((await page.locator('.file-item.active .file-meta').innerText()).includes('全'+total+'件'));
  await toggle.check();
  assert.equal(await count.innerText(),'全'+total+'件中'+sensitive+'件を表示');
  await search.fill('nonexistent-test-tag');
  assert.equal(await count.innerText(),'全'+total+'件中0件を表示');
  assert.match(await page.locator('.no-meta').innerText(),/条件に一致/);
  await search.clear();
  for(const ja of [true,false]){
   if(!ja)await page.locator('#langButton').click();
   const labels=await page.locator('#exposureList .severity').allTextContents();
   assert.deepEqual(new Set(labels),new Set(ja?['重要','要確認','参考']:['HIGH','CHECK','INFO']));
   const flags=await page.locator('.meta-table .meta-sensitive').allTextContents();
   assert.equal(flags.length,sensitive);
   assert.ok(flags.every(x=>x===(ja?'要注意':'privacy')));
   for(const id of ['cleanDialog','verifyDialog','helpDialog']){
    assert.equal(await page.locator('[data-close="'+id+'"]').getAttribute('aria-label'),ja?'閉じる':'Close');
   }
   const filters=await page.locator('[data-i18n="helpFilters"]').textContent();
   assert.ok(filters.includes(await page.locator('#showGpsPhotos span').innerText()));
  }
  assert.equal(await count.innerText(),'Showing '+sensitive+' of '+total+' tags');
  await page.locator('.file-item').nth(1).click();
  assert.match(await count.innerText(),/^Showing 0 of [1-9]\d* tags$/);
  assert.match(await page.locator('.no-meta').innerText(),/Sensitive only/);
  await toggle.uncheck();
  assert.ok(await rowCount()>0);
  await noHorizontalOverflow(page,'inspection feedback');
  console.log('PASS batch menu geometry, localized findings and filtered tag counts at '+viewport.width+'px');
 }finally{await finished(a,'inspection feedback')}
}
async function mobileBrowser(browser,width,height){
 const label='mobile-'+width+'x'+height;
 const a=await open(browser,'dist/index.html','ja-JP',{width,height}),page=a.page;
 try{
  await noHorizontalOverflow(page,label+' initial');
  await choose(page,[input('control.png','長いファイル名'.repeat(15)+'.png')]);
  await noHorizontalOverflow(page,label+' loaded');
  await page.screenshot({path:path.join(evidence,label+'-loaded.png')});
  await page.locator('#helpButton').click();
  const help=page.locator('#helpDialog');
  assert.equal(await help.isVisible(),true);
  assert.equal(await help.locator('.help-more').count(),3);
  await help.locator('.help-more').nth(0).locator('summary').click();
  await help.locator('.help-more').nth(1).locator('summary').click();
  await help.locator('.dialog-body').evaluate(el=>{el.scrollTop=el.scrollHeight});
  await noHorizontalOverflow(page,label+' expanded help');
  await page.keyboard.press('Escape');assert.equal(await help.isVisible(),false);
  await page.locator('#cleanButton').click();
  await noHorizontalOverflow(page,label+' clean dialog');
  await page.keyboard.press('Escape');
  await page.locator('#clearButton').click();
  assert.equal(await page.locator('#clearDialog').isVisible(),true);
  await page.locator('#confirmClear').click();
  await waitForCount(page,0);
  assert.equal(await page.locator('#workspace').isVisible(),false);
  await noHorizontalOverflow(page,label+' cleared');
  console.log('PASS mobile '+width+'x'+height+' long filename, help, clean dialog, clear');
 }catch(e){await page.screenshot({path:path.join(evidence,'failure-'+label+'.png')}).catch(()=>{});throw e}
 finally{await finished(a,label)}
}
async function selfExtractBrowser(browser){
 const a=await open(browser,'dist/index.self-extract.html','en-US',{width:393,height:852}),page=a.page;
 try{
  await choose(page,[input('control.png')]);
  await page.locator('#cleanButton').click();
  await page.locator('#losslessClean').click();
  await page.locator('#verifyDialog').waitFor({state:'visible',timeout:45000});
  const out=await downloadAfter(page,()=>page.locator('#downloadCleanButton').click());
  assert.ok(out.buffer.length>100);assert.ok(out.name.endsWith('.png'));
  await noHorizontalOverflow(page,'self-extract');
  console.log('PASS self-extracting HTML file:// upload, clean, verify, download');
 }catch(e){await page.screenshot({path:path.join(evidence,'failure-self-extract.png')}).catch(()=>{});throw e}
 finally{await finished(a,'self-extract')}
}
async function filtersAndSummary(browser,lang,viewport){
 const a=await open(browser,'dist/index.html',lang,viewport),page=a.page;
 const json=async(btn,menu)=>{
  await page.locator(menu+' > summary').click();
  const report=await downloadAfter(page,()=>page.locator(btn).click());
  await page.locator(menu+' > summary').evaluate(el=>el.focus());
  return {...report,json:JSON.parse(report.buffer.toString('utf8'))};
 };
 const batchMenu='.batch-more',photoMenu='.hero-actions .action-menu';
 try{
  const png='SYNTHETIC-plain.png',jpg='SYNTHETIC-private-name.jpg';
  await choose(page,[input('no-metadata.png',png),input('control.jpg',jpg)]);
  assert.equal(await page.locator('#gpsCount').innerText(),'1');
  assert.equal(await page.locator('#riskyCount').innerText(),'1');
  await page.locator('#showReviewPhotos').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#showReviewPhotos').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#photoName').innerText(),png,'filter must not change selection');
  assert.equal(await page.locator('#fileList .file-item').count(),1);
  assert.equal(await page.locator('#fileList .file-name').innerText(),jpg);
  assert.ok(await page.locator('#photoFilterNote').isVisible());
  await page.locator('#showGpsPhotos').click();
  assert.equal(await page.locator('#showGpsPhotos').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#showReviewPhotos').getAttribute('aria-pressed'),'false');
  const before=await json('#shareBatchSummary',batchMenu);
  assert.equal(before.name,'photo-inspection-summary.json');assert.deepEqual(before.json.originals,{inspected:2,needsReview:1,locationDetected:1});
  assert.deepEqual(before.json.latestIndividualCopies,{notVerified:2,noSupportedFindings:0,supportedFindingsRemain:0,originalLocationNotDetected:0});
  const detailed=await json('#batchReportButton',batchMenu);
  assert.equal(detailed.json.files.length,2);assert.equal(detailed.json.files[1].file.name,jpg);
  assert.match(detailed.buffer.toString('utf8'),/QA_SYNTHETIC_CREATOR|QA Synthetic Camera/);
  const zip=await downloadAfter(page,()=>page.locator('#batchCleanButton').click());
  assert.deepEqual(Object.keys(fflate.unzipSync(new Uint8Array(zip.buffer))).sort(),['SYNTHETIC-plain-clean.png','SYNTHETIC-private-name-clean.jpg']);
  const afterZip=await json('#shareBatchSummary',batchMenu);
  assert.deepEqual(afterZip.json,before.json,'batch ZIP must not claim an individual copy was verified');
  await page.locator('#fileList .file-item').click();
  assert.equal(await page.locator('#photoName').innerText(),jpg);
  assert.equal(await page.locator('#fileList .file-item').getAttribute('aria-current'),'true');
  await page.locator('#cleanButton').click();await page.locator('#losslessClean').click();
  await page.locator('#verifyDialog').waitFor({state:'visible'});
  const cleaned=await downloadAfter(page,()=>page.locator('#downloadCleanButton').click());
  assert.ok(cleaned.name.endsWith('.jpg'));await page.locator('#verifyDialog [data-close]').click();
  const one=await json('#sharePhotoSummary',photoMenu);
  assert.deepEqual(one.json.originals,{inspected:1,needsReview:1,locationDetected:1});
  assert.deepEqual(one.json.latestIndividualCopies,{notVerified:0,noSupportedFindings:1,supportedFindingsRemain:0,originalLocationNotDetected:1});
  const all=await json('#shareBatchSummary',batchMenu);
  assert.deepEqual(all.json.latestIndividualCopies,{notVerified:1,noSupportedFindings:1,supportedFindingsRemain:0,originalLocationNotDetected:1});
  for(const list of [before,one,all]){
   const s=list.buffer.toString('utf8');assert.doesNotMatch(s,/SYNTHETIC|2000:01|0\.000000|sha256|date|file|author/i);
   assert.deepEqual(Object.keys(list.json),['report','schemaVersion','originals','latestIndividualCopies']);
  }
  await page.locator('#showAllPhotos').click();
  assert.equal(await page.locator('#fileList .file-item').count(),2);
  assert.equal(await page.locator('#photoFilterNote').isVisible(),false);
  assert.equal(await page.locator('#photoName').innerText(),jpg);
  await page.locator('#showGpsPhotos').click();
  await page.locator('.hero-actions .action-menu > summary').click();
  await page.locator('#removeButton').click();await page.locator('#confirmRemove').click();
  assert.equal(await page.locator('#fileList .file-item').count(),0);
  assert.equal(await page.locator('#showGpsPhotos').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#photoName').innerText(),png);
  await page.locator('#showGpsPhotos').click();
  assert.equal(await page.locator('#showAllPhotos').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#fileList .file-item').count(),1);
  await noHorizontalOverflow(page,'count filters and summary');
  console.log('PASS filters/shareable summary '+lang+' '+viewport.width+'px: redaction, selection, scope, ZIP naming, clear/recovery');
 }catch(e){await page.screenshot({path:path.join(evidence,'failure-filters-'+lang+'.png')}).catch(()=>{});throw e}
 finally{await finished(a,'filters and shareable summary '+lang)}
}
async function main(){
 const browser=await chromium.launch();
 try{
  for(const kind of ['jpeg','png','webp'])await singleLossless(browser,kind);
  await deepCleanBrowser(browser);
  await batchBrowser(browser,3);
  await batchBrowser(browser,30);
  await corruptedFile(browser);
  for(const viewport of [{width:1360,height:900},{width:390,height:844}])await inspectionFeedback(browser,viewport);
  for(const [w,h] of [[320,568],[393,852]])await mobileBrowser(browser,w,h);
  await selfExtractBrowser(browser);
  await filtersAndSummary(browser,'en-US',{width:1280,height:850});
  await filtersAndSummary(browser,'ja-JP',{width:320,height:568});
 }finally{await browser.close()}
 console.log('PASS all actual-browser photo workflow regressions');
}
main().catch(e=>{console.error(e);process.exitCode=1});
