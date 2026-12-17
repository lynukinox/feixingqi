import {createIdeaInbox,loadInboxKey} from './idea-inbox.js';
import {createIdeaStore} from './idea-store.js';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes,randomInt} from 'node:crypto';
import {Server} from 'socket.io';
import {loadRooms,createRoomWriter} from './room-store.js';
import {SIGNALS} from '../src/signals.js';
import {normalizeCardPool,createState,roll,move,endTurn,legalPieces,chooseAI,chooseAICard,useCard,discardCard,autoDiscard,resolveDisrupt,autoDisrupt,COLORS} from '../src/engine.js';

export function createGameServer({rollDie=()=>randomInt(1,7),turnMs=30000,disconnectGraceMs=15000,cardRandom=max=>randomInt(max),storagePath=null,ideaStoragePath=storagePath?resolve(storagePath,'../ideas.json'):null,inboxAdminKey=null,roomTtlMs=24*60*60*1000,botDelayMs=900}={}) {
  const inbox=createIdeaInbox(ideaStoragePath?resolve(ideaStoragePath,'../inbox.json'):null,inboxAdminKey);
  const restoredRooms=loadRooms(storagePath,Infinity),ideaStore=createIdeaStore(ideaStoragePath);
  for(const room of restoredRooms)if(room.ideas?.length||room.ideaArchiveId)ideaStore.ensure(room);
  const rooms=new Map(restoredRooms.filter(r=>Date.now()-r.updated<roomTtlMs).map(r=>[r.code,r])),root=resolve(fileURLToPath(new URL('../dist',import.meta.url)));
  const persist = createRoomWriter(storagePath, rooms);
  if (restoredRooms.some(r => r.ideaArchiveId)) persist();
  let closing=false;
  const offlineTimers=new Map();
  function cancelOffline(m){clearTimeout(offlineTimers.get(m.id));offlineTimers.delete(m.id);m.reconnectUntil=null;}
  function waitForReconnect(r,m){
    if(m.socketId||m.bot||offlineTimers.has(m.id))return;
    m.reconnectUntil=Date.now()+disconnectGraceMs;
    const timer=setTimeout(()=>{
      offlineTimers.delete(m.id);m.reconnectUntil=null;
      if(closing||rooms.get(r.code)!==r||m.socketId||m.bot)return;
      const index=r.members.indexOf(m);if(index<0)return;
      if (!r.state) {
        r.members.splice(index, 1);
        if (r.members.length) publish(r);
        else { rooms.delete(r.code); persist(); }
        return;
      }
      m.bot=true;r.state.players[index].ai=true;
      if(r.state.current===index)arm(r);
      publish(r,{kind:'takeover',player:r.state.players[index].id});
    },disconnectGraceMs);timer.unref();offlineTimers.set(m.id,timer);
  }
  const http=createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');
    if(req.url==='/health'){res.writeHead(200,{'Content-Type':'application/json'});res.end('{"ok":true}');return;}
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
    try {
      const path=decodeURIComponent(new URL(req.url,'http://local').pathname);
      const file=resolve(root,'.'+(path==='/'?'/index.html':path));
      if(!file.startsWith(root+sep)||!(await stat(file)).isFile())throw Error();
      const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.txt':'text/plain; charset=utf-8','.png':'image/png','.woff2':'font/woff2'};
      const hashedAsset=/^\/assets\/[\w.-]+-[\w-]{8}\.(js|css)$/.test(path);
      const headers={'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':hashedAsset?'public, max-age=31536000, immutable':extname(file)==='.html'?'no-store':'public, max-age=300'};
      let servedFile=file;
      if(hashedAsset||path==='/board.svg'){
        headers.Vary='Accept-Encoding';
        const gzip=(req.headers['accept-encoding']||'').split(',').some(entry=>{
          const [encoding,quality]=entry.trim().toLowerCase().split(/\s*;\s*/);
          return encoding==='gzip'&&(!quality||Number(quality.replace(/^q=/,''))>0);
        });
        if(gzip&&(await stat(file+'.gz').catch(()=>null))?.isFile()){
          servedFile=file+'.gz';headers['Content-Encoding']='gzip';
        }
      }
      const content=req.method==='HEAD'?undefined:await readFile(servedFile);
      res.writeHead(200,headers);
      res.end(content);
    }catch{res.writeHead(404);res.end('Not found');}
  });
  const io=new Server(http,{transports:['websocket'],maxHttpBufferSize:8192,serveClient:false,allowRequest:(req,done)=>{
    try{done(null,!req.headers.origin||new URL(req.headers.origin).host===req.headers.host);}catch{done(null,false);}
  }});
  const hostOf=r=>{
    const previous=r.members.find(m=>m.id===r.hostId&&!m.bot&&(m.socketId||m.reconnectUntil>Date.now()));
    r.hostId=previous?.id??r.members.find(m=>!m.bot&&m.socketId)?.id??r.members.find(m=>!m.bot)?.id;
    return r.hostId;
  };
  // Build public fields once per revision. Only the seat-specific view goes on the wire.
  function publicRoom(r, event = null) {
    return {
      code: r.code, rules: r.rules, cardPool: r.cardPool ?? normalizeCardPool(),
      finishGoal: r.finishGoal === 3 ? 3 : 4, teamMode: !!r.teamMode, swap: r.swap ?? null,
      revision: r.revision, host: r.hostId, deadline: r.deadline, lastDie: r.lastDie,
      serverTime: Date.now(), event, cardLogs: r.cardLogs,
      members: r.members.map(({id, name, socketId, bot, reconnectUntil, readyMatch}, i) => ({
        id, name, bot: !!bot, connected: !!socketId, reconnectUntil: reconnectUntil ?? null,
        ready: !!(socketId && !bot && r.state?.phase === 'won' && readyMatch === r.state.matchId),
        color: r.state?.players[i]?.id ?? i,
      })),
    };
  }
  function snapshot(r, member, shared = publicRoom(r)) {
    if (!r.state) return {...shared, state: null};
    const source = r.state, viewer = source.players[r.members.indexOf(member)];
    const players = source.players.map(p => {
      if (p === viewer) return p;
      const teammate = source.teamMode && viewer && p.id % 2 === viewer.id % 2;
      return {
        ...p, hand: teammate ? p.hand : p.hand.map(() => null),
        pendingCards: (p.pendingCards || []).map(() => null),
      };
    });
    const state = {...source, players, notices: source.notices?.slice(-4)};
    if (source.phase === 'disrupt' && viewer === source.players[source.current]) {
      state.disruptHand = source.players.find(p => p.id === source.disruptTarget).hand;
    }
    return {...shared, state};
  }
  function publish(r, event = null, joining = null) {
    const previous = r.hostId;
    hostOf(r);
    if (r.ideaArchiveId && previous !== r.hostId) ideaStore.ensure(r);
    if (r.swap && (!r.teamMode || r.state && r.state.phase !== 'won' ||
        [r.swap.from, r.swap.to].some(id => !r.members.some(m => m.id === id && m.socketId && !m.bot)))) {
      r.swap = null;
    }
    r.revision++;
    r.event = event;
    r.updated = Date.now();
    persist(r);
    const shared = publicRoom(r, event);
    for (const m of r.members) {
      if (m.socketId && m !== joining) io.to(m.socketId).emit('room', snapshot(r, m, shared));
    }
    // The joining client receives its private copy in the acknowledgement.
    if (joining) return snapshot(r, joining, shared);
  }
  function logCard(r, text, id) {
    r.cardLogs.unshift({text, color: COLORS[id]});
    r.cardLogs.length = Math.min(r.cardLogs.length, 4);
  }
  function arm(r){
    clearTimeout(r.timer);r.timer=null;r.deadline=null;
    if(!r.state||r.state.phase==='won'||!r.members.some(m=>m.socketId))return;
    const current=r.members[r.state.current];
    if(!current.socketId&&!current.bot){waitForReconnect(r,current);r.deadline=current.reconnectUntil;return;}
    const bot=!!r.members[r.state.current].bot,delay=bot?botDelayMs:turnMs;
    r.deadline=Date.now()+delay;
    r.timer=setTimeout(()=>{
      if(r.state.phase==='disrupt'){
        const result=autoDisrupt(r.state);
        logCard(r,'系统代选，'+result.text,r.state.players[r.state.current].id);
      }
      autoDiscard(r.state,r.state.players[r.state.current].id);
      if(bot&&r.state.phase==='roll'){
        const chosen=chooseAICard(r.state);
        if(chosen){const actor=r.state.players[r.state.current],result=useCard(r.state,chosen.index,chosen.args,cardRandom);
          if(result){logCard(r,result.text,actor.id);arm(r);publish(r,{kind:'card',card:result.kind,effects:result.effects});return;}}
      }
      if(r.state.phase==='roll')doRoll(r);
      else doMove(r,chooseAI(r.state));
    },delay);r.timer.unref();
  }
  function doRoll(r){
    const value = rollDie();
    roll(r.state, value);
    r.lastDie = value;
    const effects = legalPieces(r.state).length ? [] : endTurn(r.state, cardRandom);
    arm(r);publish(r,{kind:'roll',value,effects});
  }
  function doMove(r,piece){
    const actor=r.state.players[r.state.current],result=move(r.state,piece,cardRandom);if(!result)throw Error('请选择可以移动的飞机');
    result.effects.push(...endTurn(r.state,cardRandom));
    arm(r);publish(r,{kind:'move',player:actor.id,piece,route:result.route,monsterMoves:result.monsterMoves,effects:result.effects});
  }
  io.on('connection',socket=>{
    let rateStart=Date.now(),requests=0;
    const getRoom=()=>rooms.get(socket.data.room);
    function handler(event,fn){socket.on(event,(data,ack)=>{
      if(typeof ack!=='function')return;
      try{
        if(Date.now()-rateStart>10000){rateStart=Date.now();requests=0;}
        if(++requests>35)throw Error('操作太频繁，请稍后再试');
        if(!data||typeof data!=='object'||Array.isArray(data))throw Error('请求无效');
        ack({ok:true,...fn(data)});
      }catch(e){ack({ok:false,error:e.message,...(e.code?{code:e.code}:{})});}
    });}
    handler('inbox-submit',data=>inbox.submit(data));
    handler('inbox-list',data=>inbox.list(data));
    handler('inbox-review',data=>inbox.review(data));
    function join(r,m,rearm=false){
      if(m.socketId&&m.socketId!==socket.id){const old=io.sockets.sockets.get(m.socketId);if(old){old.data.room=null;old.leave(r.code);old.emit('replaced');}}
      cancelOffline(m);m.socketId=socket.id;socket.data.room=r.code;socket.data.member=m.id;socket.join(r.code);
      for(const other of r.members)waitForReconnect(r,other);
      if(r.state&&(rearm||!r.timer))arm(r);
      return {token:m.token,memberId:m.id,room:publish(r,null,m)};
    }
    function newMember(name){
      if(typeof name!=='string'||!name.trim()||name.trim().length>12||!/^[-\p{L}\p{N}_ .]+$/u.test(name.trim()))throw Error('昵称请用 1–12 个中英文字、数字或空格');
      return {id:randomBytes(8).toString('hex'),token:randomBytes(24).toString('hex'),name:name.trim(),socketId:null};
    }
    const ideaMember=()=>{const r=getRoom(),m=r?.members.find(m=>m.id===socket.data.member&&m.socketId===socket.id&&!m.bot);if(!m)throw Error('请先加入房间');return {r,m};};
    const shareIdeas=r=>{const book=ideaStore.ensure(r);r.updated=Date.now();persist(r);io.to(r.code).emit('ideas',{code:r.code,archiveId:book.id,items:book.items});};
    handler('idea-list',()=>{const {r}=ideaMember(),book=ideaStore.ensure(r);persist(r);return {code:r.code,archiveId:book.id,items:book.items};});
    handler('idea-archives',({tokens})=>({archives:ideaStore.discover(tokens)}));
    handler('idea-archive',({archiveId,token})=>{
      const {book,member}=ideaStore.authorize(archiveId,token),active=[...rooms.values()].find(r=>r.ideaArchiveId===book.id);if(active)ideaStore.ensure(active);
      return {archiveId:book.id,code:book.code,items:book.items,canReview:book.hostId===member.id};
    });
    handler('idea-archive-review',({archiveId,token,id,status})=>{
      const {book,member}=ideaStore.authorize(archiveId,token),active=[...rooms.values()].find(r=>r.ideaArchiveId===book.id);if(active)ideaStore.ensure(active);
      if(book.hostId!==member.id)throw Error('只有该收藏的房主可以审核');
      if(!['pending','accepted','declined'].includes(status))throw Error('审核状态无效');const idea=book.items.find(i=>i.id===id);if(!idea)throw Error('创意不存在');
      idea.status=status;ideaStore.save();if(active)shareIdeas(active);return {};
    });
    function submitIdea(items,m,{title,effect,requestId}){
      if(typeof requestId!=='string'||!/^[a-zA-Z0-9-]{8,64}$/.test(requestId))throw Error('提交标识无效，请重新打开创意箱');
      const previous=items.find(i=>i.authorId===m.id&&i.requestId===requestId);if(previous)return previous;
      if(typeof title!=='string'||!title.trim()||title.trim().length>24||typeof effect!=='string'||!effect.trim()||effect.trim().length>500)throw Error('卡名限 1–24 字，效果限 1–500 字');
      if(items.length>=50)throw Error('此收藏最多保存 50 个创意，请先导出收藏');
      if(items.filter(i=>i.authorId===m.id).length>=10)throw Error('每人每个收藏最多提交 10 个创意');
      const idea={id:randomBytes(8).toString('hex'),requestId,authorId:m.id,author:m.name||'玩家',title:title.trim(),effect:effect.trim(),status:'pending',createdAt:Date.now()};items.push(idea);return idea;
    }
    handler('idea-submit',data=>{const {r,m}=ideaMember();ideaStore.ensure(r);const idea=submitIdea(r.ideas,m,data);shareIdeas(r);return {id:idea.id};});
    handler('idea-personal',({token,name})=>ideaStore.personal(token,name));
    handler('idea-archive-submit',data=>{
      const {book,member}=ideaStore.authorize(data.archiveId,data.token),active=[...rooms.values()].find(r=>r.ideaArchiveId===book.id);if(active)ideaStore.ensure(active);
      const idea=submitIdea(book.items,member,data);ideaStore.save();if(active)shareIdeas(active);return {id:idea.id};
    });
    handler('idea-review',({id,status})=>{
      const {r,m}=ideaMember();if(r.hostId!==m.id)throw Error('只有房主可以审核创意');
      if(!['pending','accepted','declined'].includes(status))throw Error('审核状态无效');
      const idea=r.ideas?.find(i=>i.id===id);if(!idea)throw Error('创意不存在');
      idea.status=status;shareIdeas(r);return {};
    });
    handler('signal',({signal})=>{
      const r=getRoom(),m=r?.members.find(member=>member.id===socket.data.member&&member.socketId===socket.id&&!member.bot);
      if(!r?.state||!m)throw Error('请先加入对局');
      if(typeof signal!=='string'||!Object.hasOwn(SIGNALS,signal))throw Error('请选择已审核的快捷信号');
      if(Date.now()-(m.lastSignalAt??0)<5000)throw Error('请等待 5 秒后再发送信号');
      m.lastSignalAt=Date.now();const index=r.members.indexOf(m);
      io.to(r.code).emit('signal',{code:r.code,matchId:r.state.matchId,player:r.state.players[index].id,name:m.name,signal});
      return {cooldownMs:5000};
    });
    handler('create',({name,rules='classic',finishGoal=4,cardPool})=>{
      if(![3,4].includes(finishGoal))throw Error('请选择标准局或快速局');
      if(!['classic','skills','skills2v2'].includes(rules))throw Error('玩法无效');
      const teamMode=rules==='skills2v2';if(teamMode)rules='skills';
      const pool=normalizeCardPool(rules==='skills'?cardPool:undefined);
      if(getRoom())throw Error('请先离开当前房间');if(rooms.size>=200)throw Error('房间已满，请稍后重试');
      const m=newMember(name);let code;do{code=randomBytes(4).toString('hex').slice(0,6).toUpperCase();}while(rooms.has(code));
      const r={code,rules,teamMode,finishGoal,cardPool:pool,members:[m],state:null,revision:0,cardLogs:[],updated:Date.now(),timer:null,deadline:null};rooms.set(code,r);return join(r,m);
    });
    handler('join',({code,name,token,revision})=>{
      const r=rooms.get(typeof code==='string'?code.toUpperCase():'');if(!r)throw Object.assign(Error('房间不存在或已过期，请重新创建'),{code:'ROOM_NOT_FOUND'});
      if(getRoom()&&getRoom()!==r)throw Error('请先离开当前房间');
      const existing=typeof token==='string'?r.members.find(m=>m.token===token):null;
      if(typeof token==='string'&&!existing)throw Object.assign(Error('原席位已失效，请重新加入房间'),{code:'SEAT_NOT_FOUND'});
      if(existing){
        if (existing.socketId === socket.id && getRoom() === r) {
          if (revision === r.revision) return {unchanged: true, serverTime: Date.now()};
          return {token: existing.token, memberId: existing.id, room: snapshot(r, existing)};
        }
        if (getRoom()) throw Error('你已在房间中');
        const wasBot=!!existing.bot;
        if(wasBot){existing.bot=false;const i=r.members.indexOf(existing);if(r.state)r.state.players[i].ai=false;}
        return join(r,existing,wasBot&&r.state&&r.members[r.state.current]?.id===existing.id);
      }
      if(getRoom())throw Error('你已在房间中');if(r.state)throw Error('这局已经开始，请等待下一局');if(r.members.length>=4)throw Error('房间已满（最多 4 人）');
      const m=newMember(name);r.members.push(m);return join(r,m);
    });
    handler('swap-request',({revision,target})=>{
      const r=getRoom();
      if(!r||!r.teamMode||r.state&&r.state.phase!=='won')throw Error('仅 2v2 开局前或结束后可以换位');
      if(revision!==r.revision)throw Error('房间状态已更新，请重试');
      if(r.swap)throw Error('请先处理当前换位申请');
      const from=r.members.find(m=>m.id===socket.data.member&&!m.bot&&m.socketId===socket.id),to=r.members.find(m=>m.id===target&&!m.bot&&m.socketId);
      if(!from||!to||from.id===to.id)throw Error('请选择另一位在线玩家');
      r.swap={id:randomBytes(8).toString('hex'),from:from.id,to:to.id};publish(r);return {};
    });
    handler('swap-reply',({revision,requestId,decision})=>{
      const r=getRoom(),request=r?.swap;
      if(!r||!r.teamMode||r.state&&r.state.phase!=='won'||!request||request.id!==requestId)throw Error('换位申请已失效');
      if(revision!==r.revision)throw Error('房间状态已更新，请重试');
      const sender=socket.data.member;
      if(decision==='cancel'?sender!==request.from:!['accept','reject'].includes(decision)||sender!==request.to)throw Error('不能处理他人的换位申请');
      if(decision==='accept'){
        const a=r.members.findIndex(m=>m.id===request.from&&!m.bot&&m.socketId),b=r.members.findIndex(m=>m.id===request.to&&!m.bot&&m.socketId);
        if(a<0||b<0)throw Error('双方需要在线才能换位');
        hostOf(r);[r.members[a],r.members[b]]=[r.members[b],r.members[a]];
        // Finished state belongs to the old seats; do not expose old private hands after a swap.
        if(r.state){r.state=null;r.lastDie=null;r.cardLogs=[];clearTimeout(r.timer);r.timer=null;r.deadline=null;}
      }
      r.swap=null;publish(r);return {};
    });
    handler('ready',({matchId,ready})=>{
      const r=getRoom(),m=r?.members.find(m=>m.id===socket.data.member&&m.socketId===socket.id&&!m.bot);
      if(!m||r.state?.phase!=='won'||matchId!==r.state.matchId)throw Error('这局已更新，请回到房间查看');
      if(typeof ready!=='boolean')throw Error('准备状态无效');
      m.readyMatch=ready?matchId:null;publish(r);return {};
    });
    handler('transfer-host',({revision,target})=>{
      const r=getRoom();if(!r||r.hostId!==socket.data.member)throw Error('只有房主可以转让房间');
      if(revision!==r.revision)throw Error('房间状态已更新，请重试');
      const next=r.members.find(m=>m.id===target&&m.socketId&&!m.bot&&m.id!==r.hostId);
      if(!next)throw Error('请选择其他在线玩家');
      r.hostId=next.id;if(r.ideaArchiveId)ideaStore.ensure(r);publish(r);return {};
    });
    handler('start',({revision})=>{
      const r=getRoom();if(!r||hostOf(r)!==socket.data.member)throw Error('只有房主可以开始');
      if(revision!==r.revision)throw Error('房间状态已更新，请重试');
      if(r.state&&r.state.phase!=='won')throw Error('对局已经开始');
      if(r.teamMode&&r.members.length!==4)throw Error('2v2 需要四位玩家全部加入');
      if(r.members.length<2||r.members.some(m=>!m.bot&&!m.socketId))throw Error('至少需要 2 人，且所有成员均在线');
      r.swap=null;r.members.forEach(m=>m.readyMatch=null);
      r.state=createState({mode:'local',count:r.members.length,rules:r.rules,teamMode:r.teamMode,finishGoal:r.finishGoal,cardPool:r.cardPool,rng:cardRandom});r.state.players.forEach((p,i)=>{p.name=r.members[i].name;p.ai=!!r.members[i].bot;});r.cardLogs=[];r.lastDie=null;
      arm(r);publish(r,{kind:'start'});return {};
    });
    function authorize(revision,phase){
      const r=getRoom();if(!r?.state)throw Error('对局还未开始');
      if(r.revision!==revision)throw Error('棋盘已更新，请重新操作');
      if(r.members[r.state.current]?.bot||r.members[r.state.current]?.id!==socket.data.member)throw Error('还没轮到你');
      if(r.state.players[r.state.current].pendingCards?.length)throw Error('请先选择弃牌');
      if(r.state.phase!==phase)throw Error('当前不能执行这个操作');return r;
    }
    handler('discard',({revision,index})=>{
      const r=getRoom();if(!r?.state||r.revision!==revision)throw Error('棋盘已更新，请重新操作');
      const seat=r.members.findIndex(m=>m.id===socket.data.member&&!m.bot);
      if(seat<0||!discardCard(r.state,r.state.players[seat].id,index))throw Error('当前不能弃掉这张牌');
      publish(r,{kind:'discard'});return {};
    });
    handler('disrupt',({revision,index})=>{
      const r=authorize(revision,'disrupt'),actor=r.state.players[r.state.current];
      const result=resolveDisrupt(r.state,index);
      if(!result)throw Error('请选择对手的一张手牌');
      logCard(r,actor.name+result.text,actor.id);
      publish(r,{kind:'disrupt'});return {};
    });
    handler('card',({revision,index,args})=>{
      const r=authorize(revision,'roll'),actor=r.state.players[r.state.current];
      const result=useCard(r.state,index,args,cardRandom);
      if(!result)throw Error('此卡当前不可用，请检查目标或等待下次行动');
      if(r.state.phase==='won'||r.state.players[r.state.current]!==actor)arm(r);
      logCard(r,result.text,actor.id);publish(r,{kind:'card',card:result.kind,effects:result.effects});return {};
    });
    handler('roll',({revision})=>{doRoll(authorize(revision,'roll'));return {};});
    handler('move',({revision,piece})=>{const r=authorize(revision,'choose');if(!Number.isInteger(piece))throw Error('飞机编号无效');doMove(r,piece);return {};});
    handler('leave',()=>{
      const r=getRoom();if(!r)return {};
      const index=r.members.findIndex(m=>m.id===socket.data.member),member=r.members[index];
      member.readyMatch=null;cancelOffline(member);socket.leave(r.code);socket.data.room=null;socket.data.member=null;
      if(r.state){
        member.socketId=null;member.bot=true;
        r.state.players[index].ai=true;
        if(r.members.every(m=>m.bot)){clearTimeout(r.timer);rooms.delete(r.code);}
        else{if(r.state.current===index||!r.members.some(m=>m.socketId))arm(r);publish(r,{kind:'takeover',player:r.state.players[index].id});}
      }else{
        r.members.splice(index,1);if(!r.members.length)rooms.delete(r.code);else publish(r);
      }
      if (!rooms.has(r.code)) persist();
      return {};
    });
    socket.on('disconnect',()=>{if(closing)return;const r=getRoom();if(!r)return;const m=r.members.find(m=>m.id===socket.data.member);if(m?.socketId!==socket.id)return;m.socketId=null;m.readyMatch=null;
      waitForReconnect(r,m);if(r.state&&r.members[r.state.current]===m)arm(r);
      if(!r.members.some(m=>m.socketId)){clearTimeout(r.timer);r.timer=null;r.deadline=null;}publish(r);
    });
  });
  const cleanup = setInterval(() => {
    const before = rooms.size;
    for (const [code, r] of rooms) {
      if (!r.members.some(m => m.socketId) && Date.now() - r.updated > roomTtlMs) {
        clearTimeout(r.timer);
        r.members.forEach(cancelOffline);
        rooms.delete(code);
      }
    }
    if (rooms.size !== before) persist();
  }, 60000);
  cleanup.unref();
  return {http,io,rooms,listen:(port=3001,host='127.0.0.1')=>new Promise(resolve=>http.listen(port,host,()=>resolve(http.address()))),close:async()=>{closing=true;persist();clearInterval(cleanup);for(const timer of offlineTimers.values())clearTimeout(timer);offlineTimers.clear();for(const r of rooms.values())clearTimeout(r.timer);await new Promise(resolve=>io.close(resolve));}};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const storagePath=process.env.ROOM_STORE||resolve('data/rooms.json');
  const server=createGameServer({storagePath,inboxAdminKey:loadInboxKey(resolve(storagePath,'../idea-admin-key.txt'))});
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,async()=>{await server.close();process.exit(0);});
  const address=await server.listen(Number(process.env.PORT)||3001,process.env.HOST||'127.0.0.1');
  console.log(`Cloud Hop online: http://${address.address}:${address.port}`);
}
