import {chromium,expect} from '@playwright/test';
import {createGameServer} from '../server/index.js';
const server=createGameServer({turnMs:600000}),address=await server.listen(0);
const browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const a=await browser.newPage({viewport:{width:390,height:844}}),b=await browser.newPage({viewport:{width:390,height:844}});
 for(const page of [a,b]){await page.goto(`http://127.0.0.1:${address.port}`);await page.locator('#online-open').click();}
 await a.locator('#online-rules').selectOption('skills');await a.locator('#room-create').click();await expect(a.locator('#room-card')).toBeVisible();
 const room=[...server.rooms.values()][0];await b.locator('#room-code').fill(room.code);await b.locator('#room-join').click();await a.locator('#room-start').click();
 await expect(a.locator('.seat-connection')).toHaveText(['在线','在线']);
 await b.context().setOffline(true);
 // Close the transport as well to simulate the server detecting loss promptly.
 server.io.sockets.sockets.get(room.members[1].socketId).conn.close();
 await expect(b.locator('#connection-banner')).toContainText('正在自动重连');
 await expect(a.locator('.seat-connection').nth(1)).toHaveText(/等待重连 .* 秒/);
 await b.context().setOffline(false);
 await expect(b.locator('#connection-banner')).toContainText('已恢复操作',{timeout:15000});
 await expect(a.locator('.seat-connection').nth(1)).toHaveText('在线');
 await b.locator('#room-summary').click();
 await b.locator('#room-leave').click();await b.locator('#room-leave').click();
 await expect(a.locator('.seat-connection').nth(1)).toHaveText('电脑接管');
 await a.screenshot({path:'artifacts/connection-status-mobile.png'});
 console.log('PASS: mobile player statuses, disconnect, reconnect and computer takeover.');
}finally{await browser.close();await server.close();}
