import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {createGameServer} from '../server/index.js';
const server=createGameServer({turnMs:600000,cardRandom:()=>0}),address=await server.listen(0),browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const a=await browser.newPage({viewport:{width:390,height:844}}),b=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
 for(const p of [a,b]){p.on('pageerror',e=>errors.push(e.message));await p.goto(`http://127.0.0.1:${address.port}`);await p.locator('#online-open').click();}
 await a.locator('#online-rules').selectOption('skills');await a.locator('#room-create').click();await expect(a.locator('#room-card')).toBeVisible();const r=[...server.rooms.values()][0];await b.locator('#room-code').fill(r.code);await b.locator('#room-join').click();
 await a.locator('.room-management summary').click();await a.locator('#host-transfer').click();await b.locator('#room-start').click();
 r.state.players[0].hand=['dice','shield','triple','double','cruise','dice'];r.state.players[0].completedTurns=2;await a.reload();await expect(a.locator('.skill-round')).toContainText('再完成 2 个自己的完整回合');
 await a.locator('.skill-hand').evaluate(el=>{el.scrollLeft=130;window.savedHand=el;window.savedCard=el.querySelector('[data-kind=shield]');});
 await a.locator('[data-card="5"]').click();await expect(a.locator('#card-dialog')).toBeVisible();await b.locator('#room-summary').click();await b.locator('.room-management summary').click();await b.locator('#host-transfer').click();await expect(a.locator('#card-dialog')).toBeVisible();
 await a.locator('#card-dialog [type=submit]').click();await expect.poll(()=>r.state.players[0].hand.length).toBe(5);await expect(a.locator('#card-dialog')).not.toBeVisible();
 assert.equal(await a.evaluate(()=>window.savedHand===document.querySelector('.skill-hand')&&window.savedCard===document.querySelector('[data-kind=shield]')),true);
 assert.ok(await a.locator('.skill-hand').evaluate(el=>el.scrollLeft)>0);
 await a.locator('[data-card="0"]').click();await expect(a.locator('#card-dialog')).toBeVisible();
 // Actual board changes invalidate options while unrelated room updates do not.
 r.state.players[0].pieces[0]=12;await b.locator('#room-lobby-dialog .close').click();await b.reload();await expect(a.locator('#card-dialog')).not.toBeVisible();
 assert.deepEqual(errors,[]);await a.locator('#skills-panel').screenshot({path:'artifacts/hand-stability-mobile.png'});console.log('PASS: individual refill counter, unrelated room changes preserve selection, actual board changes cancel selection, reused hand/card nodes and scroll after use.');
}finally{await browser.close();await server.close();}
