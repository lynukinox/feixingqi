import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,cardOptions,useCard,endTurn,roll,move,chooseAICard,FINISH} from '../src/engine.js';
import {loadRooms,saveRooms} from '../server/room-store.js';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

const game=()=>{const s=createState({rules:'skills',mode:'local',rng:()=>0});s.players.forEach(p=>p.hand=[]);return s;};
const finish=(s,id=0,die=1)=>{s.current=s.players.findIndex(p=>p.id===id);s.phase='moving';s.die=die;return endTurn(s,()=>0);};
test('bomb placement is own common track only, preserves plane and buffs, supports multiple independent bombs',()=>{
 const s=game(),p=s.players[0];p.hand=['bomb'];p.pieces=[-1,0,51,FINISH];assert.deepEqual(cardOptions(s,0),[]);
 p.pieces=[1,50,51,FINISH];p.shields[0]=true;p.cruise[0]=true;
 assert.deepEqual(cardOptions(s,0).map(o=>o.args.cell).sort((a,b)=>a-b),[0,1,2,3,46,47,48,49,50,51]);
 const before=structuredClone(s);
 for(const cell of [4,45,-1,52,1.5,'1'])assert.equal(useCard(s,0,{cell}),null);
 assert.deepEqual(s,before);
 useCard(s,0,{cell:51},()=>0);assert.equal(p.pieces[0],1);assert.equal(p.shields[0],true);assert.equal(p.cruise[0],true);assert.equal(s.bombs[0].remaining,2);
 assert.equal(s.bombs[0].cell,51);
 finish(s);finish(s,3);p.hand=['bomb'];s.current=0;useCard(s,0,{piece:0},()=>0);
 assert.deepEqual(s.bombs.map(b=>[b.cell,b.remaining]),[[51,1],[0,2]]);assert.notEqual(s.bombs[0].id,s.bombs[1].id);
});
test('owner turn ends count including placement and skip; bonus six, skill moves and other turns do not',()=>{
 const s=game(),p=s.players[0];p.hand=['bomb'];p.pieces=[10,-1,-1,-1];useCard(s,0,{piece:0},()=>0);
 finish(s,0,6);assert.equal(s.current,0);assert.equal(s.bombs[0].remaining,2);
 p.hand=['dice'];useCard(s,0,{piece:0,value:1},()=>0);assert.equal(s.bombs[0].remaining,2);
 finish(s);assert.equal(s.bombs[0].remaining,1);
 finish(s,1);finish(s,2);finish(s,3);assert.equal(s.bombs[0].remaining,1);
 p.hand=['recycle'];const result=useCard(s,0,{},()=>0);assert.equal(s.current,1);
 assert.equal(result.effects.filter(e=>e.kind==='bomb-explode').length,1);assert.equal(s.bombs.length,0);
 assert.deepEqual(endTurn(s),[]);
});
test('blast follows roads across ring wrap and into final lanes, respects shields and clears walls through five cells',()=>{
 const s=game(),p=s.players[0],enemy=s.players[2];p.pieces=[1,51,52,53];p.shields[1]=true;p.cruise[2]=true;enemy.pieces=[30,32,33,FINISH];
 s.monsters=[{owner:0,cell:51,kills:0},{owner:1,cell:5,kills:1},{owner:2,cell:6,kills:0}];s.barriers=[0,51,5,6];s.barrierOwners={0:2,51:2,5:0,6:1};
 s.bombs=[{id:'blast',owner:0,cell:0,remaining:1}];
 const effects=finish(s);
 assert.deepEqual(p.pieces,[-1,51,-1,53]);assert.equal(p.shields[1],false);assert.equal(p.cruise[2],false);
 assert.deepEqual(enemy.pieces,[-1,-1,33,FINISH]);assert.deepEqual(s.monsters.map(m=>m.cell),[6]);assert.deepEqual(s.barriers,[6]);
 assert.deepEqual(s.barrierOwners,{6:1});assert.deepEqual(effects[0].walls,[0,51,5]);
 assert.equal(p.stats.captures,2);assert.equal(p.hand.length,2,'only compensation for own two destroyed planes, no kill reward');assert.equal(enemy.hand.length,2);
 assert.equal(effects[0].destroyed,4);assert.equal(effects[0].blocked,1);assert.equal(effects[0].monstersDestroyed,2);
});
test('AI targets an enemy group from a distance and keeps the card when only its team is nearby',()=>{
 const s=game(),p=s.players[0];
 s.teamMode=true;p.hand=['bomb'];p.pieces[0]=10;
 s.players[2].pieces=[32,32,-1,-1];
 assert.equal(chooseAICard(s),null);
 s.players[2].pieces.fill(-1);
 s.players[1].pieces=[42,42,-1,-1];
 const choice=chooseAICard(s);
 assert.equal(choice.index,0);
 assert.ok([6,7].includes(choice.args.cell));
 assert.ok(useCard(s,choice.index,choice.args));
});
test('overlapping bombs each explode once: first consumes shield, second destroys; unrelated bombs are not chained',()=>{
 const s=game(),p=s.players[0];p.pieces=[10,-1,-1,-1];p.shields[0]=true;
 s.bombs=[{id:'a',owner:0,cell:9,remaining:1},{id:'b',owner:0,cell:9,remaining:1},{id:'c',owner:1,cell:9,remaining:2}];
 const effects=finish(s);assert.equal(effects.length,2);assert.equal(effects[0].blocked,1);assert.equal(effects[1].destroyed,1);
 assert.equal(p.pieces[0],-1);assert.deepEqual(s.bombs,[{id:'c',owner:1,cell:9,remaining:2}]);
});
test('no movable plane still counts; roll phase and finished game never tick bombs',()=>{
 const s=game();s.bombs=[{id:'a',owner:0,cell:0,remaining:3}];
 assert.deepEqual(endTurn(s),[]);assert.equal(s.bombs[0].remaining,3);
 roll(s,1);endTurn(s,()=>0);assert.equal(s.bombs[0].remaining,2);
 finish(s,3);assert.equal(s.bombs[0].remaining,2);
 s.phase='won';endTurn(s);assert.equal(s.bombs[0].remaining,2);
});
test('bomb countdown survives persisted room reload and old snapshots default to no bombs',()=>{
 const dir=mkdtempSync(join(tmpdir(),'flight-bombs-')),path=join(dir,'rooms.json');
 try{
  const state=game();state.bombs=[{id:'saved',owner:0,cell:51,remaining:2}];
  const room={code:'ABC123',updated:Date.now(),members:[{id:'seat',token:'test',socketId:'old'}],state};
  saveRooms(path,new Map([[room.code,room]]));assert.deepEqual(loadRooms(path,60000)[0].state.bombs,state.bombs);
  delete state.bombs;saveRooms(path,new Map([[room.code,room]]));assert.deepEqual(loadRooms(path,60000)[0].state.bombs,[]);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
