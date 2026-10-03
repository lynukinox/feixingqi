import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,drawCards,normalizeCardPool,CARD_KEYS,roll,move,useCard} from '../src/engine.js';
test('custom pool excludes disabled cards and preserves relative weights',()=>{
 const s=createState({rules:'skills',mode:'local',cardPool:['sacrifice','shield'],rng:()=>0}),p=s.players[0],counts={};
 for(let ticket=0;ticket<25;ticket++){
  p.hand=[];p.pendingCards=[];drawCards(s,p,1,max=>{assert.equal(max,25);return ticket;});const card=p.hand[0];counts[card]=(counts[card]||0)+1;
 }
 assert.deepEqual(counts,{shield:20,sacrifice:5});assert.deepEqual(normalizeCardPool(),CARD_KEYS);
 for(const pool of [[],null,['shield','shield'],['unknown'],['__proto__']])assert.throws(()=>normalizeCardPool(pool));
});
test('opening hands, arrivals, collision compensation and normal kill rewards use selected pool',()=>{
 const s=createState({rules:'skills',mode:'local',cardPool:['shield'],rng:()=>0});assert.ok(s.players.every(p=>p.hand.every(c=>c==='shield')));
 s.players.forEach(p=>p.hand=[]);s.players[0].pieces[0]=1;s.players[2].pieces[0]=32;roll(s,1);move(s,0,()=>0);
 assert.deepEqual(s.players[0].hand,['shield']);assert.deepEqual(s.players[2].hand,['shield']);
 s.phase='roll';s.players[0].pieces[0]=55;roll(s,1);move(s,0,()=>0);assert.deepEqual(s.players[0].hand,['shield','shield']);
});
test('skip-turn draws and fourth-turn refill respect the same pool',()=>{
 const s=createState({rules:'skills',mode:'local',cardPool:['shield','recycle'],rng:()=>0}),p=s.players[0];
 p.hand=['recycle'];p.completedTurns=3;useCard(s,0,{},()=>0);assert.deepEqual(p.hand,['shield','shield','shield']);
});
