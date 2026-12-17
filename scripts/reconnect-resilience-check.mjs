import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {createGameServer} from '../server/index.js';
const server=createGameServer({rollDie:()=>6,turnMs:600000}),address=await server.listen(0),browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const a=await browser.newPage({viewport:{width:390,height:844}}),b=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
 for(const p of [a,b]){p.on('pageerror',e=>errors.push(e.message));await p.goto(`http://127.0.0.1:${address.port}`);}
 await a.locator('#online-open').click();await a.locator('#online-name').fill('甲');await a.locator('#room-create').click();await expect(a.locator('#room-card')).toBeVisible();const r=[...server.rooms.values()][0];
 assert.equal(await a.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.includes('/browser-'))),false);
 await a.locator('#room-invite').click();await expect.poll(()=>a.locator('#invite-qr').evaluate(c=>c.width)).toBe(150);
 await b.locator('#online-open').click();await b.locator('#room-code').fill(r.code);await b.locator('#room-join').click();await a.locator('#room-start').click();await expect(a.locator('#roll')).toBeEnabled();
 await a.locator('#roll').click();await expect(a.locator('[data-piece="0"]')).toBeVisible();await a.locator('[data-piece="0"]').click();await expect.poll(()=>r.state.players[0].pieces[0]).toBe(0);await expect(a.locator('#roll')).toBeEnabled();
 const match=r.state.matchId,seat=r.members[0].id,pieces=[...r.state.players[0].pieces];
 await a.context().setOffline(true);server.io.sockets.sockets.get(r.members[0].socketId)?.conn.close();await expect(a.locator('#connection-banner')).toContainText('重连');
 const start=performance.now();await a.context().setOffline(false);await a.evaluate(()=>window.dispatchEvent(new Event('online')));await expect(a.locator('#roll')).toBeEnabled();const elapsed=Math.round(performance.now()-start);
 assert.equal(r.members[0].id,seat);assert.equal(r.state.matchId,match);assert.deepEqual(r.state.players[0].pieces,pieces);assert.equal(r.members.length,2);
 await a.reload();await expect(a.locator('#roll')).toBeEnabled();assert.equal(r.state.matchId,match);assert.deepEqual(r.state.players[0].pieces,pieces);
 // Checking an active connection must not invalidate someone else's command.
 const revision=r.revision,deadline=r.deadline;
 let checks=0;
 server.io.sockets.sockets.get(r.members[0].socketId).on('join',()=>checks++);
 await a.evaluate(()=>{for(let i=0;i<5;i++)window.dispatchEvent(new Event('online'));});
 await expect.poll(()=>checks).toBe(1);
 assert.equal(r.revision,revision);
 assert.equal(r.deadline,deadline);
 await a.locator('#roll').click();await expect(a.locator('[data-piece="0"]')).toBeVisible();await a.locator('[data-piece="0"]').click();await a.evaluate(()=>window.dispatchEvent(new Event('online')));await expect(a.locator('#roll')).toBeEnabled();assert.equal(r.state.players[0].pieces[0],10);
 const beforeRetry=r.state.matchId;let transport=server.io.sockets.sockets.get(r.members[0].socketId),original=transport.listeners('join')[0],attempts=0;
 transport.removeAllListeners('join');transport.on('join',(data,ack)=>{if(attempts++===0)ack({ok:false,error:'操作太频繁，请稍后再试'});else original(data,ack);});
 await a.evaluate(()=>window.dispatchEvent(new Event('online')));await expect.poll(()=>attempts).toBe(2);assert.equal(r.state.matchId,beforeRetry);assert.ok(await a.evaluate(()=>localStorage.getItem('flight-room')));
 transport=server.io.sockets.sockets.get(r.members[0].socketId);const oldSocket=transport.id;transport.removeAllListeners('join');transport.on('join',()=>{});
 await a.evaluate(()=>window.dispatchEvent(new Event('online')));await expect.poll(()=>r.members[0].socketId,{timeout:8000}).not.toBe(oldSocket);await expect(a.locator('#roll')).toBeEnabled();assert.equal(r.members[0].id,seat);assert.equal(r.state.matchId,beforeRetry);
 assert.deepEqual(errors,[]);console.log(`PASS: throttled restore preserves seat; stale transport recovered; mobile dice/move, lazy QR, offline recovery ${elapsed}ms on local test network, stable seat/board, refresh and coalesced wake.`);
}finally{await browser.close();await server.close();}

