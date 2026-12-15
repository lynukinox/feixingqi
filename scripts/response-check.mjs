import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {createGameServer} from '../server/index.js';
const server=createGameServer({rollDie:()=>2,turnMs:600000});
server.io.on('connection',socket=>socket.use(([event],next)=>['roll','move','card'].includes(event)?setTimeout(next,event==='roll'?1000:500):next()));
const address=await server.listen(0),browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const a=await browser.newPage({viewport:{width:390,height:844}}),b=await browser.newPage();
 for(const p of [a,b]){await p.goto(`http://127.0.0.1:${address.port}`);await p.locator('#online-open').click();}
 await a.locator('#online-rules').selectOption('skills');await a.locator('#room-create').click();await expect(a.locator('#room-card')).toBeVisible();
 const r=[...server.rooms.values()][0];await b.locator('#room-code').fill(r.code);await b.locator('#room-join').click();await a.locator('#room-start').click();await expect(a.locator('#roll')).toBeEnabled();
 await a.locator('.table-hand').first().evaluate(el=>window.originalSeat=el);
 await a.locator('#roll').click();await expect(a.locator('#action-hint')).toHaveText('正在掷骰…');assert.equal(r.state.phase,'roll');
 assert(await a.evaluate(()=>window.originalSeat===document.querySelector('.table-hand')));
 await a.waitForTimeout(450);await expect(a.locator('#dice')).not.toHaveClass(/rolling/);await expect(a.locator('#dice-caption')).toHaveText('等待点数…');assert.equal(r.state.phase,'roll');await expect(a.locator('#roll')).toBeDisabled();
 await expect(a.locator('[data-piece="0"]')).toBeVisible();const before=await a.locator('#board canvas').screenshot();await a.locator('[data-piece="0"]').click();
  await expect(a.locator('#action-hint')).toHaveText('1 号飞机准备出发…');
 await a.waitForTimeout(100);const moving=await a.locator('#board canvas').screenshot();
 assert.equal(r.state.players[0].pieces[0],-1,'The plane stays in the hangar on the server until the delayed launch is accepted');
 assert.notDeepEqual(before,moving,'Plane starts moving before the server response');
 await expect.poll(()=>r.state.players[0].pieces[0]).toBe(0);
 await expect(a.locator('#action-hint')).toBeHidden();await expect(a.locator('#status')).not.toHaveText('飞机正在航线上飞行');
 console.log('PASS: delayed network shows immediate roll/move feedback and retains unchanged seat elements.');
}finally{await browser.close();await server.close();}
