import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {createGameServer} from '../server/index.js';
const server=createGameServer({turnMs:600000}),address=await server.listen(0),browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const a=await browser.newPage({viewport:{width:390,height:844}}),b=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
 for(const p of [a,b]){p.on('pageerror',e=>errors.push(e.message));await p.goto(`http://127.0.0.1:${address.port}`);await p.locator('#online-open').click();}
 await a.locator('#room-create').click();await expect(a.locator('#room-card')).toBeVisible();const r=[...server.rooms.values()][0];
 await b.locator('#room-code').fill(r.code);await b.locator('#room-join').click();await a.locator('#room-start').click();
 await expect(b.locator('#signal-controls')).toBeVisible();const deadline=r.deadline,revision=r.revision;
 await b.locator('#signal-controls>button').click();await expect(b.locator('#signal-menu button')).toHaveCount(5);await b.locator('[data-signal="bomb"]').click();
 for(const p of [a,b])await expect(p.locator('.airport-signal strong')).toHaveText('我要开炸了！');
 assert.equal(r.deadline,deadline);assert.equal(r.revision,revision);
 await b.locator('#signal-controls>button').click();await expect(b.locator('[data-signal="nice"]')).toBeDisabled();
 await a.screenshot({path:'artifacts/signals-mobile.png'});
 await expect(a.locator('.airport-signal')).toHaveCount(0,{timeout:4500});
 await a.reload();await expect(a.locator('#signal-controls')).toBeVisible();await expect(a.locator('.airport-signal')).toHaveCount(0);
 assert.deepEqual(errors,[]);console.log('PASS: five signals in classic online play, off-turn broadcast to both phones, cooldown, expiry, no replay or turn changes.');
}finally{await browser.close();await server.close();}
