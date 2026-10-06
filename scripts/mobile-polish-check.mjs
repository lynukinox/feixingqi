import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {createGameServer} from '../server/index.js';
const server=createGameServer(),address=await server.listen(0),browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const p=await browser.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 for(const size of [{width:320,height:740},{width:390,height:844},{width:844,height:390},{width:1440,height:1000}]){
  await p.setViewportSize(size);await p.goto(`http://127.0.0.1:${address.port}`);await expect(p.locator('#new-game')).toBeVisible();assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`overflow ${size.width}`);
  assert.equal(await p.locator('#new-game').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(35, 54, 74)');
  await p.locator('#online-open').click();await expect(p.locator('#online-dialog')).toBeVisible();assert.equal(await p.locator('#room-create').evaluate(el=>getComputedStyle(el).color),'rgb(255, 250, 242)');
  if(size.width<=760)assert.equal(await p.locator('#online-name').evaluate(el=>getComputedStyle(el).fontSize),'16px');
  const rect=await p.locator('#online-dialog').boundingBox();assert.ok(rect.width<=size.width&&rect.height<=size.height);await p.locator('#online-dialog .close').click();
  if(size.width===390){await p.screenshot({path:'artifacts/mobile-dark-home.png',fullPage:true});await p.locator('#new-game').click();await p.locator('#game-rules').selectOption('skills');await p.locator('#setup-form [type=submit]').click();await p.locator('.control-panel').screenshot({path:'artifacts/mobile-dark-controls.png'});await p.locator('#idea-submit-open').click();await p.locator('#skill-ideas-dialog').screenshot({path:'artifacts/mobile-dark-dialog.png'});}
 }
 assert.deepEqual(errors,[]);console.log('PASS: 320/390 phone, landscape and desktop widths, dark controls, dialog bounds, mobile input sizes and working setup/creative entry.');
}finally{await browser.close();await server.close();}
