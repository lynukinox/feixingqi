import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {createGameServer} from '../server/index.js';
const server=createGameServer({turnMs:600000,cardRandom:()=>0}),address=await server.listen(0),browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const a=await browser.newPage({viewport:{width:390,height:844}}),b=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
 for(const p of [a,b]){p.on('pageerror',e=>errors.push(e.message));await p.goto(`http://127.0.0.1:${address.port}`);}
 await a.locator('#new-game').click();await a.locator('#game-rules').selectOption('skills');await a.locator('#local-card-pool summary').click();await a.locator('#local-card-pool [data-clear]').click();await a.locator('#setup-form [type=submit]').click();await expect(a.locator('#local-card-pool .pool-error')).toContainText('至少');
 await a.locator('#local-card-pool input[value=shield]').check();await a.locator('#setup-form [type=submit]').click();await expect(a.locator('[data-card][data-kind=shield]')).toHaveCount(2);
 await a.locator('#rules').click();await a.locator('[data-guide=cards]').click();await expect(a.locator('#pool-probabilities')).toContainText('本局启用 1 种卡');await expect(a.locator('#guide-list [data-kind=shield] small')).toHaveText('100.00%');await a.locator('#rules-dialog .close').click();
 await a.locator('#online-open').click();await a.locator('#online-rules').selectOption('skills');await a.locator('#online-card-pool summary').click();await a.locator('#online-card-pool [data-clear]').click();await a.locator('#room-create').click();assert.equal(server.rooms.size,0);
 await a.locator('#online-card-pool input[value=dice]').check();await a.locator('#online-card-pool input[value=shield]').check();await a.locator('#online-card-pool').screenshot({path:'artifacts/card-pool-mobile.png'});await a.locator('#room-create').click();await expect(a.locator('#room-card')).toBeVisible();const room=[...server.rooms.values()][0];
 await b.locator('#online-open').click();await b.locator('#room-code').fill(room.code);await b.locator('#room-join').click();await expect(b.locator('.room-card-pool')).toContainText('2 种：定点骰子、护盾');await a.locator('#room-start').click();
 await b.reload();await expect(b.locator('.room-card-pool')).toContainText('定点骰子、护盾');assert.deepEqual(room.state.cardPool,['dice','shield']);assert.deepEqual(errors,[]);console.log('PASS: phone local/online selection, empty-pool guard, actual draw odds and peer/reconnect pool visibility.');
}finally{await browser.close();await server.close();}
