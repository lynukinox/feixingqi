import test from 'node:test';
import assert from 'node:assert/strict';
import {readPreferences,savePreferences} from '../src/room-preferences.js';
test('room preferences restore validated choices and preserve last valid pool',()=>{
 let value=null;const storage={getItem:()=>value,setItem:(_,v)=>value=v};
 savePreferences({name:'玩家',rules:'skills2v2',finishGoal:3,cardPool:['shield']},storage);
 assert.deepEqual(readPreferences(storage),{name:'玩家',rules:'skills2v2',finishGoal:3,cardPool:['shield']});
 savePreferences({name:'',rules:'bad',finishGoal:2,cardPool:[]},storage);assert.deepEqual(readPreferences(storage).cardPool,['shield']);assert.equal(readPreferences(storage).rules,'skills2v2');
 value='invalid';assert.deepEqual(readPreferences(storage),{});assert.equal(savePreferences({}, {getItem(){throw Error();},setItem(){throw Error();}}),false);
});
