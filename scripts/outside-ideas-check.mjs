import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {createGameServer} from '../server/index.js';
const server=createGameServer(),address=await server.listen(0),browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(`http://127.0.0.1:${address.port}`);
 await page.locator('#idea-submit-open').click();await expect(page.locator('#inbox-submit')).toBeVisible();await page.locator('#inbox-submit [name=name]').fill('新朋友');await page.locator('#inbox-submit [name=title]').fill('轻装出发');await page.locator('#inbox-submit [name=effect]').fill('下一次起飞多前进一格。');await page.locator('#inbox-submit button').click();await expect(page.locator('.skill-idea')).toHaveCount(1);await expect(page.locator('.skill-idea')).toContainText('新朋友');assert.equal(server.rooms.size,0);
 await page.reload();await page.locator('#idea-submit-open').click();await expect(page.locator('.skill-idea')).toHaveCount(1);await page.locator('#inbox-submit [name=name]').fill('新朋友');await page.locator('#inbox-submit [name=title]').fill('备用燃料');await page.locator('#inbox-submit [name=effect]').fill('下一步增加一格。');await page.locator('#inbox-submit button').click();await expect(page.locator('.skill-idea')).toHaveCount(2);assert.equal(server.rooms.size,0);assert.deepEqual(errors,[]);console.log('PASS: first-time outside-room submission, persistent author inbox access and repeat submission after reload.');
}finally{await browser.close();await server.close();}
