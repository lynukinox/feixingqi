import test from 'node:test';
import assert from 'node:assert/strict';
import {io} from 'socket.io-client';
import {createGameServer} from '../server/index.js';
const call=(socket,event,data={})=>new Promise(resolve=>socket.emit(event,data,resolve));

for(const action of ['roll','move','card'])test(`bomb expiry is included in authoritative ${action} event and reconnect snapshot`,async t=>{
 const server=createGameServer({rollDie:()=>1,turnMs:600000,cardRandom:()=>0}),address=await server.listen(0),clients=[];
 t.after(async()=>{clients.forEach(c=>c.disconnect());await server.close();});
 async function connect(){const c=io(`http://127.0.0.1:${address.port}`,{transports:['websocket'],forceNew:true});clients.push(c);await new Promise((resolve,reject)=>{c.once('connect',resolve);c.once('connect_error',reject);});return c;}
 const a=await connect(),b=await connect(),made=await call(a,'create',{name:'炸弹甲',rules:'skills'}),r=server.rooms.get(made.room.code);
 await call(b,'join',{name:'炸弹乙',code:r.code});await call(a,'start',{revision:r.revision});
 r.state.players[0].pieces[0]=4;r.state.players[0].hand=['bomb'];
 const place=cell=>call(a,'card',{revision:r.revision,index:0,args:{cell}});
 assert.equal((await place(7)).ok,false);
 assert.equal((await place(0)).ok,true);
 assert.equal(r.state.bombs[0].remaining,2);
 r.state.players[0].pieces=action==='move'?[10,-1,-1,-1]:[-1,-1,-1,-1];r.state.players[0].hand=action==='card'?['recycle']:[];
 r.state.players[1].pieces=[27,-1,-1,-1];r.state.players[1].hand=[];r.state.bombs[0].remaining=1;
 if(action==='move')assert.equal((await call(a,'roll',{revision:r.revision})).ok,true);
 const result=await call(a,action,{revision:r.revision,...(action==='move'?{piece:0}:action==='card'?{index:0,args:{}}:{})});
 assert.equal(result.ok,true);assert.equal(r.event.kind,action);assert.equal(r.event.effects.filter(e=>e.kind==='bomb-explode').length,1);
 assert.equal(r.state.current,1);assert.equal(r.state.phase,'roll');assert.equal(r.state.bombs.length,0);assert.equal(r.state.players[1].pieces[0],-1);assert.equal(r.state.players[1].hand.length,1);
 const replacement=await connect(),restored=await call(replacement,'join',{code:r.code,token:made.token});
 assert.equal(restored.ok,true);assert.equal(restored.room.state.bombs.length,0);assert.equal(restored.room.state.players[1].pieces[0],-1);
});
