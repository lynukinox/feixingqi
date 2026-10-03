import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {createGameServer} from '../server/index.js';
import {createState} from '../src/engine.js';
const server=createGameServer({rollDie:()=>1,turnMs:600000,cardRandom:()=>0}),address=await server.listen(0),browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const a=await browser.newPage({viewport:{width:390,height:844}}),b=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
 for(const p of [a,b]){p.on('pageerror',e=>errors.push(e.message));await p.goto(`http://127.0.0.1:${address.port}`);await p.locator('#online-open').click();}
 await a.locator('#online-rules').selectOption('skills');await a.locator('#room-create').click();await expect(a.locator('#room-card')).toBeVisible();
 const r=[...server.rooms.values()][0];await b.locator('#room-code').fill(r.code);await b.locator('#room-join').click();await a.locator('#room-start').click();
 r.state=createState({rules:'skills',mode:'local',count:2,rng:()=>0});r.state.players[0].pieces=[10,-1,-1,-1];r.state.players[0].hand=['bomb'];r.state.players[1].pieces=[36,-1,-1,-1];r.state.players[1].hand=[];r.event=null;
 for(const p of [a,b]){await p.reload();await expect(p.locator('#room-card')).toBeVisible();}await a.waitForTimeout(200);
 await a.locator('[data-kind=bomb][data-card]').click();await expect(a.locator('#card-dialog h2')).toHaveText('定时炸弹');
 await a.locator('#pick-on-board').click();await expect(a.locator('#target-hint')).toContainText('飞机保留');
 await a.locator('#board-targets .target-plane').click();await expect(a.locator('#board-targets .range-cell')).toHaveCount(11);
 await a.locator('#board-targets .target-plane').click();await a.locator('#card-dialog [type=submit]').click();
 await expect(a.locator('.bomb-countdown')).toContainText('10 号格 · 3 回合');assert.equal(r.state.bombs.length,1);assert.equal(r.state.players[0].pieces[0],10);
 await b.reload();await expect(b.locator('#room-card')).toBeVisible();assert.equal(r.state.bombs[0].remaining,3);
 await a.waitForTimeout(1900);await a.locator('#board').screenshot({path:'artifacts/bomb-mobile.png'});
 r.state.bombs[0].remaining=1;r.state.players[0].pieces=[-1,-1,-1,-1];r.state.monsters=[{owner:2,cell:9,kills:0}];
 await a.locator('#roll').click();await expect.poll(()=>r.state.bombs.length).toBe(0);
 await expect(b.locator('.table-hand strong').nth(1)).toContainText('1');assert.equal(r.state.monsters.length,0);assert.equal(r.state.players[1].pieces[0],-1);
 await a.waitForTimeout(1200);await b.reload();await expect(b.locator('#room-card')).toBeVisible();await b.waitForTimeout(200);
 assert.deepEqual(errors,[]);console.log('PASS: phone card art, board target/range picker, countdown, peer reconnect, explosion and compensation synchronize without page errors.');
}finally{await browser.close();await server.close();}
