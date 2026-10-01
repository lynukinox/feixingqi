import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {createGameServer} from '../server/index.js';
import {createState} from '../src/engine.js';
const server=createGameServer({rollDie:()=>2,turnMs:600000}),addr=await server.listen(0),browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const a=await browser.newPage({viewport:{width:390,height:844}}),b=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
 for(const p of [a,b]){p.on('pageerror',e=>errors.push(e.message));await p.goto(`http://127.0.0.1:${addr.port}`);await p.locator('#online-open').click();}
 await a.locator('#online-rules').selectOption('skills');await a.locator('#room-create').click();await expect(a.locator('#room-card')).toBeVisible();
 const room=[...server.rooms.values()][0];await b.locator('#room-code').fill(room.code);await b.locator('#room-join').click();await a.locator('#room-start').click();
 for(const kind of ['roll','card']){
  room.state=createState({rules:'skills',mode:'local',count:2,rng:()=>0});room.state.players[0].pieces=[56,56,54,-1];room.state.players[0].hand=['dice'];room.event=null;
  for(const p of [a,b])await p.reload();await expect(a.locator('#roll')).toBeEnabled();
  if(kind==='roll'){await a.locator('#roll').click();await a.locator('[data-piece="2"]').click();}
  else{await a.locator('[data-card="0"]').click();await a.locator('#card-target').selectOption('1');await a.locator('#card-dialog [type=submit]').click();}
  for(const p of [a,b]){await expect(p.locator('.championship-point strong')).toHaveText('冠军点出现了');await expect(p.locator('#win-dialog')).not.toBeVisible();}
  if(kind==='roll'){await a.locator('#board').scrollIntoViewIfNeeded();await a.waitForTimeout(400);await a.locator('#board').screenshot({path:'artifacts/championship-point-mobile.png'});}
  await expect(a.locator('.championship-point')).toHaveCount(0,{timeout:4500});
  await a.reload();await expect(a.locator('#room-card')).toBeVisible();await expect(a.locator('.championship-point')).toHaveCount(0);
 }
 assert.deepEqual(errors,[]);console.log('PASS: third arrival banner for normal and card moves on both phones, expires, no settlement or reload replay.');
}finally{await browser.close();await server.close();}
