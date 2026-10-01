import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server/index.js';
import {createState} from '../src/engine.js';
const server=createGameServer({rollDie:()=>2,turnMs:600000}),addr=await server.listen(0);
const browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const a=await browser.newPage({viewport:{width:390,height:844}}),b=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
 for(const p of [a,b]){p.on('pageerror',e=>errors.push(e.message));await p.goto(`http://127.0.0.1:${addr.port}`);await p.locator('#online-open').click();}
 await a.locator('#online-rules').selectOption('skills');await a.locator('#room-create').click();await a.locator('#room-card').waitFor({state:'visible'});
 const room=[...server.rooms.values()][0];await b.locator('#room-code').fill(room.code);await b.locator('#room-join').click();await a.locator('#room-start').click();await expect(a.locator('#roll')).toBeEnabled();
 for(const kind of ['roll','card']){
  room.state=createState({mode:'local',count:2,rules:'skills',rng:()=>0});room.state.players.forEach((p,i)=>p.name=room.members[i].name);
  room.state.players[0].pieces=[56,56,56,54];room.state.players[0].hand=['dice'];room.event=null;
  await a.reload();await expect(a.locator('#roll')).toBeEnabled();
  if(kind==='roll'){await a.locator('#roll').click();await a.locator('[data-piece="3"]').click();}
  else {await a.locator('[data-card="0"]').click();await a.locator('#card-target').selectOption('1');await a.locator('#card-dialog [type=submit]').click();}
  for(const p of [a,b]){await expect(p.locator('.victory-focus')).toBeVisible();await expect(p.locator('.victory-piece')).toHaveText('4 号飞机');await expect(p.locator('#win-dialog')).not.toBeVisible();}
  assert.equal(room.state.winningPiece,3);
  if(kind==='roll'){await a.locator('.victory-focus').evaluate(el=>el.getAnimations({subtree:true}).forEach(animation=>{animation.pause();animation.currentTime=1000;}));await mkdir('artifacts',{recursive:true});await a.locator('#board').screenshot({path:'artifacts/victory-focus-mobile.png'});}
  for(const p of [a,b]){await expect(p.locator('#win-dialog')).toBeVisible();await expect(p.locator('.victory-focus')).toHaveCount(0);}
 }
 await a.reload();await expect(a.locator('#room-card')).toBeVisible();await expect(a.locator('.victory-focus')).toHaveCount(0);await expect(a.locator('#win-dialog')).not.toBeVisible();
 assert.deepEqual(errors,[]);console.log('PASS: final plane crowned before settlement on both phones for normal and card wins; no replay on reload.');
}finally{await browser.close();await server.close();}
