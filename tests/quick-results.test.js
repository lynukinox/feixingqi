import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,roll,move,useCard,endTurn,advanceMonsters,chooseAI,matchSummary,finishGoal} from '../src/engine.js';
const game=(options={})=>{const s=createState({mode:'local',rules:'skills',rng:()=>0,...options});s.players.forEach(p=>p.hand=[]);return s;};
test('quick games retain four planes, win on third arrival and AI chooses winning move; standard needs four',()=>{
 for(const rules of ['classic','skills','skills2v2']){
  const s=game({rules,finishGoal:3}),p=s.players[0];assert.equal(p.pieces.length,4);p.pieces=[56,56,55,0];
  roll(s,1);assert.equal(chooseAI(s),2);move(s,2,()=>0);
  assert.equal(s.phase,'won');assert.equal(s.winner,0);assert.equal(s.winningPiece,2);assert.ok(s.endedAt>=s.startedAt);
  const ended=s.endedAt;endTurn(s);assert.equal(s.endedAt,ended);
 }
 const s=game();s.players[0].pieces=[56,56,55,55];roll(s,1);move(s,2,()=>0);assert.notEqual(s.phase,'won');assert.equal(s.endedAt,null);
 s.current=0;s.phase='roll';roll(s,1);move(s,3,()=>0);assert.equal(s.phase,'won');assert.equal(finishGoal({}),4);
});
test('fixed dice also wins a quick match and freezes elapsed time',()=>{
 const s=game({finishGoal:3});s.startedAt=Date.now()-125000;s.players[0].pieces=[56,56,55,-1];s.players[0].hand=['dice'];
 useCard(s,0,{piece:2,value:1},()=>0);assert.equal(s.phase,'won');assert.ok(matchSummary(s).durationMs>=125000);
 const copy=structuredClone(s);assert.equal(matchSummary(copy).durationMs,matchSummary(s).durationMs);
 delete copy.startedAt;assert.equal(matchSummary(copy).durationMs,null);
});
test('fixed and retreat kills count for card caster, including retreating an enemy into a friendly plane',()=>{
 for(const kind of ['dice','retreat']){
  const s=game(),p=s.players[0];p.hand=[kind];p.pieces[0]=kind==='dice'?1:8;s.players[2].pieces[0]=30;
  useCard(s,0,kind==='dice'?{piece:0,value:3}:{target:0,piece:0},()=>0);
  assert.equal(p.stats.skillKills[kind],1);
  assert.equal(p.stats.enemyKills,1);
 }
 const s=game();s.players[0].hand=['retreat'];s.players[0].pieces[0]=4;s.players[2].pieces[0]=34;
 useCard(s,0,{target:2,piece:0},()=>0);assert.equal(s.players[0].stats.skillKills.retreat,1);assert.equal(s.players[2].stats.skillKills.retreat,undefined);
 assert.equal(s.players[0].stats.destroyed,1);
 assert.ok(s.players.every(p=>p.stats.enemyKills===0));
});
test('ordinary and skill kills share one tally, excluding shields and team damage',()=>{
 const s=game({rules:'skills2v2'}),[actor,enemy,ally]=s.players;
 actor.hand=['missile'];
 actor.pieces[0]=29;
 enemy.pieces=[16,17,20,-1];
 enemy.shields[1]=true;
 ally.pieces[0]=3;
 useCard(s,0,{piece:0},()=>0);
 assert.equal(actor.stats.enemyKills,1);
 assert.equal(ally.stats.destroyed,1);
 assert.equal(enemy.stats.destroyed,1);
 roll(s,4);
 move(s,0,()=>0);
 assert.equal(actor.stats.enemyKills,2);
 assert.equal(enemy.stats.destroyed,2);
});
test('missile totals include friendly fire, omit shields and walls; ordinary captures are not skill kills',()=>{
 const s=game(),p=s.players[0];p.hand=['missile'];p.pieces=[1,2,-1,-1];s.players[2].pieces=[27,28,-1,-1];s.players[2].shields[0]=true;s.barriers=[3];
 useCard(s,0,{piece:0},()=>0);assert.equal(p.stats.skillKills.missile,2);
 const normal=game();normal.players[0].pieces[0]=1;normal.players[2].pieces[0]=30;roll(normal,3);move(normal,0,()=>0);assert.deepEqual(normal.players[0].stats.skillKills,{});
});
test('wall attributes damage to placer, while monster and delayed bomb retain their owners',()=>{
 const s=game();s.players[0].hand=['barrier'];useCard(s,0,{cell:1},()=>0);s.current=2;s.players[2].pieces[0]=27;roll(s,1);move(s,0,()=>0);
 assert.equal(s.players[0].stats.skillKills.barrier,1);assert.equal(s.barrierOwners[1],undefined);
 assert.equal(s.players[0].stats.enemyKills,1);
 assert.equal(s.players[2].stats.destroyed,1);
 const m=game();m.monsters=[{owner:1,cell:0,kills:0}];m.players[0].pieces[0]=2;advanceMonsters(m,1,1,()=>0);assert.equal(m.players[1].stats.skillKills.sacrifice,1);
 m.bombs=[{id:'stat',owner:2,cell:5,remaining:1}];m.players[0].pieces[0]=6;m.current=2;m.phase='moving';m.die=1;endTurn(m,()=>0);
 assert.equal(m.players[2].stats.skillKills.bomb,1);assert.equal(matchSummary(m).skillKills.sacrifice,1);assert.equal(matchSummary(m).skillKills.bomb,1);
 assert.equal(m.players[1].stats.enemyKills,1);
 assert.equal(m.players[2].stats.enemyKills,1);
 assert.equal(m.players[0].stats.destroyed,2);
});
