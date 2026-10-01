import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,useCard,cardOptions,advanceMonsters,globalIndex,roll,move} from '../src/engine.js';
const game=()=>{const s=createState({rules:'skills',mode:'local',count:4,rng:()=>0});s.players.forEach(p=>p.hand=[]);s.players[0].hand=['sacrifice'];s.players[0].pieces=[5,1,-1,-1];return s;};
test('sacrifice only allows common track and clears buffs without compensation; one monster per owner',()=>{
 const s=game(),p=s.players[0];p.pieces=[-1,0,51,56];assert.deepEqual(cardOptions(s,0),[]);
 p.pieces[0]=5;p.shields[0]=true;p.cruise[0]=true;useCard(s,0,{piece:0},()=>0);
 assert.equal(s.monsters[0].cell,globalIndex(p,5));assert.equal(p.pieces[0],-1);assert.equal(p.hand.length,0);assert.equal(p.stats.destroyed,0);assert.equal(p.shields[0],false);assert.equal(p.cruise[0],false);
 p.hand=['sacrifice'];p.pieces[1]=10;assert.deepEqual(cardOptions(s,0),[]);
});
test('monster kills at most two stacked victims including friendlies and awards owner; shield survives',()=>{
 const s=game();useCard(s,0,{piece:0},()=>0);s.players[0].pieces=[-1,8,8,8];s.players[0].shields[1]=true;
 const r=advanceMonsters(s,0,3,()=>0);
 assert.equal(s.monsters.length,0);assert.equal(r.moves[0].vanished,true);assert.equal(s.players[0].stats.captures,2);assert.equal(s.players[0].stats.destroyed,2);
 assert.deepEqual(s.players[0].pieces,[-1,8,-1,-1]);assert.equal(s.players[0].shields[1],false);assert.equal(s.players[0].hand.length,4);
});
test('normal move uses raw dice despite boosts; fixed dice and skipped turn do not move monster',()=>{
 const s=game();useCard(s,0,{piece:0},()=>0);const cell=s.monsters[0].cell;
 s.players[0].triple=2;s.players[0].hand=['dice'];useCard(s,0,{piece:1,value:2},()=>0);assert.equal(s.monsters[0].cell,cell);
 s.players[0].triple=2;roll(s,2);const result=move(s,1,()=>0);assert.equal(s.monsters[0].cell,(cell+2)%52);assert.equal(result.monsterMoves[0].route.length,3);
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
test('ordinary transit is safe; shield blocks landing and allows the remaining jump',()=>{
 const s=game();s.players[0].pieces[0]=1;s.monsters=[{owner:1,cell:1,kills:0}];roll(s,3);move(s,0,()=>0);assert.equal(s.players[0].pieces[0],4);assert.equal(s.monsters[0].kills,0);
 s.phase='roll';s.players[0].pieces[0]=1;s.players[0].shields[0]=true;roll(s,1);const result=move(s,0,()=>0);
 assert.equal(s.players[0].pieces[0],6);assert.equal(s.players[0].shields[0],false);assert.equal(s.monsters[0].kills,0);assert.equal(result.blocked[0].monster,true);
});
test('skill landing also feeds monster; second kill removes it',()=>{
 const s=game();s.players[0].pieces[0]=1;s.players[0].hand=['dice'];s.monsters=[{owner:1,cell:1,kills:1}];
 const result=useCard(s,0,{piece:0,value:1},()=>0);assert.ok(result.movement.monsterDestroyed);assert.equal(s.monsters.length,0);assert.equal(s.players[1].hand.length,1);
});
test('monster removes first wall on its route then vanishes without kills or rewards',()=>{
 const s=game();s.monsters=[{owner:0,cell:51,kills:1}];s.barriers=[1,2];s.players[0].hand=[];
 const r=advanceMonsters(s,0,4,()=>0);assert.equal(s.monsters.length,0);assert.deepEqual(s.barriers,[2]);assert.equal(r.moves[0].route.length,3);assert.equal(r.moves[0].vanished,true);assert.equal(s.players[0].hand.length,0);
});
