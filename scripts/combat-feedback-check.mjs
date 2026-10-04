import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {createGameServer} from '../server/index.js';
const server=createGameServer({turnMs:600000,rollDie:()=>1}),address=await server.listen(0),browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const a=await browser.newPage({viewport:{width:390,height:844}}),b=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
 for(const p of [a,b]){p.on('pageerror',e=>errors.push(e.message));await p.goto(`http://127.0.0.1:${address.port}`);await p.locator('#online-open').click();}
 await a.locator('#online-rules').selectOption('skills');await a.locator('#room-create').click();await expect(a.locator('#room-card')).toBeVisible();const r=[...server.rooms.values()][0];await b.locator('#room-code').fill(r.code);await b.locator('#room-join').click();await a.locator('#room-start').click();
 r.state.players[0].pieces=[8,20,40,-1];r.state.players[0].shields=[true,false,false,false];r.state.players[0].cruise=[false,true,false,false];r.state.players[1].pieces=[35,42,-1,-1];r.state.bombs=[{id:'visual',owner:0,cell:18,remaining:1}];r.state.barriers=[4];await a.reload();await expect(a.locator('.board-legend')).toBeVisible();await a.waitForTimeout(350);await a.locator('.board-panel').screenshot({path:'artifacts/combat-feedback-mobile.png'});
 await a.locator('#roll').click();await a.locator('[data-piece="0"]').click();await expect.poll(()=>r.state.players[1].pieces[0]).toBe(-1);await a.waitForTimeout(900);assert.deepEqual(errors,[]);assert.equal(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);console.log('PASS: mobile shield/cruise/bomb display and capture feedback without runtime errors.');
}finally{await browser.close();await server.close();}
