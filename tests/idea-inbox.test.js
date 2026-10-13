import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {io} from 'socket.io-client';
import {createGameServer} from '../server/index.js';
test('global inbox isolates authors, authorizes reviews, deduplicates and persists without rooms',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'flight-inbox-')),path=join(dir,'ideas.json'),key='admin-test-secret';let server;const clients=[];
 const call=(s,event,data)=>new Promise((resolve,reject)=>s.timeout(3000).emit(event,data,(e,r)=>e?reject(e):resolve(r)));
 async function start(){server=createGameServer({ideaStoragePath:path,inboxAdminKey:key});const {port}=await server.listen(0);const s=io(`http://127.0.0.1:${port}`,{transports:['websocket'],reconnection:false});clients.push(s);await new Promise(r=>s.once('connect',r));return s;}
 try{
  let s=await start();const token='a'.repeat(48),other='b'.repeat(48),payload={token,name:'投稿者',title:'新卡',effect:'测试效果',requestId:'request-12345'};
  const made=await call(s,'inbox-submit',payload);assert.equal(made.ok,true);assert.equal((await call(s,'inbox-submit',payload)).id,made.id);
  assert.equal((await call(s,'inbox-list',{token:other})).total,0);
  assert.equal((await call(s,'inbox-list',{key:'wrong'})).ok,false);
  assert.equal((await call(s,'inbox-review',{token,id:made.id,status:'implemented'})).ok,false);
  assert.equal((await call(s,'inbox-review',{key,id:made.id,status:'implemented'})).ok,true);
  const list=await call(s,'inbox-list',{key});assert.equal(list.total,1);assert.equal(list.items[0].ownerHash,undefined);assert.equal(server.rooms.size,0);
  await server.close();server=null;s=await start();assert.equal((await call(s,'inbox-list',{token})).items[0].status,'implemented');
  assert.equal((await call(s,'inbox-submit',{...payload,requestId:'request-54321',title:' '})).ok,false);
  const stored=readFileSync(join(dir,'inbox.json'),'utf8');assert.equal(stored.includes(token),false);assert.equal(stored.includes(key),false);
 }finally{clients.forEach(s=>s.disconnect());if(server)await server.close();for(const file of ['inbox.json','inbox.json.tmp'])rmSync(join(dir,file),{force:true});rmdirSync(dir);}
});
