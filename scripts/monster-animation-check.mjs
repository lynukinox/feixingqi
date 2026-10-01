import {chromium} from '@playwright/test';
import {createServer} from 'vite';
import assert from 'node:assert/strict';
const vite=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error'});await vite.listen();
const browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const page=await browser.newPage();await page.goto(vite.resolvedUrls.local[0]);
 const result=await page.evaluate(async()=>{
  const {mountBoard}=await import('/src/board.js'),{createState,RING}=await import('/src/engine.js');
  const host=document.createElement('div');host.id='animation-probe';host.style.cssText='width:500px;height:500px';document.body.append(host);
  const {scene,game}=mountBoard(host.id,()=>{});const s=createState({rules:'skills',mode:'local'});
  s.players[0].pieces[0]=18;s.monsters=[{owner:0,cell:1,kills:0}];scene.sync(s);
  while(!scene.ready)await new Promise(r=>setTimeout(r,20));scene.sync(s);
  let planeDone=false;const plane=scene.animate(s.players[0],0,[19,20,21,22,23,24,28,40]).then(()=>planeDone=true);
  await scene.animateMonsters([{owner:0,route:[RING[1],RING[2]],kills:1,vanished:false}]);
  const token=scene.monsterTokens.get(0),intermediate={x:token.x,y:token.y,visible:token.visible,kills:token.getData('counter').text,planeDone};
  await plane;
  await scene.animateMonsters([{owner:0,route:[RING[2],RING[3]],kills:2,vanished:true}]);
  const vanished=!token.visible;game.destroy(true);host.remove();return {intermediate,target:RING[2],vanished};
 });
 assert.equal(result.intermediate.planeDone,false);assert.equal(result.intermediate.visible,true);assert.equal(result.intermediate.kills,'1/2');
 assert.deepEqual([result.intermediate.x,result.intermediate.y],result.target);assert.equal(result.vanished,true);
 console.log('PASS: monster remains at destination while longer plane jump continues, kill counter updates, exhausted monster stays hidden.');
}finally{await browser.close();await vite.close();}
