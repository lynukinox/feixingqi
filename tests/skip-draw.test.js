import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,useCard,cardOptions} from '../src/engine.js';
test('all modes start grounded; skip card draws two and advances even after a six',()=>{
 for(const rules of ['classic','skills','skills2v2'])assert(createState({rules}).players.every(p=>p.pieces.every(v=>v===-1)));
 const s=createState({rules:'skills',mode:'local',rng:()=>0}),p=s.players[0];p.hand=['recycle'];s.die=6;
 const before=structuredClone(p.pieces);assert.equal(cardOptions(s,0).length,1);assert.ok(useCard(s,0,{},()=>0));
 assert.deepEqual(p.pieces,before);assert.equal(p.hand.length,2);assert.equal(s.current,1);assert.equal(s.phase,'roll');assert.equal(s.die,null);
});
test('skip card retains overflow choice and counts a completed round',()=>{
 const s=createState({rules:'skills',mode:'local',rng:()=>0});s.current=3;s.round=4;const p=s.players[3];p.completedTurns=3;p.hand=['recycle','shield','shield','shield','shield','shield'];
 useCard(s,0,{},()=>0);assert.equal(s.current,0);assert.equal(s.round,5);assert.equal(p.hand.length,6);assert.equal(p.pendingCards.length,2);
});
