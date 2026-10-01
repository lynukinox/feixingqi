import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,useCard,cardOptions} from '../src/engine.js';
test('takeoff launches grounded planes or replaces itself when hangar is empty',()=>{
 for(const pieces of [[0,-1,-1,56],[0,12,51,56]]){
  const s=createState({rules:'skills',mode:'local',rng:()=>0}),p=s.players[0];p.pieces=[...pieces];p.hand=['double','shield','shield','shield','shield'];
  assert.equal(cardOptions(s,0).length,1);const r=useCard(s,0,{},()=>0);assert.ok(r);
  assert.deepEqual(p.pieces,pieces.map(v=>v<0?0:v));assert.equal(s.phase,'roll');assert.equal(s.current,0);
  assert.equal(p.hand.length,pieces.includes(-1)?4:5);assert.equal(p.pendingCards.length,0);
  assert.equal(r.effects.some(e=>e.kind==='resupply'),!pieces.includes(-1));
 }
});
