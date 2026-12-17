import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,roll,useCard} from '../src/engine.js';
import {checkpoint,readCheckpoint,settingsOf} from '../src/local-match.js';

function memory() {
  let value;
  return {getItem:()=>value,setItem:(_,data)=>{value=data;},removeItem:()=>{value=null;}};
}

test('local continuation preserves a committed choice, custom pool and active time',()=>{
  const storage=memory();
  const state=createState({mode:'local',rules:'skills2v2',cardPool:['disrupt','shield'],finishGoal:3,rng:()=>0});
  state.startedAt=1000;
  state.players[0].hand=['disrupt'];
  state.players[1].hand=['shield','disrupt'];
  useCard(state,0,{target:1});
  assert.equal(state.phase,'disrupt');
  assert.ok(checkpoint(state,[],storage,4000));
  const saved=readCheckpoint(storage,12000);
  assert.equal(saved.state.startedAt,9000);
  assert.equal(saved.state.disruptTarget,1);
  assert.deepEqual(settingsOf(saved.state),{mode:'local',rules:'skills2v2',cardPool:state.cardPool,count:4,finishGoal:3});
});

test('a completed game clears its own checkpoint and transient moves cannot overwrite it',()=>{
  const storage=memory(),s=createState({count:2});
  roll(s,6);
  checkpoint(s,[],storage);
  s.phase='moving';
  assert.equal(checkpoint(s,[],storage),false);
  assert.equal(readCheckpoint(storage).state.die,6);
  checkpoint({...s,phase:'won',matchId:'other'},[],storage);
  assert.equal(readCheckpoint(storage).state.matchId,s.matchId);
  checkpoint({...s,phase:'won'},[],storage);
  assert.equal(readCheckpoint(storage),null);
  storage.setItem('', 'bad json');
  assert.equal(readCheckpoint(storage),null);
});
