import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,roll,move,useCard} from '../src/engine.js';
function game(){const s=createState({rules:'skills',count:2,mode:'local',rng:()=>0});s.players[0].pieces=[1,-1,-1,-1];s.players[1].pieces=[28,28,-1,-1];s.players.forEach(p=>p.hand=[]);return s;}
test('ordinary captures reward one card per destroyed plane and preserve victim compensation',()=>{
 const s=game();roll(s,1);const r=move(s,0,()=>0);assert.equal(r.captured.length,2);assert.equal(s.players[0].hand.length,2);assert.equal(s.players[1].hand.length,2);
});
test('full hand capture rewards wait for discards',()=>{
 const s=game();s.players[0].hand=Array(6).fill('shield');roll(s,1);move(s,0,()=>0);assert.equal(s.players[0].hand.length,6);assert.equal(s.players[0].pendingCards.length,2);
});
test('fixed dice and retreat captures do not reward the attacker',()=>{
 for(const kind of ['dice','retreat']){
  const s=game();s.players[0].hand=[kind];if(kind==='retreat')s.players[0].pieces[0]=6;
  const r=useCard(s,0,kind==='dice'?{piece:0,value:1}:{piece:0,target:0},()=>0);
  assert.ok(r);assert.equal(r.movement.captured.length,2);assert.equal(s.players[0].hand.length,0);assert.equal(s.players[1].hand.length,2);
 }
});
