import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {createGameServer} from '../server/index.js';
const server=createGameServer({turnMs:600000}),address=await server.listen(0),browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const a=await browser.newPage({viewport:{width:390,height:844}}),b=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
 for(const p of [a,b]){p.on('pageerror',e=>errors.push(e.message));await p.goto(`http://127.0.0.1:${address.port}`);}
 await a.locator('#history-open').click();await expect(a.locator('.history-empty')).toBeVisible();await a.locator('#history-dialog .close').click();
 await a.locator('#online-open').click();await a.locator('#online-name').fill('甲');await a.locator('#room-create').click();await expect(a.locator('#room-card')).toBeVisible();const r=[...server.rooms.values()][0];
 await b.locator('#online-open').click();await b.locator('#online-name').fill('乙');await b.locator('#room-code').fill(r.code);await b.locator('#room-join').click();
 await a.locator('#host-transfer').click();await expect(b.locator('#room-start')).toBeVisible();await expect(a.locator('#room-start')).toHaveCount(0);await b.locator('#room-start').click();
 r.state.phase='won';r.state.winner=r.state.players[1].id;r.state.endedAt=r.state.startedAt+120000;r.state.players[1].pieces=[56,56,56,56];r.state.players[1].stats.captures=3;
 await b.reload();await expect.poll(()=>b.evaluate(()=>JSON.parse(localStorage.getItem('flight-match-history-v1')||'[]').length)).toBe(1);
 await b.waitForTimeout(2500);await b.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()));await b.locator('#history-open').click();await expect(b.locator('.history-entry')).toHaveCount(1);await expect(b.locator('.history-entry')).toContainText('胜利');await expect(b.locator('.history-entry')).toContainText('2 分 0 秒');await b.locator('.history-entry summary').click();await b.locator('#history-dialog').screenshot({path:'artifacts/history-mobile.png'});
 assert.equal(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);console.log('PASS: mobile history, authoritative finished record, transfer controls and new host start.');
}finally{await browser.close();await server.close();}

