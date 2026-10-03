import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {createGameServer} from '../server/index.js';
const server=createGameServer({turnMs:600000}),address=await server.listen(0),browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const pages=[],errors=[];
 for(let i=0;i<4;i++){const p=await browser.newPage({viewport:{width:390,height:844}});pages.push(p);p.on('pageerror',e=>errors.push(e.message));await p.goto(`http://127.0.0.1:${address.port}`);await p.locator('#online-open').click();}
 const a=pages[0];await a.locator('#online-rules').selectOption('skills2v2');await a.locator('#room-create').click();await expect(a.locator('#room-card')).toBeVisible();const room=[...server.rooms.values()][0];
 for(const p of pages.slice(1)){await p.locator('#room-code').fill(room.code);await p.locator('#room-join').click();}
 await a.locator('#room-start').click();const hands=[['dice'],['missile'],['shield','bomb','sacrifice','triple','retreat','cruise'],['steal']];room.state.players.forEach((p,i)=>p.hand=hands[i]);
 for(let i=0;i<4;i++){await pages[i].reload();await expect(pages[i].locator('.teammate-hand')).toBeVisible();await expect(pages[i].locator('[data-team-card]')).toHaveCount(hands[(i+2)%4].length);assert.deepEqual(await pages[i].locator('[data-team-card]').evaluateAll(nodes=>nodes.map(n=>n.dataset.teamCard)),hands[(i+2)%4]);}
 await a.locator('.teammate-hand').screenshot({path:'artifacts/teammate-hand-mobile.png'});assert.deepEqual(errors,[]);console.log('PASS: four phone views show correct diagonal teammate cards.');
}finally{await browser.close();await server.close();}
