import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm,rmdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {io} from 'socket.io-client';
import {createGameServer} from '../server/index.js';
const call=(s,event,data={})=>new Promise(resolve=>s.emit(event,data,resolve));
test('independent archives migrate expired rooms, survive restart, preserve permissions and avoid duplicate migration',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'flight-archive-')),path=join(dir,'rooms.json'),ideaPath=join(dir,'ideas.json');let server;const clients=[];
 t.after(async()=>{clients.forEach(s=>s.disconnect());if(server)await server.close();for(const f of [path,ideaPath,path+'.tmp',ideaPath+'.tmp'])await rm(f,{force:true});await rmdir(dir);});
 async function start(){server=createGameServer({storagePath:path,roomTtlMs:10000});return (await server.listen(0)).port;}
 async function client(port){const s=io(`http://127.0.0.1:${port}`,{transports:['websocket'],forceNew:true});clients.push(s);await new Promise(resolve=>s.once('connect',resolve));return s;}
 let port=await start(),a=await client(port),b=await client(port);const made=await call(a,'create',{name:'甲'}),r=server.rooms.get(made.room.code),joined=await call(b,'join',{code:r.code,name:'乙'});
 // Legacy room has ideas but no archive identifier; it is already expired at restart.
 r.ideas=[{id:'old-idea',requestId:'old-request',authorId:joined.memberId,author:'乙',title:'旧创意',effect:'长期保留',status:'accepted',createdAt:Date.now()}];r.updated=1;await server.close();server=null;
 port=await start();a=await client(port);assert.equal(server.rooms.size,0);
 const found=await call(a,'idea-archives',{tokens:[made.token]});assert.equal(found.archives.length,1);const archiveId=found.archives[0].archiveId;
 const view=await call(a,'idea-archive',{archiveId,token:made.token});assert.equal(view.items[0].title,'旧创意');assert.equal(view.canReview,true);
 assert.equal((await call(a,'idea-archive',{archiveId,token:'0'.repeat(48)})).ok,false);
 assert.equal((await call(a,'idea-archive-review',{archiveId,token:joined.token,id:'old-idea',status:'declined'})).ok,false);
 assert.equal((await call(a,'idea-archive-review',{archiveId,token:made.token,id:'old-idea',status:'pending'})).ok,true);
 await server.close();server=null;port=await start();a=await client(port);
 assert.equal((await call(a,'idea-archives',{tokens:[made.token]})).archives.length,1);assert.equal((await call(a,'idea-archive',{archiveId,token:made.token})).items[0].status,'pending');
 const stored=await readFile(ideaPath,'utf8');assert.equal(stored.includes(made.token),false);assert.equal(JSON.parse(stored).books.length,1);
});
