import test from 'node:test';
import assert from 'node:assert/strict';
import {io} from 'socket.io-client';
import {createGameServer} from '../server/index.js';
import {HAND_LIMIT} from '../src/engine.js';

async function fixture(t,options={}){
  const server=createGameServer(options),address=await server.listen(0),clients=[];
  t.after(async()=>{clients.forEach(c=>c.disconnect());await server.close();});
  async function client(){const c=io(`http://127.0.0.1:${address.port}`,{transports:['websocket'],forceNew:true});clients.push(c);await new Promise((resolve,reject)=>{c.once('connect',resolve);c.once('connect_error',reject);});c.on('room',r=>c.room=r);return c;}
  return {server,client,address};
}
const call=(socket,event,data={})=>new Promise(resolve=>socket.emit(event,data,resolve));
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
test('custom room pool rejects invalid input, survives reconnect and rematch, and cannot be overridden on join',async t=>{
 const {server,client}=await fixture(t,{turnMs:600000}),a=await client(),b=await client();
 for(const cardPool of [[],['bad'],['dice','dice'],null])assert.equal((await call(a,'create',{name:'甲',rules:'skills',cardPool})).ok,false);
 const made=await call(a,'create',{name:'甲',rules:'skills',cardPool:['shield']}),r=server.rooms.get(made.room.code);
 const joined=await call(b,'join',{name:'乙',code:r.code,cardPool:['missile']});assert.deepEqual(joined.room.cardPool,['shield']);
 await call(a,'start',{revision:r.revision});assert.deepEqual(r.state.cardPool,['shield']);assert.ok(r.state.players.every(p=>p.hand.every(c=>c==='shield')));
 const restored=await call(b,'join',{code:r.code,token:joined.token});assert.deepEqual(restored.room.cardPool,['shield']);
 r.state.phase='won';await call(a,'start',{revision:r.revision});assert.deepEqual(r.state.cardPool,['shield']);assert.deepEqual(r.state.players[0].hand,['shield','shield']);
});
test('quick room goal is validated, shared, retained on reconnect and rematch with fresh statistics',async t=>{
 const {server,client}=await fixture(t,{rollDie:()=>1,turnMs:600000});const a=await client(),b=await client();
 assert.equal((await call(a,'create',{name:'甲',finishGoal:2})).ok,false);
 const made=await call(a,'create',{name:'甲',rules:'skills',finishGoal:3}),r=server.rooms.get(made.room.code);
 const joined=await call(b,'join',{name:'乙',code:r.code});assert.equal(joined.room.finishGoal,3);await call(a,'start',{revision:r.revision});
 assert.equal(r.state.finishGoal,3);r.state.players[0].pieces=[56,56,55,-1];r.state.players[0].hand=[];
 await call(a,'roll',{revision:r.revision});await call(a,'move',{revision:r.revision,piece:2});assert.equal(r.state.phase,'won');
 const previous=r.state.matchId,ended=r.state.endedAt;assert.ok(ended>=r.state.startedAt);
 const restored=await call(b,'join',{code:r.code,token:joined.token});assert.equal(restored.room.state.endedAt,ended);assert.equal(restored.room.state.finishGoal,3);
 await call(a,'start',{revision:r.revision});assert.notEqual(r.state.matchId,previous);assert.equal(r.state.finishGoal,3);assert.equal(r.state.endedAt,null);assert.deepEqual(r.state.players[0].stats.skillKills,{});
});
test('2v2 shares only teammate hand, keeps pending and enemies private, and prevents teammate actions',async t=>{
 const {server,client}=await fixture(t,{turnMs:600000});const clients=await Promise.all([client(),client(),client(),client()]);
 const made=await call(clients[0],'create',{name:'红方',rules:'skills2v2'}),r=server.rooms.get(made.room.code),tokens=[made.token];
 for(let i=1;i<4;i++)tokens.push((await call(clients[i],'join',{code:r.code,name:`座位${i}`})).token);
 await call(clients[0],'start',{revision:r.revision});
 const hands=[['dice'],['missile'],['shield','bomb'],['sacrifice']];
 r.state.players.forEach((p,i)=>{p.hand=[...hands[i]];p.pendingCards=i===2?['retreat']:[];});
 for(let i=0;i<4;i++){
  const snapshot=(await call(clients[i],'join',{code:r.code,token:tokens[i]})).room.state;
  for(let j=0;j<4;j++)assert.deepEqual(snapshot.players[j].hand,i%2===j%2?hands[j]:hands[j].map(()=>null));
  assert.deepEqual(snapshot.players[2].pendingCards,i===2?['retreat']:[null]);
 }
 assert.equal((await call(clients[2],'card',{revision:r.revision,index:0,args:{piece:0,value:2}})).ok,false);
 assert.equal((await call(clients[0],'card',{revision:r.revision,index:0,args:{piece:0,value:2}})).ok,true);await wait(15);
 assert.deepEqual(clients[2].room.state.players[0].hand,[]);
 r.state.teamMode=false;const solo=(await call(clients[0],'join',{code:r.code,token:tokens[0]})).room.state;
 assert.deepEqual(solo.players[2].hand,[null,null]);
});

test('precision disrupt reveals only to its caster, survives reconnect and rejects stale choices',async t=>{
 const {server,client}=await fixture(t,{turnMs:600000}),[a,b,c]=await Promise.all([client(),client(),client()]);
 const made=await call(a,'create',{name:'甲',rules:'skills'}),r=server.rooms.get(made.room.code);
 const second=await call(b,'join',{name:'乙',code:r.code}),third=await call(c,'join',{name:'丙',code:r.code});
 await call(a,'start',{revision:r.revision});
 r.state.players[0].hand=['disrupt'];r.state.players[1].hand=['bomb','shield','steal'];
 assert.ok((await call(a,'card',{revision:r.revision,index:0,args:{target:1}})).ok);
 for(const [socket,token] of [[b,second.token],[c,third.token],[a,made.token]]){
   const {room}=await call(socket,'join',{code:r.code,token});
   assert.deepEqual(room.state.disruptHand,socket===a?['bomb','shield','steal']:undefined);
   if(socket!==b)assert.deepEqual(room.state.players[1].hand,[null,null,null]);
 }
 const data={revision:r.revision,index:1};
 assert.equal((await call(c,'disrupt',data)).ok,false);
 assert.equal((await call(a,'roll',data)).ok,false);
 assert.ok((await call(a,'disrupt',data)).ok);
 assert.equal((await call(a,'disrupt',data)).ok,false);
 assert.deepEqual(r.state.players[1].hand,['bomb','steal']);assert.equal(r.state.phase,'roll');
 assert.equal(a.room.state.disruptHand,undefined);
});
test('transformed plane remains selectable online and restores after two kills',async t=>{
 const {server,client}=await fixture(t,{rollDie:()=>1,turnMs:600000});const a=await client(),b=await client();
 const made=await call(a,'create',{name:'怪兽甲',rules:'skills'}),r=server.rooms.get(made.room.code);
 await call(b,'join',{name:'怪兽乙',code:r.code});await call(a,'start',{revision:r.revision});
 r.state.players[0].pieces=[5,-1,-1,-1];r.state.players[0].hand=['sacrifice'];r.state.players[1].pieces=[32,32,-1,-1];r.state.players[1].hand=[];
 assert.equal((await call(a,'card',{revision:r.revision,index:0,args:{piece:0}})).ok,true);
 assert.equal((await call(a,'roll',{revision:r.revision})).ok,true);
 assert.equal(r.state.phase,'choose');assert.equal(r.state.monsters[0].piece,0);
 assert.equal((await call(a,'move',{revision:r.revision,piece:0})).ok,true);
 assert.equal(r.state.players[0].pieces[0],6);assert.equal(r.state.players[0].stats.captures,2);
 assert.equal(r.state.players[0].hand.length,2);assert.equal(r.state.monsters.length,0);assert.equal(r.state.current,1);
});

test('disconnect grace protects action, cancels on return, and later hands seat to AI',async t=>{
 const {server,client}=await fixture(t,{disconnectGraceMs:180,botDelayMs:1000});
 const a=await client(),b=await client();
 const made=await call(a,'create',{name:'甲'}),r=server.rooms.get(made.room.code);
 await call(b,'join',{code:r.code,name:'乙'});await call(a,'start',{revision:r.revision});
 assert.ok(r.deadline-Date.now()>29000&&r.deadline-Date.now()<=30000);
 a.disconnect();await wait(40);
 assert.equal(!!r.members[0].bot,false);assert.equal(r.timer,null);assert.ok(r.members[0].reconnectUntil>Date.now());
 const replacement=await client();await call(replacement,'join',{code:r.code,token:made.token});
 await wait(200);assert.equal(!!r.members[0].bot,false);assert.equal(r.members[0].reconnectUntil,null);assert.ok(r.timer);
 replacement.disconnect();await wait(240);
 assert.equal(r.members[0].bot,true);assert.equal(r.state.players[0].ai,true);assert.ok(r.timer);
 const returned=await client();await call(returned,'join',{code:r.code,token:made.token});
 assert.equal(r.members[0].bot,false);assert.equal(r.state.players[0].ai,false);assert.ok(r.deadline-Date.now()>29000);
});

test('2v2 swaps require consent, retain host and credentials, reject in-game and stale requests',async t=>{
 const {server,client}=await fixture(t,{turnMs:600000});const clients=await Promise.all([client(),client(),client(),client()]);
 const made=await call(clients[0],'create',{name:'换位甲',rules:'skills2v2'}),room=server.rooms.get(made.room.code);
 for(let i=1;i<4;i++)await call(clients[i],'join',{code:room.code,name:`换位${i}`});
 const ids=room.members.map(m=>m.id),token=room.members[0].token;
 assert.equal((await call(clients[0],'swap-request',{revision:room.revision,target:ids[1]})).ok,true);
 const requestId=room.swap.id;
 assert.equal((await call(clients[2],'swap-reply',{revision:room.revision,requestId,decision:'accept'})).ok,false);
 assert.equal((await call(clients[1],'swap-reply',{revision:room.revision,requestId,decision:'accept'})).ok,true);
 assert.deepEqual(room.members.map(m=>m.id),[ids[1],ids[0],ids[2],ids[3]]);assert.equal(room.hostId,ids[0]);assert.equal(room.members[1].token,token);
 assert.equal((await call(clients[1],'swap-reply',{revision:room.revision,requestId,decision:'accept'})).ok,false);
 assert.equal((await call(clients[0],'start',{revision:room.revision})).ok,true);
 assert.equal((await call(clients[0],'swap-request',{revision:room.revision,target:ids[2]})).ok,false);
 room.state.phase='won';room.state.winner=0;
 await call(clients[0],'swap-request',{revision:room.revision,target:ids[2]});
 await call(clients[2],'swap-reply',{revision:room.revision,requestId:room.swap.id,decision:'reject'});assert.equal(room.swap,null);assert.ok(room.state);
 await call(clients[0],'swap-request',{revision:room.revision,target:ids[2]});
 await call(clients[2],'swap-reply',{revision:room.revision,requestId:room.swap.id,decision:'accept'});assert.equal(room.state,null);
 assert.equal((await call(clients[0],'start',{revision:room.revision})).ok,true);assert.equal(room.state.players[2].name,'换位甲');
});
test('skill rooms keep hands private, enforce ownership and revisions, restore on reconnect',async t=>{
  const {server,client}=await fixture(t,{rollDie:()=>1,cardRandom:()=>0});const a=await client(),b=await client();
  const created=await call(a,'create',{name:'甲',rules:'skills'});await call(b,'join',{code:created.room.code,name:'乙'});
  const r=server.rooms.get(created.room.code);await call(a,'start',{revision:r.revision});await wait(15);
  assert.deepEqual(a.room.state.players[0].hand,['dice','dice']);assert.deepEqual(a.room.state.players[1].hand,[null,null]);
  assert.deepEqual(b.room.state.players[0].hand,[null,null]);assert.deepEqual(b.room.state.players[1].hand,['dice','dice']);
  assert.equal((await call(b,'card',{revision:r.revision,index:0,args:{piece:0,value:6}})).ok,false);
  assert.equal((await call(a,'card',{revision:r.revision,index:0,args:{piece:0,value:9}})).ok,false);assert.equal(r.state.players[0].hand.length,2);
  const revision=r.revision;assert.equal((await call(a,'card',{revision,index:0,args:{piece:0,value:6}})).ok,true);
  assert.equal((await call(a,'card',{revision,index:0,args:{piece:0,value:6}})).ok,false);
  a.disconnect();await wait(10);const c=await client();const restored=await call(c,'join',{code:r.code,token:created.token});
  assert.deepEqual(restored.room.state.players[0].hand,['dice']);assert.equal(restored.room.state.players[0].pieces[0],0);assert.equal(restored.room.state.forcedDie,null);
  assert.deepEqual(restored.room.state.players[1].hand,[null,null]);
  await call(c,'roll',{revision:r.revision,die:2});assert.equal(r.state.die,1);
  assert.equal((await call(c,'card',{revision:r.revision,index:0,args:{piece:0,value:1}})).ok,false);
});
test('steal stays private in broadcasts and logs and leaves timeout deadline intact',async t=>{
  const {server,client}=await fixture(t,{cardRandom:()=>0});const a=await client(),b=await client();
  const made=await call(a,'create',{name:'甲',rules:'skills'});await call(b,'join',{name:'乙',code:made.room.code});
  const r=server.rooms.get(made.room.code);await call(a,'start',{revision:r.revision});
  r.state.players[0].hand=['steal'];r.state.players[1].hand=['missile','shield'];const deadline=r.deadline;
  assert.equal((await call(a,'card',{revision:r.revision,index:0,args:{target:2}})).ok,true);await wait(15);
  assert.equal(r.deadline,deadline);assert.deepEqual(a.room.state.players[0].hand,['missile']);
  assert.deepEqual(b.room.state.players[0].hand,[null]);assert.deepEqual(a.room.state.players[1].hand,[null]);
  assert.ok(!JSON.stringify(b.room.cardLogs).includes('missile'));assert.deepEqual(b.room.state.players[1].hand,['shield']);
});
test('two devices synchronize; dice and turn ownership are authoritative; revisions reject duplicates',async t=>{
  const {server,client}=await fixture(t,{rollDie:()=>6});const a=await client(),b=await client();
  const created=await call(a,'create',{name:'小红'});const code=created.room.code;
  const joined=await call(b,'join',{code,name:'小蓝'});assert.equal(joined.ok,true);
  const r=server.rooms.get(code);assert.equal((await call(b,'start',{revision:r.revision})).ok,false);
  assert.equal((await call(a,'start',{revision:r.revision})).ok,true);
  assert.equal((await call(b,'roll',{revision:r.revision})).ok,false);
  const revision=r.revision;
  assert.equal((await call(a,'roll',{revision,die:1})).ok,true);assert.equal(r.state.die,6);
  assert.equal((await call(a,'roll',{revision})).ok,false);
  assert.equal((await call(a,'move',{revision:r.revision,piece:9})).ok,false);
  assert.equal((await call(a,'move',{revision:r.revision,piece:0})).ok,true);
  await wait(20);assert.deepEqual(a.room.state,b.room.state);assert.equal(b.room.state.players[0].pieces[0],0);
  assert.ok(!JSON.stringify(b.room).includes(created.token));
  assert.equal((await call(b,'join',{code,token:'fake',name:'冒名'})).ok,false);
});
test('refresh token restores a seat; lobby host transfers; rooms remain isolated',async t=>{
  const {server,client}=await fixture(t);const a=await client(),b=await client(),other=await client();
  const first=await call(a,'create',{name:'房主'});await call(b,'join',{code:first.room.code,name:'朋友'});
  const isolated=await call(other,'create',{name:'另一桌'});assert.equal(isolated.room.members.length,1);
  a.disconnect();await wait(20);const renewed=await client();const resumed=await call(renewed,'join',{code:first.room.code,token:first.token});
  assert.equal(resumed.memberId,first.memberId);assert.equal(resumed.room.members.length,2);
  await call(renewed,'leave');assert.equal(server.rooms.get(first.room.code).members[0].name,'朋友');
  assert.equal(server.rooms.get(isolated.room.code).members.length,1);
});
test('rooms enforce capacity, input validation and no late joins; explicit leave retains a bot seat',async t=>{
  const {server,client}=await fixture(t);const clients=await Promise.all(Array.from({length:5},client));
  assert.equal((await call(clients[0],'create',{name:'<img onerror=x>'})).ok,false);
  const created=await call(clients[0],'create',{name:'玩家1'});const code=created.room.code;
  for(let i=1;i<4;i++)assert.equal((await call(clients[i],'join',{code,name:`玩家${i+1}`})).ok,true);
  assert.equal((await call(clients[4],'join',{code,name:'多余玩家'})).ok,false);
  await call(clients[0],'start',{revision:server.rooms.get(code).revision});
  assert.equal((await call(clients[4],'join',{code,name:'迟到'})).ok,false);
  await call(clients[1],'leave');assert.equal(server.rooms.has(code),true);assert.equal(server.rooms.get(code).members[1].bot,true);
});
test('operation timeout advances a stalled game and resume rearms a fully disconnected room',async t=>{
  const {server,client}=await fixture(t,{rollDie:()=>1,turnMs:90});const a=await client(),b=await client();
  const created=await call(a,'create',{name:'甲'}),joined=await call(b,'join',{code:created.room.code,name:'乙'});const r=server.rooms.get(created.room.code);
  await call(a,'start',{revision:r.revision});await wait(115);assert.ok(r.state.turn>=2);
  a.disconnect();b.disconnect();await wait(30);assert.equal(r.timer,null);
  const c=await client();await call(c,'join',{code:r.code,token:joined.token});assert.ok(r.deadline>Date.now());
});

test('leaving host is replaced by a skill-using bot; ownership transfers, invalid token cannot reclaim and last human deletes room',async t=>{
  const {server,client}=await fixture(t,{rollDie:()=>1,cardRandom:()=>0,botDelayMs:15});const a=await client(),b=await client();
  const created=await call(a,'create',{name:'甲',rules:'skills'});const joined=await call(b,'join',{code:created.room.code,name:'乙'});
  const r=server.rooms.get(created.room.code);await call(a,'start',{revision:r.revision});
  r.state.players[0].hand=['double'];const before=r.state.players[0].pieces.slice();
  await call(a,'leave');assert.equal(r.members[0].bot,true);assert.equal(r.state.players[0].ai,true);assert.deepEqual(before,[-1,-1,-1,-1]);
  assert.equal((await call(a,'join',{code:r.code,token:'invalid-token'})).ok,false);
  for(let i=0;i<30&&r.state.current===0;i++)await wait(10);
  assert.equal(r.state.current,1);assert.equal(r.state.players[0].stats.cardsUsed,1);assert.ok(r.state.players[0].pieces.some(p=>p>0));
  assert.equal(b.room.host,joined.memberId);assert.ok(b.room.members[0].bot);assert.ok(b.room.state.players[0].hand.every(c=>c===null));
  r.state.phase='won';assert.equal((await call(b,'start',{revision:r.revision})).ok,true);assert.equal(r.state.players[0].ai,true);
  await call(b,'leave');assert.equal(server.rooms.has(r.code),false);
});
test('bot takes over a pending move without rerolling; non-current departure does not reset human deadline',async t=>{
  const {server,client}=await fixture(t,{rollDie:()=>6,botDelayMs:15});const a=await client(),b=await client();
  const created=await call(a,'create',{name:'甲'});await call(b,'join',{code:created.room.code,name:'乙'});const r=server.rooms.get(created.room.code);
  await call(a,'start',{revision:r.revision});await call(a,'roll',{revision:r.revision});
  await call(a,'leave');for(let i=0;i<20&&r.state.moves===0;i++)await wait(10);
  assert.ok(r.state.moves>0);assert.equal(r.state.players[0].pieces[0],0);
  await call(b,'leave');assert.equal(server.rooms.size,0);
  const c=await client(),d=await client();const next=await call(c,'create',{name:'丙'});await call(d,'join',{code:next.room.code,name:'丁'});
  const room=server.rooms.get(next.room.code);await call(c,'start',{revision:room.revision});const deadline=room.deadline;
  await call(d,'leave');assert.equal(room.deadline,deadline);assert.equal(room.state.current,0);
});

test('online player can move twice with cards and then take the normal turn',async t=>{
  const {server,client}=await fixture(t,{rollDie:()=>1,cardRandom:()=>0});const a=await client(),b=await client();
  const made=await call(a,'create',{name:'甲',rules:'skills'});await call(b,'join',{name:'乙',code:made.room.code});
  const r=server.rooms.get(made.room.code);await call(a,'start',{revision:r.revision});
  for(const value of [2,4])assert.equal((await call(a,'card',{revision:r.revision,index:0,args:{piece:0,value}})).ok,true);
  assert.equal(r.state.players[0].hand.length,0);
  assert.equal((await call(a,'roll',{revision:r.revision})).ok,true);assert.equal(r.state.die,1);
  assert.equal((await call(a,'move',{revision:r.revision,piece:0})).ok,true);
  assert.equal(r.state.players[0].pieces[0],5);assert.equal(r.state.current,1);
});

test('pending rewards are private; only owner may discard, including out of turn',async t=>{
 const {server,client}=await fixture(t,{cardRandom:()=>0});const a=await client(),b=await client();
 const made=await call(a,'create',{name:'甲',rules:'skills'});await call(b,'join',{name:'乙',code:made.room.code});
 const r=server.rooms.get(made.room.code);await call(a,'start',{revision:r.revision});
 r.state.players[1].hand=Array(HAND_LIMIT).fill('dice');r.state.players[1].pendingCards=['shield','missile'];
 assert.equal((await call(a,'discard',{revision:r.revision,index:HAND_LIMIT})).ok,false);
 assert.equal((await call(b,'discard',{revision:r.revision,index:0})).ok,true);await wait(10);
 assert.deepEqual(a.room.state.players[1].pendingCards,[null]);assert.deepEqual(b.room.state.players[1].pendingCards,['missile']);
 assert.equal(r.state.current,0);assert.equal(r.state.players[1].hand.at(-1),'shield');
 const rev=r.revision;assert.equal((await call(b,'discard',{revision:rev,index:HAND_LIMIT})).ok,true);
 assert.deepEqual(r.state.players[1].pendingCards,[]);
 assert.equal(r.state.players[1].hand.at(-1),'shield');
 assert.equal((await call(b,'discard',{revision:rev,index:0})).ok,false);
});


test('returning owner reclaims bot seat without changing board or allowing tokenless takeover',async t=>{
 const {server,client}=await fixture(t,{botDelayMs:10000});const a=await client(),b=await client();
 const made=await call(a,'create',{name:'甲'});await call(b,'join',{code:made.room.code,name:'乙'});
 const r=server.rooms.get(made.room.code);await call(a,'start',{revision:r.revision});
 r.state.players[0].pieces[0]=20;await call(a,'leave');
 assert.equal((await call(a,'join',{code:r.code,name:'甲'})).ok,false);
 const back=await call(a,'join',{code:r.code,token:made.token});assert.equal(back.ok,true);
 assert.equal(back.memberId,made.memberId);assert.equal(r.members[0].bot,false);assert.equal(r.state.players[0].ai,false);
 assert.equal(r.state.players[0].pieces[0],20);assert.ok(r.deadline-Date.now()>29000 && r.deadline-Date.now()<=30000);
 assert.equal((await call(a,'roll',{revision:r.revision})).ok,true);
});


test('host transfer validates ownership and survives disconnect grace and rematch',async t=>{
 const {server,client}=await fixture(t,{disconnectGraceMs:120,turnMs:600000,botDelayMs:600000});const a=await client(),b=await client();
 const made=await call(a,'create',{name:'甲'}),r=server.rooms.get(made.room.code);const joined=await call(b,'join',{name:'乙',code:r.code});
 assert.equal((await call(b,'transfer-host',{revision:r.revision,target:joined.memberId})).ok,false);
 assert.equal((await call(a,'transfer-host',{revision:r.revision,target:'unknown'})).ok,false);
 assert.equal((await call(a,'transfer-host',{revision:r.revision,target:joined.memberId})).ok,true);assert.equal(r.hostId,joined.memberId);
 assert.equal((await call(a,'start',{revision:r.revision})).ok,false);assert.equal((await call(b,'start',{revision:r.revision})).ok,true);
 b.disconnect();await wait(35);assert.equal(r.hostId,joined.memberId);
 const restored=await client();await call(restored,'join',{code:r.code,token:joined.token});await wait(140);assert.equal(r.hostId,joined.memberId);
 restored.disconnect();await wait(180);assert.equal(r.hostId,made.memberId);assert.equal(r.members[1].bot,true);
 r.state.phase='won';assert.equal((await call(a,'start',{revision:r.revision})).ok,true);
 const back=await client();await call(back,'join',{code:r.code,token:joined.token});assert.equal(r.hostId,made.memberId);
 await call(a,'leave');assert.equal(r.hostId,joined.memberId);
});
test('waiting host disconnect expires after grace and successor can start',async t=>{
 const {server,client}=await fixture(t,{disconnectGraceMs:100,turnMs:600000});const a=await client(),b=await client(),c=await client();
 const made=await call(a,'create',{name:'甲'}),r=server.rooms.get(made.room.code);const joined=await call(b,'join',{name:'乙',code:r.code});await call(c,'join',{name:'丙',code:r.code});
 a.disconnect();await wait(30);assert.equal(r.hostId,made.memberId);await wait(150);assert.equal(r.hostId,joined.memberId);assert.equal(r.members.length,2);assert.equal((await call(b,'start',{revision:r.revision})).ok,true);
});

test('rematch ready belongs to finished match, cancels on disconnect and resets on start',async t=>{
 const {server,client}=await fixture(t,{turnMs:600000,disconnectGraceMs:500});const a=await client(),b=await client();
 const made=await call(a,'create',{name:'甲'}),r=server.rooms.get(made.room.code);const joined=await call(b,'join',{name:'乙',code:r.code});
 assert.equal((await call(a,'ready',{matchId:'bad',ready:true})).ok,false);await call(a,'start',{revision:r.revision});
 const matchId=r.state.matchId;assert.equal((await call(b,'ready',{matchId,ready:true})).ok,false);r.state.phase='won';
 assert.equal((await call(b,'ready',{matchId,ready:true})).ok,true);await wait(15);assert.equal(a.room.members[1].ready,true);
 assert.equal((await call(b,'ready',{matchId,ready:false})).ok,true);assert.equal(r.members[1].readyMatch,null);
 await call(b,'ready',{matchId,ready:true});b.disconnect();await wait(20);assert.equal(r.members[1].readyMatch,null);
 const back=await client();const restored=await call(back,'join',{code:r.code,token:joined.token});assert.equal(restored.room.members[1].ready,false);
 await call(back,'ready',{matchId,ready:true});await call(a,'start',{revision:r.revision});assert.ok(r.members.every(m=>!m.readyMatch));
 assert.equal((await call(back,'ready',{matchId,ready:true})).ok,false);
});

test('invalid saved seat never creates a duplicate member and missing rooms expose stable errors',async t=>{
 const {server,client}=await fixture(t),a=await client(),b=await client();const made=await call(a,'create',{name:'甲'}),r=server.rooms.get(made.room.code);
 const bad=await call(b,'join',{code:r.code,name:'甲',token:'expired-token'});assert.equal(bad.ok,false);assert.equal(bad.code,'SEAT_NOT_FOUND');assert.equal(r.members.length,1);
 const missing=await call(b,'join',{code:'NOTHERE',token:'expired-token'});assert.equal(missing.code,'ROOM_NOT_FOUND');
 assert.equal((await call(b,'join',{code:r.code,name:'乙'})).ok,true);assert.equal(r.members.length,2);
});

test('wake on the same connection does not invalidate actions or replay another seat’s move', async t => {
  const {server, client} = await fixture(t, {rollDie: () => 6});
  const a = await client(), b = await client();
  const made = await call(a, 'create', {name:'甲', rules:'skills'});
  const code = made.room.code, r = server.rooms.get(code);
  const joined = await call(b, 'join', {name:'乙', code});
  assert.equal(b.room, undefined, 'join acknowledgement replaces the duplicate broadcast');
  await call(a, 'start', {revision:r.revision});
  const revision = r.revision, deadline = r.deadline;
  const checked = await call(b, 'join', {code, token:joined.token, revision});
  assert.equal(checked.unchanged, true);
  assert.equal(checked.room, undefined);
  assert.equal(r.revision, revision);
  assert.equal(r.deadline, deadline);
  assert.ok((await call(a, 'roll', {revision})).ok);
  const current = await call(b, 'join', {code, token:joined.token, revision});
  assert.equal(current.room.revision, revision + 1);
  assert.equal(current.room.event, null);
  assert.equal(current.room.state.die, 6);
  assert.deepEqual(current.room.state.players[0].hand, [null,null]);
});

test('room updates carry only the visible history and keep the server state intact', async t => {
  const {server, client} = await fixture(t);
  const a = await client(), b = await client();
  const made = await call(a, 'create', {name:'甲', rules:'skills'});
  const code = made.room.code, r = server.rooms.get(code);
  await call(b, 'join', {name:'乙', code});
  await call(a, 'start', {revision:r.revision});
  for (let i = 0; i < 6; i++) {
    const player = r.state.players[r.state.current];
    player.hand = ['recycle'];
    assert.ok((await call(i % 2 ? b : a, 'card', {revision:r.revision, index:0})).ok);
  }
  const {room} = await call(a, 'join', {code, token:made.token});
  assert.ok(r.state.notices.length > 4);
  assert.deepEqual(room.state.notices, r.state.notices.slice(-4));
  assert.equal(room.cardLogs.length, 4);
  assert.ok(!('logs' in room));
});
