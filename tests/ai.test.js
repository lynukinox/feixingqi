import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,roll,chooseAI,chooseAICard,globalIndex,useCard} from '../src/engine.js';

test('AI avoids unnecessary home-lane bounce and enters the safe home lane',()=>{
  const s=createState();s.players[0].pieces=[55,4,-1,-1];roll(s,3);assert.equal(chooseAI(s),1);
  const t=createState();t.players[0].pieces=[50,8,-1,-1];roll(t,1);assert.equal(chooseAI(t),0);
});
test('AI evaluates blocked routes instead of nominal dice distance',()=>{
  const s=createState({rules:'skills'});s.players[0].pieces=[40,10,-1,-1];
  s.barriers=[globalIndex(s.players[0],41)];roll(s,4);assert.equal(chooseAI(s),1);
});
test('AI changes its decision when shields remove next-roll collision risk',()=>{
  const s=createState();s.players[0].pieces=[10,12,-1,-1];s.players[1].pieces=[43,-1,-1,-1];roll(s,1);
  assert.equal(chooseAI(s),1);s.players[0].shields=[true,true,false,false];assert.equal(chooseAI(s),0);
});
test('AI chooses the winning fixed die and preserves advanced planes instead of recycling for cards',()=>{
  const s=createState({rules:'skills'});s.players[0].pieces=[55,56,56,56];s.players[0].hand=['dice'];
  assert.deepEqual(chooseAICard(s),{index:0,args:{piece:0,value:1}});
  const t=createState({rules:'skills'});t.players[0].pieces=[50,51,53,55];t.players[0].hand=['recycle'];assert.equal(chooseAICard(t),null);
});
test('AI planning does not mutate live state or depend on opponents hidden card faces',()=>{
  const s=createState({rules:'skills'});s.players[0].hand=['steal','disrupt','dice'];s.players[0].pieces=[15,35,-1,-1];
  const before=structuredClone(s),choice=chooseAICard(s);assert.deepEqual(s,before);
  s.players.slice(1).forEach(p=>p.hand=p.hand.map(()=>null));assert.deepEqual(chooseAICard(s),choice);
  roll(s,6);const rolled=structuredClone(s);chooseAI(s);assert.deepEqual(s,rolled);
});

function skillGame(hand, pieces, options = {}) {
  const state = createState({rules:'skills', rng:()=>0, ...options});
  for (const player of state.players) player.hand = [];
  state.players[0].hand = hand;
  state.players[0].pieces = pieces;
  return state;
}

test('AI saves a fixed die for more than a takeoff and shields an unavoidable wall', () => {
  const state = skillGame(['dice'], [-1,-1,-1,-1]);
  assert.equal(chooseAICard(state), null);
  const actor = state.players[0];
  actor.hand = ['shield'];
  actor.pieces[0] = 47;
  assert.equal(chooseAICard(state), null);
  state.barriers.push(globalIndex(actor, 48));
  assert.deepEqual(chooseAICard(state), {index:0, args:{piece:0}});
});

test('AI chains a boost into an exact win and skips unnecessary boosts', () => {
  for (const [progress, boost, value] of [[41,'triple',5], [49,'cruise',6]]) {
    const state = skillGame(['dice',boost], [progress,56,56,-1], {finishGoal:3});
    const first = chooseAICard(state);
    assert.equal(first.index, 1);
    assert.ok(useCard(state, first.index, first.args, ()=>0));
    const second = chooseAICard(state);
    assert.deepEqual(second, {index:0, args:{piece:0, value}});
    assert.ok(useCard(state, second.index, second.args, ()=>0));
    assert.equal(state.winner, 0);
  }
  const direct = skillGame(['triple','dice'], [53,56,56,56]);
  assert.deepEqual(chooseAICard(direct), {index:1, args:{piece:0, value:3}});
});

test('AI targets the quick-game rival at match point over a plane closer to home', () => {
  const state = skillGame(['retreat'], [-1,-1,-1,-1], {finishGoal:3});
  state.players[1].pieces = [55,0,0,0];
  state.players[3].pieces = [52,56,56,0];
  assert.deepEqual(chooseAICard(state), {index:0, args:{target:3, piece:0}});
  state.players[0].hand = ['disrupt'];
  state.players[1].hand = state.players[3].hand = ['dice'];
  assert.deepEqual(chooseAICard(state), {index:0, args:{target:3}});
});

test('AI uses the safe missile launch and holds fire if only a teammate is in the blast with enemies', () => {
  const state = skillGame(['missile'], [29,8,-1,-1], {teamMode:true});
  state.players[2].pieces[0] = 3;
  state.players[1].pieces = [16,16,16,47];
  assert.deepEqual(chooseAICard(state), {index:0, args:{piece:1}});
  state.players[0].pieces[1] = -1;
  assert.equal(chooseAICard(state), null);
});

test('AI blocks the leading enemy but avoids blocking a teammate on the same route', () => {
  const state = skillGame(['barrier'], [10,-1,-1,-1], {teamMode:true});
  const enemy = state.players[1];
  enemy.pieces = [45,56,56,56];
  assert.deepEqual(chooseAICard(state), {index:0, args:{cell:globalIndex(enemy,46)}});
  state.players[2].pieces[0] = 32;
  assert.equal(chooseAICard(state), null);
});
