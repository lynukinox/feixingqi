import {existsSync,readFileSync,writeFileSync,mkdirSync,renameSync} from 'node:fs';
import {dirname} from 'node:path';

// Persist outside dist: snapshots contain seat tokens and private hands.
export function loadRooms(path,ttl){
  if(!path||!existsSync(path))return [];
  const original = readFileSync(path);
  const data = JSON.parse(original.toString('utf8'));
  if(data.version!==1||!Array.isArray(data.rooms))throw Error('房间存档格式无效，请保留文件并检查版本');
  // Older servers persisted empty lobbies when their last seat timed out.
  // Preserve the exact file before any migration or subsequent save can replace it.
  const valid = data.rooms.filter(r =>
    /^[0-9A-F]{6}$/.test(r?.code) && Array.isArray(r.members) && r.members.length > 0);
  if (valid.length !== data.rooms.length) {
    const backup = path + '.recovery-' + Date.now() + '.bak';
    writeFileSync(backup, original, {flag:'wx', mode:0o600});
    const empty = data.rooms.filter(r => !r?.state && Array.isArray(r?.members) && !r.members.length).length;
    console.warn(`Room recovery: backed up to ${backup}, skipped ${data.rooms.length - valid.length} invalid rooms (${empty} empty lobbies), retained ${valid.length} before expiry`);
  }
  return valid.filter(r=>Date.now()-r.updated<ttl).map(r=>{
    // Migrate the old mixed action feed. The game displays four card plays.
    r.cardLogs = (r.cardLogs ?? r.logs?.filter(entry =>
      entry.kind === 'card' || entry.text.includes('使用了「')) ?? []).slice(0, 4);
    delete r.logs;
    if(r.state)r.state.monsters??=[];
    if(r.state)r.state.bombs??=[];
    if(r.state)r.state.players.forEach(p=>{
      p.completedTurns??=Math.max(0,r.state.round-1);
      p.stats??={captures:0,destroyed:0,cardsUsed:0};
      p.stats.enemyKills??=p.stats.captures??0;
      p.pendingCards??=[];
      p.cruise??=[false,false,false,false];
    });
    return {...r,event:null,timer:null,deadline:null,members:r.members.map(m=>({...m,socketId:null,readyMatch:null}))};
  });
}

// Reuse the serialized records of idle rooms. Always replace the complete file
// atomically before broadcasting, and rebuild every record on shutdown.
export function createRoomWriter(path, rooms) {
  if (!path) return () => {};
  mkdirSync(dirname(path), {recursive: true});
  const records = new WeakMap();
  return function persist(changed) {
    const rows = [];
    for (const room of rooms.values()) {
      if (!changed || room === changed || !records.has(room)) {
        const {timer, event, deadline, ...data} = room;
        data.members = room.members.map(m => ({...m, socketId: null}));
        records.set(room, JSON.stringify(data));
      }
      rows.push(records.get(room));
    }
    writeFileSync(path + '.tmp', '{"version":1,"rooms":[' + rows.join(',') + ']}', 'utf8');
    renameSync(path + '.tmp', path);
  };
}

export function saveRooms(path, rooms) {
  createRoomWriter(path, rooms)();
}
