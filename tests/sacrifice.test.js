import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,useCard,cardOptions,advanceMonsters,globalIndex,roll,move,endTurn} from '../src/engine.js';
const game=()=>{const s=createState({rules:'skills',mode:'local',count:4,rng:()=>0});s.players.forEach(p=>p.hand=[]);s.players[0].hand=['sacrifice'];s.players[0].pieces=[5,1,-1,-1];return s;};
test('fixed dice follows cruise and triple but not flight jumps, and emits monster animation',()=>{
 const s=game(),p=s.players[0];p.pieces=[12,-1,-1,-1];p.cruise[0]=true;p.triple=1;p.hand=['dice'];s.monsters=[{owner:0,cell:35,kills:0}];
 const r=useCard(s,0,{piece:0,value:1},()=>0);
 assert.equal(p.pieces[0],34);assert.equal(s.monsters[0].cell,41);assert.equal(r.effects.find(e=>e.kind==='monster-move').route.length,7);
});
test('retreat follows own plane backwards with boosts; enemy retreat moves neither monster',()=>{
 const s=game(),p=s.players[0];p.pieces=[40,-1,-1,-1];p.hand=['retreat'];p.triple=1;p.cruise[0]=true;
 s.monsters=[{owner:0,cell:5,kills:0},{owner:1,cell:40,kills:0}];useCard(s,0,{target:0,piece:0},()=>0);
 assert.equal(s.monsters[0].cell,33);assert.equal(s.monsters[1].cell,40);
 p.hand=['retreat'];s.players[1].pieces[0]=20;useCard(s,0,{target:1,piece:0},()=>0);
 assert.equal(s.monsters[0].cell,33);assert.equal(s.monsters[1].cell,40);
});
test('retreat monster uses actual clamped steps and reverse wall collision',()=>{
 const s=game(),p=s.players[0];p.pieces=[2,-1,-1,-1];p.hand=['retreat'];s.monsters=[{owner:0,cell:0,kills:0}];
 useCard(s,0,{target:0,piece:0},()=>0);assert.equal(p.pieces[0],0);assert.equal(s.monsters[0].cell,50);
 s.barriers=[49];const r=advanceMonsters(s,0,4,()=>0,[],-1);assert.equal(s.monsters.length,0);assert.equal(r.moves[0].route.length,2);assert.deepEqual(s.barriers,[]);
});
test('transformation retains the original piece, can only target the ring and is unique',()=>{
 const s=game(),p=s.players[0];p.pieces=[-1,0,51,56];assert.deepEqual(cardOptions(s,0),[]);
 p.pieces[0]=5;p.shields[0]=true;p.cruise[0]=true;useCard(s,0,{piece:0},()=>0);
 assert.deepEqual(s.monsters,[{owner:0,piece:0,cell:4,kills:0}]);
 assert.equal(p.pieces[0],5);assert.equal(p.hand.length,0);assert.equal(p.stats.destroyed,0);
 p.hand=['sacrifice'];p.pieces[1]=10;assert.deepEqual(cardOptions(s,0),[]);
 p.hand=['cruise'];assert.ok(cardOptions(s,0).every(o=>o.args.piece!==0));
});
test('selecting another piece leaves the dragon still; it skips boosts and jumps',()=>{
 const s=game(),p=s.players[0];p.cruise[0]=true;useCard(s,0,{piece:0},()=>0);
 p.hand=['dice'];useCard(s,0,{piece:1,value:2},()=>0);
 assert.equal(s.monsters[0].cell,4);p.triple=2;roll(s,1);
 const result=move(s,0,()=>0);assert.deepEqual(result.route,[6]);
 assert.equal(p.triple,2);assert.equal(s.monsters[0].cell,5);
});
test('sweep breaks shields, eats both sides and stops immediately on second kill',()=>{
 const s=game(),[p,q]=s.players;p.pieces=[5,6,7,-1];p.shields[1]=true;
 q.pieces=[47,47,-1,-1];useCard(s,0,{piece:0},()=>0);roll(s,6);
 const r=move(s,0,()=>0);
 assert.deepEqual(r.route,[6,7,8]);assert.equal(p.shields[1],false);
 assert.deepEqual(p.pieces,[8,6,-1,-1]);assert.deepEqual(q.pieces,[-1,47,-1,-1]);
 assert.equal(p.stats.enemyKills,1);assert.equal(p.stats.skillKills.sacrifice,2);
 assert.equal(p.hand.length,2);assert.equal(s.monsters.length,0);
});
test('passive second meal restores the same piece before the intruder can jump',()=>{
 const s=game(),[p,q]=s.players;p.pieces[0]=7;useCard(s,0,{piece:0},()=>0);
 s.monsters[0].kills=1;s.current=1;q.pieces[0]=45;roll(s,1);move(s,0,()=>0);
 assert.equal(q.pieces[0],-1);assert.equal(p.pieces[0],7);assert.equal(s.monsters.length,0);assert.equal(p.hand.length,1);
});
test('entering home restores the plane, spends the remaining steps and can win',()=>{
 const s=game(),p=s.players[0];p.pieces=[50,56,56,56];p.cruise[0]=true;
 useCard(s,0,{piece:0},()=>0);roll(s,6);move(s,0,()=>0);
 assert.equal(s.monsters.length,0);assert.equal(p.pieces[0],56);assert.equal(p.cruise[0],false);assert.equal(s.phase,'won');
});
test('a wall ends a sweep and removes the transformation on crash',()=>{
 const s=game(),p=s.players[0];useCard(s,0,{piece:0},()=>0);s.barriers=[6];roll(s,4);
 assert.deepEqual(move(s,0,()=>0).route,[6,7]);assert.equal(p.pieces[0],-1);
 assert.equal(s.monsters.length,0);assert.deepEqual(s.barriers,[]);
});
test('a bomb hits a transformed plane only once and respects its shield',()=>{
 for(const shield of [false,true]){
  const s=game(),p=s.players[0];useCard(s,0,{piece:0},()=>0);
  p.pieces[1]=-1;p.shields[0]=shield;s.bombs=[{owner:0,cell:4,remaining:1}];roll(s,1);move(s,0,()=>0);
  endTurn(s,()=>0);assert.equal(s.monsters.length,Number(shield));assert.equal(p.stats.destroyed,Number(!shield));
 }
});
test('monster bypasses transit planes and final lane, wraps ring, and respects ownership',()=>{
 const s=game();s.monsters=[{owner:0,cell:51,kills:0}];s.players[0].pieces=[1,51,0,-1];s.barriers=[1];
 advanceMonsters(s,1,3,()=>0);assert.equal(s.monsters[0].cell,51);
 s.barriers=[];advanceMonsters(s,0,3,()=>0);assert.equal(s.monsters[0].cell,2);assert.equal(s.monsters[0].kills,0);assert.deepEqual(s.players[0].pieces,[1,51,0,-1]);
});
test('landing on monster destroys mover before a color jump and awards monster owner',()=>{
 const s=game();s.players[0].hand=[];s.players[0].pieces[0]=1;s.monsters=[{owner:1,cell:1,kills:0}];
 roll(s,1);const result=move(s,0,()=>0);
 assert.equal(result.monsterDestroyed,true);assert.deepEqual(result.route,[2]);assert.equal(s.players[0].pieces[0],-1);
 assert.equal(s.players[0].hand.length,1);assert.equal(s.players[1].hand.length,1);assert.equal(s.players[1].stats.captures,1);assert.equal(s.monsters[0].kills,1);
});
test('ordinary transit is safe; shield stops plane on monster cell without jumping',()=>{
 const s=game();s.players[0].pieces[0]=1;s.monsters=[{owner:1,cell:1,kills:0}];roll(s,3);move(s,0,()=>0);assert.equal(s.players[0].pieces[0],4);assert.equal(s.monsters[0].kills,0);
 s.phase='roll';s.players[0].pieces[0]=1;s.players[0].shields[0]=true;roll(s,1);const result=move(s,0,()=>0);
 assert.equal(s.players[0].pieces[0],2);assert.deepEqual(result.route,[2]);assert.equal(result.jump,false);assert.equal(s.players[0].shields[0],false);assert.equal(s.monsters[0].kills,0);assert.equal(result.blocked[0].monster,true);
});
test('skill landing also feeds monster; second kill removes it',()=>{
 const s=game();s.players[0].pieces[0]=1;s.players[0].hand=['dice'];s.monsters=[{owner:1,cell:1,kills:1}];
 const result=useCard(s,0,{piece:0,value:1},()=>0);assert.ok(result.movement.monsterDestroyed);assert.equal(s.monsters.length,0);assert.equal(s.players[1].hand.length,1);
});
test('monster removes first wall on its route then vanishes without kills or rewards',()=>{
 const s=game();s.monsters=[{owner:0,cell:51,kills:1}];s.barriers=[1,2];s.players[0].hand=[];
 const r=advanceMonsters(s,0,4,()=>0);assert.equal(s.monsters.length,0);assert.deepEqual(s.barriers,[2]);assert.equal(r.moves[0].route.length,3);assert.equal(r.moves[0].vanished,true);assert.equal(s.players[0].hand.length,0);
});
test('moving monster eats landing monsters, not transit monsters, with no cards or kill count',()=>{
 const s=game();s.players.forEach(p=>{p.hand=[];p.pieces=[-1,-1,-1,-1];});
 s.monsters=[{owner:0,cell:0,kills:1},{owner:1,cell:1,kills:0},{owner:2,cell:3,kills:1},{owner:3,cell:3,kills:0}];
 const r=advanceMonsters(s,0,3,()=>0);
 assert.deepEqual(s.monsters.map(m=>m.owner),[0,1]);assert.equal(s.monsters[0].kills,1);assert.equal(r.moves[0].vanished,false);
 assert.ok(s.players.every(p=>p.hand.length===0&&p.stats.captures===0));
});
test('monster landing on shielded plane consumes shield and shares the cell',()=>{
 const s=game();s.players[0].hand=[];s.players[0].pieces=[8,-1,-1,-1];s.players[0].shields[0]=true;
 s.monsters=[{owner:1,cell:4,kills:0}];advanceMonsters(s,1,3,()=>0);
 assert.equal(s.monsters[0].cell,7);assert.equal(s.monsters[0].kills,0);assert.equal(s.players[0].pieces[0],8);
 assert.equal(s.players[0].shields[0],false);assert.equal(s.players[1].hand.length,0);
});
test('shield stops forward flight and retreat at monster; unreached wall remains',()=>{
 for(const [kind,from,value,landing] of [['dice',17,1,18],['retreat',34,4,30]]){
  const s=game(),p=s.players[0];p.hand=[kind];p.pieces=[from,-1,-1,-1];p.shields[0]=true;
  s.monsters=[{owner:1,cell:globalIndex(p,landing),kills:0}];s.barriers=[globalIndex(p,kind==='dice'?30:18)];
  const r=useCard(s,0,kind==='dice'?{piece:0,value}:{target:0,piece:0},()=>0);
  assert.equal(p.pieces[0],landing);assert.equal(r.movement.route.at(-1),landing);assert.equal(r.movement.flight,false);
  assert.equal(s.barriers.length,1);assert.equal(s.monsters[0].kills,0);
 }
});
test('own monster stays with shielded moving plane for this action',()=>{
 const s=game(),p=s.players[0];p.pieces=[1,-1,-1,-1];p.shields[0]=true;s.monsters=[{owner:0,cell:1,kills:0}];
 roll(s,1);const r=move(s,0,()=>0);
 assert.equal(p.pieces[0],2);assert.equal(s.monsters[0].cell,1);assert.deepEqual(r.monsterMoves,[]);
});
