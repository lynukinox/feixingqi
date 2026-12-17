import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {createGameServer} from '../server/index.js';
import {createState} from '../src/engine.js';
const server=createGameServer({rollDie:()=>1,turnMs:600000}),address=await server.listen(0),browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const a=await browser.newPage({viewport:{width:390,height:844}}),b=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
 for(const p of [a,b]){p.on('pageerror',e=>errors.push(e.message));await p.goto(`http://127.0.0.1:${address.port}`);await p.locator('#online-open').click();}
 await a.locator('#online-rules').selectOption('skills');await a.locator('#room-create').click();await expect(a.locator('#room-card')).toBeVisible();
 const r=[...server.rooms.values()][0];await b.locator('#room-code').fill(r.code);await b.locator('#room-join').click();await a.locator('#room-start').click();
 r.state=createState({rules:'skills',mode:'local',count:2,rng:()=>0});r.state.players[0].pieces=[5,10,-1,-1];r.state.players[0].hand=['sacrifice'];r.state.players[1].pieces=[32,32,-1,-1];r.state.players[1].hand=[];r.event=null;
 for(const p of [a,b]){await p.reload();await expect(p.locator('.seat-connection')).toHaveText(['在线','在线']);}await a.waitForTimeout(200);await expect(a.locator('[data-card="0"]')).toBeEnabled();
 await a.locator('[data-card="0"]').click();await expect(a.locator('#card-dialog h2')).toHaveText('奶龙变身');await a.locator('#card-dialog [type=submit]').click();
 await expect(a.locator('[data-card]')).toHaveCount(0);assert.equal(r.state.monsters.length,1);assert.equal(r.state.players[0].pieces[0],5);
 await b.reload();await expect(b.locator('.seat-connection')).toHaveText(['在线','在线']);assert.equal(r.state.monsters[0].cell,4);
 await a.locator('#board').scrollIntoViewIfNeeded();await a.locator('#board').screenshot({path:'artifacts/sacrifice-mobile.png'});
 await a.locator('#roll').click();await expect(a.locator('[data-piece="0"]')).toContainText('奶龙');await a.locator('[data-piece="0"]').click();await expect.poll(()=>r.state.monsters.length).toBe(0);await expect(a.locator('#status')).not.toHaveText('飞机正在航线上飞行');
 assert.equal(r.state.players[0].pieces[0],6);assert.equal(r.state.monsters.length,0);assert.equal(r.state.players[0].stats.captures,2);assert.equal(r.state.players[0].hand.length,2);assert.deepEqual(r.state.players[1].pieces,[-1,-1,-1,-1]);
 await expect(a.locator('.table-hand strong').first()).toContainText('2');await expect(b.locator('.table-hand strong').first()).toContainText('2');assert.deepEqual(errors,[]);
 console.log('PASS: two phone clients summon, retain monster on reconnect, animate and settle two kills with owner rewards.');
}finally{await browser.close();await server.close();}
