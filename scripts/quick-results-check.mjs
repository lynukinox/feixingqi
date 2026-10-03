import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {createGameServer} from '../server/index.js';
const server=createGameServer({turnMs:600000,cardRandom:()=>0}),address=await server.listen(0),browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const pages=await Promise.all([browser.newPage({viewport:{width:390,height:844}}),browser.newPage({viewport:{width:390,height:844}})]),[a,b]=pages,errors=[];
 for(const p of pages){p.on('pageerror',e=>errors.push(e.message));await p.goto(`http://127.0.0.1:${address.port}`);}
 await a.locator('#new-game').click();await a.locator('#game-goal').selectOption('3');await a.locator('#game-rules').selectOption('skills');await a.locator('#setup-form [type=submit]').click();await expect(a.locator('#mode-label')).toContainText('快速局');
 for(const p of pages)await p.locator('#online-open').click();await a.locator('#online-rules').selectOption('skills');await a.locator('#online-goal').selectOption('3');await a.locator('#room-create').click();await expect(a.locator('#room-card')).toContainText('快速局');
 const room=[...server.rooms.values()][0];await b.locator('#room-code').fill(room.code);await b.locator('#room-join').click();await expect(b.locator('#room-card')).toContainText('3 架获胜');await a.locator('#room-start').click();
 room.state.players[0].pieces=[56,55,55,-1];room.state.players[0].hand=['dice','dice'];room.state.players[0].stats.skillKills={missile:2,bomb:1};room.state.startedAt=Date.now()-125000;
 for(const p of pages){await p.reload();await expect(p.locator('#mode-label')).toContainText('快速局');}await a.waitForTimeout(200);
 await a.locator('[data-card="0"]').click();await a.locator('#card-dialog [type=submit]').click();await expect(a.locator('.point-player')).toContainText('2 / 3');await expect(b.locator('.point-player')).toContainText('2 / 3');
 await a.locator('[data-card="0"]').click();await a.locator('#card-dialog [type=submit]').click();await expect(a.locator('#win-dialog')).toBeVisible({timeout:8000});await expect(b.locator('#win-dialog')).toBeVisible({timeout:8000});
 assert.equal(room.state.phase,'won');assert.equal(room.state.players[0].pieces[3],-1);await expect(a.locator('.result-overview')).toContainText('2 分');await expect(a.locator('#match-results')).toContainText('3/3');await expect(a.locator('.result-skill-stats')).toContainText('爆爆爆2');await expect(a.locator('.result-skill-stats')).toContainText('定时炸弹1');
 await a.locator('#win-dialog').screenshot({path:'artifacts/quick-results-mobile.png'});assert.deepEqual(errors,[]);console.log('PASS: local/online quick selection, peer settings, 2/3 championship point, third-plane victory and mobile time/skill result stats.');
}finally{await browser.close();await server.close();}
