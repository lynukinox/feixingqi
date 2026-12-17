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
 r.state=createState({rules:'skills',mode:'local',count:2,rng:()=>0});r.state.players[0].pieces=[10,-1,-1,-1];r.state.players[0].hand=['bomb'];r.state.players[1].pieces=[38,-1,-1,-1];r.state.players[1].hand=[];r.event=null;
 r.state.monsters=[{owner:2,cell:14,kills:0}];
 r.state.barriers=[17,18];r.state.barrierOwners={17:0,18:2};
 for(const p of [a,b]){await p.reload();await expect(p.locator('.seat-connection')).toHaveText(['在线','在线']);}
 await a.locator('[data-kind=bomb][data-card]').click();await expect(a.locator('#card-dialog h2')).toHaveText('定时炸弹');
 await a.locator('#pick-on-board').click();await expect(a.locator('#target-hint')).toContainText('飞机保留');
 await expect(a.locator('#board-targets .bomb-cell')).toHaveCount(7);
 await a.getByRole('button',{name:'13 号格 · 1 号机前3 格'}).click();await expect(a.locator('#board-targets .range-cell')).toHaveCount(11);
 await a.locator('#board-targets .target-plane').click();await a.locator('#card-dialog [type=submit]').click();
 await expect(a.locator('.bomb-countdown')).toContainText('13 号格 · 2 回合');assert.equal(r.state.bombs.length,1);assert.equal(r.state.players[0].pieces[0],10);
 await a.locator('#roll').click();await a.locator('[data-piece="0"]').click();
 await expect.poll(()=>r.state.bombs[0].remaining).toBe(1);
 await b.reload();await expect(b.locator('.seat-connection')).toHaveText(['在线','在线']);
 await b.locator('#board').screenshot({path:'artifacts/bomb-mobile.png'});
 await b.locator('#roll').click();await b.locator('[data-piece="0"]').click();
 await a.locator('#roll').click();await a.locator('[data-piece="0"]').click();await expect.poll(()=>r.state.bombs.length).toBe(0);
 assert.deepEqual(r.state.barriers,[18]);assert.deepEqual(r.state.barrierOwners,{18:2});
 assert.equal(r.state.players[0].stats.enemyKills,1);
 assert.deepEqual(r.state.players.map(p=>p.stats.destroyed),[1,1]);
 await expect(b.locator('.table-hand strong').nth(1)).toContainText('1');assert.equal(r.state.monsters.length,0);assert.equal(r.state.players[1].pieces[0],-1);
 await b.reload();await expect(b.locator('.seat-connection')).toHaveText(['在线','在线']);
 assert.deepEqual(errors,[]);console.log('PASS: phone card art, board target/range picker, countdown, peer reconnect, explosion and compensation synchronize without page errors.');
}finally{await browser.close();await server.close();}
