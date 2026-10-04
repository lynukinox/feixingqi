import test from 'node:test';
import assert from 'node:assert/strict';
import {io} from 'socket.io-client';
import {createGameServer} from '../server/index.js';
import {loadRooms,saveRooms} from '../server/room-store.js';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const call=(s,event,data={})=>new Promise(resolve=>s.emit(event,data,resolve));
test('room ideas are isolated, idempotent, host-reviewed and persisted without changing game revision',async t=>{
 const server=createGameServer({turnMs:600000}),address=await server.listen(0),clients=[];
 t.after(async()=>{clients.forEach(c=>c.disconnect());await server.close();});
 async function client(){const s=io(`http://127.0.0.1:${address.port}`,{transports:['websocket'],forceNew:true});clients.push(s);await new Promise(resolve=>s.once('connect',resolve));return s;}
 const a=await client(),b=await client(),outsider=await client();const created=await call(a,'create',{name:'甲'}),r=server.rooms.get(created.room.code);const joined=await call(b,'join',{name:'乙',code:r.code});await call(a,'start',{revision:r.revision});
 const revision=r.revision,event=r.event,match=r.state.matchId;
 assert.equal((await call(outsider,'idea-list')).ok,false);
 assert.equal((await call(b,'idea-submit',{title:'',effect:'test',requestId:'valid-id1'})).ok,false);
 const payload={title:'<img src=x>',effect:'护盾消耗后给一张牌\n仅一次',requestId:'valid-id1'};
 const made=await call(b,'idea-submit',payload);assert.equal(made.ok,true);assert.equal((await call(b,'idea-submit',payload)).id,made.id);assert.equal(r.ideas.length,1);
 assert.equal((await call(b,'idea-review',{id:made.id,status:'accepted'})).ok,false);
 assert.equal((await call(a,'idea-review',{id:made.id,status:'accepted'})).ok,true);assert.equal((await call(b,'idea-list')).items[0].status,'accepted');
 assert.equal(r.revision,revision);assert.equal(r.event,event);assert.equal(r.state.matchId,match);
 await call(outsider,'create',{name:'丙'});assert.deepEqual((await call(outsider,'idea-list')).items,[]);
 await call(a,'transfer-host',{revision:r.revision,target:joined.memberId});assert.equal((await call(a,'idea-review',{id:made.id,status:'declined'})).ok,false);assert.equal((await call(b,'idea-review',{id:made.id,status:'pending'})).ok,true);
 const dir=await mkdtemp(join(tmpdir(),'flight-ideas-'));try{const path=join(dir,'rooms.json');saveRooms(path,server.rooms);assert.equal(loadRooms(path,60000).find(room=>room.code===r.code).ideas[0].effect,payload.effect);}finally{await rm(dir,{recursive:true,force:true});}
 for(let i=1;i<10;i++)assert.equal((await call(b,'idea-submit',{...payload,requestId:'valid-id'+i+'x'})).ok,true);
 assert.equal((await call(b,'idea-submit',{...payload,requestId:'valid-overflow'})).ok,false);
});
