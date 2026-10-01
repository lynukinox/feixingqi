import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,drawCards,CARD_WEIGHTS,CARD_WEIGHT_TOTAL} from '../src/engine.js';
test('every integer draw ticket matches approved card weights exactly',()=>{
 assert.equal(CARD_WEIGHT_TOTAL,110.5);
 const s=createState({rules:'skills',mode:'local',rng:()=>0}),p=s.players[0],counts={};
 for(let ticket=0;ticket<221;ticket++){
  p.hand=[];p.pendingCards=[];drawCards(s,p,1,max=>{assert.equal(max,221);return ticket;});
  counts[p.hand[0]]=(counts[p.hand[0]]||0)+1;
 }
 assert.deepEqual(counts,Object.fromEntries(Object.entries(CARD_WEIGHTS).map(([kind,weight])=>[kind,weight*2])));
});
