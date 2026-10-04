import test from 'node:test';
import assert from 'node:assert/strict';
import {createState} from '../src/engine.js';
import {saveMatch,readMatches} from '../src/match-history.js';
test('history records completed games once, team results, bounded records without hands',()=>{
 let value=null;const storage={getItem:()=>value,setItem:(_,v)=>value=v};const state=createState({rules:'skills2v2'});
 assert.equal(saveMatch(state,{},storage),false);state.phase='won';state.winner=0;state.endedAt=state.startedAt+30000;
 assert.equal(saveMatch(state,{online:true,playerId:2},storage),true);assert.equal(saveMatch(state,{},storage),false);
 let rows=readMatches(storage);assert.equal(rows[0].won,true);assert.equal(rows[0].durationMs,30000);assert.equal('hand' in rows[0].players[0],false);
 for(let i=0;i<35;i++){state.matchId='match-'+i;state.endedAt+=100;saveMatch(state,{online:true,playerId:1},storage);}
 rows=readMatches(storage);assert.equal(rows.length,30);assert.equal(rows[0].id,'match-34');assert.equal(rows[0].won,false);
 value='invalid';assert.deepEqual(readMatches(storage),[]);assert.equal(saveMatch(state,{}, {getItem(){throw Error();},setItem(){throw Error();}}),false);
});
