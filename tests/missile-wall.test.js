import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,cardOptions,useCard} from '../src/engine.js';
const game=()=>{const s=createState({mode:'local',rules:'skills',rng:()=>0});s.players.forEach(p=>p.hand=[]);s.players[0].hand=['missile'];s.players[0].pieces[0]=1;return s;};
test('missile can target walls alone, wraps ring, destroys only walls within three road cells and grants no cards',()=>{
 const s=game();s.barriers=[49,51,1,3,4,48];
 assert.match(cardOptions(s,0)[0].label,/城墙/);
 const r=useCard(s,0,{piece:0},()=>0);
 assert.deepEqual(s.barriers,[4,48]);assert.equal(r.effects.filter(e=>e.wall).length,4);
 assert.equal(s.players[0].pieces[0],1);assert.equal(s.players[0].hand.length,0);assert.equal(s.players[0].stats.captures,0);
 s.players[0].hand=['missile'];assert.deepEqual(cardOptions(s,0),[]);
});
test('missile resolves walls and shielded final-lane targets together without protecting walls',()=>{
 const s=game(),p=s.players[0];p.pieces=[50,51,52,54];p.shields[1]=true;s.barriers=[49,50,46,45];
 const r=useCard(s,0,{piece:0},()=>0);
 assert.deepEqual(s.barriers,[45]);assert.deepEqual(p.pieces,[50,51,-1,54]);assert.equal(p.shields[1],false);
 assert.equal(r.effects.filter(e=>e.wall).length,3);assert.equal(r.effects.filter(e=>e.blocked).length,1);
 assert.equal(p.hand.length,1);assert.match(r.text,/摧毁 3 道城墙/);
});
