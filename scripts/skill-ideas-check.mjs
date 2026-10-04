import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {createGameServer} from '../server/index.js';
const server=createGameServer({turnMs:600000}),address=await server.listen(0),browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const a=await browser.newPage({viewport:{width:390,height:844}}),b=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
 for(const p of [a,b]){p.on('pageerror',e=>errors.push(e.message));await p.goto(`http://127.0.0.1:${address.port}`);await p.locator('#online-open').click();}
 await a.locator('#room-create').click();await expect(a.locator('#room-card')).toBeVisible();const r=[...server.rooms.values()][0];await b.locator('#room-code').fill(r.code);await b.locator('#room-join').click();
 await a.locator('#room-ideas').click();await b.locator('#room-ideas').click();await b.locator('#idea-title').fill('守护接力');await b.locator('#idea-effect').fill('护盾抵挡后，给队友一张卡。每架飞机只触发一次。');await b.locator('#idea-form [type=submit]').click();await expect(a.locator('.skill-idea')).toHaveCount(1);await expect(b.locator('[data-review]')).toHaveCount(0);await a.locator('[data-review]').selectOption('accepted');await expect(b.locator('.skill-idea [data-status]')).toHaveText('已采纳');
 await b.locator('#idea-title').fill('<img src=x onerror=alert(1)>'.slice(0,24));await b.locator('#idea-effect').fill('特殊符号 < > & 应正常显示');await b.locator('#idea-form [type=submit]').click();await expect(a.locator('.skill-idea')).toHaveCount(2);await expect(a.locator('.skill-idea img')).toHaveCount(0);
 const downloadPromise=a.waitForEvent('download');await a.locator('#ideas-export').click();const download=await downloadPromise;assert.ok(download.suggestedFilename().endsWith('.txt'));await download.saveAs('artifacts/skill-ideas-export.txt');
 await a.locator('#skill-ideas-dialog').screenshot({path:'artifacts/skill-ideas-mobile.png'});await b.reload();await b.locator('#room-ideas').click();await expect(b.locator('.skill-idea')).toHaveCount(2);assert.equal(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);console.log('PASS: phone submission, realtime host review, escaping, export and refresh persistence.');
}finally{await browser.close();await server.close();}
