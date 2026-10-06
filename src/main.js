import {mountHistory,saveMatch} from './match-history.js';
import './match-history.css';
import {mountCardPool} from './card-pool-ui.js';
import './style.css';
import { createState, COLORS, NAMES, FINISH, finishGoal, roll, move, endTurn, legalPieces, chooseAI, CARDS, normalizeCardPool, CARD_WEIGHTS, useCard, discardCard, autoDiscard, chooseAICard } from './engine.js';
import { mountBoard } from './board.js';
import { mountOnline, escapeHTML } from './online.js';
import './online.css';
import {mountSkills} from './skills-ui.js';
import './theme.css';
import {mountFeedback} from './feedback-ui.js';
import './experience.css';
import './card-detail.css';
import {mountCardPlayback} from './card-playback.js';
import {teamName} from './engine.js';
import {mountVictoryFocus} from './victory-focus.js';
import {routeDuration} from './motion.js';
import {sounds} from './sound.js';
import {mountChampionshipPoint} from './championship-point.js';
import './mobile-polish.css';

const planeIcon='<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m12 2 2.5 7 7 4v3l-7-2v5l2.5 2v1l-5-1-5 1v-1l2.5-2v-5l-7 2v-3l7-4L12 2Z" fill="currentColor"/></svg>';
const app=document.querySelector('#app');
app.innerHTML=`
  <header class="header"><a class="brand" href="./"><span class="brand-icon">${planeIcon}</span><span>云端飞行棋<small>CLOUD HOP</small></span></a><div class="header-right"><span class="local-badge"><i></i> 本地畅玩</span><button class="icon-button" id="sound" title="开启音效" aria-label="开启音效">♫</button><button class="help-button" id="rules">玩法指南 <span>↗</span></button></div></header>
  <main><section class="intro"><div><div class="eyebrow"><span></span> 准备登机 · CLOUD HOP</div><h1>下一站，一起起飞<span>。</span></h1><p>一张技能卡，一次漂亮反击。和好友开启新的航程。</p></div><div class="intro-tag"><span>✦</span> 2–4 人同行 · 好友实时对战</div></section>
  <div class="game-layout"><section class="board-panel"><div class="board-toolbar"><div><span class="live-dot"></span><strong>经典飞行棋盘</strong><span class="toolbar-divider"></span><span id="mode-label">人机对战 · 4 位飞行员</span></div><span class="round-label">回合 <b id="turn">01</b></span></div><div id="table-hands" class="table-hands" aria-label="所有玩家的手牌数量" hidden></div><div id="board" role="img" aria-label="飞行棋棋盘；可使用右侧飞机按钮操作"></div><div class="board-footer"><span>✧ <span id="board-tip">准备好了，就掷出第一颗骰子</span></span><span class="direction">↻ 顺时针飞行</span></div></section>
  <aside><section class="control-panel"><div class="section-label">本次行动 · YOUR TURN <span>✧</span></div><div class="turn-heading"><span class="player-avatar" id="active-avatar">${planeIcon}</span><div><h2 id="active-name">轮到你起飞</h2><p id="status">掷出 2、4、6 点，让飞机出发</p></div></div><div class="dice-area"><div class="orbit orbit-one"></div><div class="orbit orbit-two"></div><div id="dice" class="dice" role="img" aria-label="骰子：等待投掷"></div><span id="dice-caption">好运正在等你</span></div><button id="roll" class="primary-button">掷骰子 <span>↗</span></button><div class="keyboard-tip">按 <kbd>Space</kbd> 也可以掷骰子</div><div id="piece-actions" class="piece-actions" aria-label="选择移动的飞机"></div><div class="divider"></div><div class="players-title"><h3>飞行员名单</h3><span id="player-count">4 PLAYERS</span></div><div id="players"></div><button id="new-game" class="secondary-button"><span>↻</span> 开始新对局</button></section><section class="log-panel"><div class="players-title"><h3>用卡动态</h3><span class="log-dot"></span></div><div id="log" aria-live="polite"></div></section></aside></div>
  <section class="tips"><div><span class="tip-icon">⚄</span><div><h3>掷到 2、4、6，即可起飞</h3><p>其中 6 点可额外投掷一次</p></div></div><div><span class="tip-icon">↗</span><div><h3>同色跳跃，快人一步</h3><p>落在同色格，向前跳 4 格</p></div></div><div><span class="tip-icon">⚑</span><div><h3>达成归航目标，赢得胜利</h3><p>标准局四架 · 快速局三架</p></div></div></section>
  <footer><span>${planeIcon} 小小棋盘，大大快乐。 <a href="/BOARD-LICENSE.txt" target="_blank" rel="noopener">棋盘图 © Mliu92 · CC BY-SA 4.0</a></span><span>用一点运气，换一段好时光 <span class="footer-star">✦</span></span></footer></main>
  <dialog id="setup-dialog"><form id="setup-form"><button type="button" class="close" aria-label="关闭">×</button><div class="modal-icon">${planeIcon}</div><div class="eyebrow">READY FOR TAKEOFF</div><h2>开启一段新航程</h2><p>选好飞行伙伴，下一站是快乐。</p><label>对战模式</label><div class="segmented"><label><input type="radio" name="mode" value="ai" checked/><span>人机对战<small>和电脑轻松玩</small></span></label><label><input type="radio" name="mode" value="local"/><span>朋友同屏<small>轮流操作，一起玩</small></span></label></div><label for="game-rules">游戏玩法</label><select id="game-rules" name="rules"><option value="classic">经典模式</option><option value="skills">技能模式 · 自由对战</option><option value="skills2v2">技能模式 · 2v2 组队</option></select><label for="game-goal">对局节奏</label><select id="game-goal" name="finishGoal"><option value="4">标准局 · 4 架归航获胜</option><option value="3">快速局 · 3 架归航获胜</option></select><label for="count">飞行员人数</label><select id="count" name="count"><option value="2">2 位飞行员</option><option value="3">3 位飞行员</option><option value="4" selected>4 位飞行员</option></select><p class="modal-note">开始新对局会重置当前棋盘。手机联网请点右上角「好友联机」。</p><button class="primary-button" type="submit">准备好了，出发 ↗</button></form></dialog>
  <dialog id="rules-dialog"><button class="close" aria-label="关闭">×</button><div class="eyebrow">HOW TO PLAY</div><h2>你的飞行小手册</h2><p>本局使用以下规则，2–4 位飞行员顺时针轮流行动。</p><ol class="rules-list"><li><b>起飞与连掷</b><span>开局每人四架飞机均在机场，尚未起飞。掷出 2、4、6 点可将一架飞机放到独立起飞区，或移动航线上的飞机。掷出 6 点后再掷一次，连续次数不限。</span></li><li><b>移动与跳跃</b><span>点击发光的飞机，或右侧的编号按钮。落在同色外环格时前跳 4 格；起飞区不触发跳跃。</span></li><li><b>特别航线</b><span>落在自己颜色的 ✈ 格（离开起飞区后的第 18 格），可沿虚线飞跃 12 格；直接落在飞跃起点时，飞越后再跳 4 格；先同色跳跃到起点再飞越时，不再追加跳跃。</span></li><li><b>撞机与叠机</b><span>落点上的对手飞机返回机场，包括跳跃前的落点及每段跳跃、飞越的落点。普通移动经过的格子不撞机；沿虚线飞越会撞毁对面归航跑道第 3 格上的敌机，护盾可抵挡。己方飞机可叠放，仍单独移动。</span></li><li><b>精准归航</b><span>绕行后进入同色终点跑道。必须恰好到达中心「终」格；点数过多会向后退回剩余步数。标准局归航四架获胜，快速局归航三架获胜；两种节奏均保留四架飞机。</span></li></ol><p class="modal-note">这是便于轻松游玩的统一规则版本；不包含叠机封路与三次 6 点处罚。</p><h3>技能模式</h3><p>2v2 组队：红蓝一队、黄绿一队，对角站位，仍按红→黄→蓝→绿逐人行动，6 点照常连掷。队内任意一人达到本局归航目标（标准四架、快速三架），整队获胜。队友不互撞，各自操作飞机和手牌；干扰、窃取只对敌队使用，导弹与城墙仍可能误伤队友。</p><p>开局每人随机两张，每位玩家独立计数，每完成自己的四个回合补一张牌，不再统一发牌；6 点连掷不重复计数，使用他就堵了算完成一次回合。正常掷骰移动每撞毁一架敌机，攻击方抽一张卡（含跳跃和飞跃）；定点骰子、倒退、导弹等技能造成的击毁不奖励攻击方。每架飞机归航或被撞毁，机主补一张，最多六张，满手拿牌时可选择弃掉旧牌或新牌。<span id="pool-probabilities"></span>。开局、周期补牌和奖励抽牌均使用此概率。</p><p>所有卡都在掷骰前使用，同一回合可连续使用多张，掷骰后须先完成移动；6 点连掷前也可继续出牌。护盾自动生效，不占出牌次数。爆爆爆以己方飞机为中心攻击沿航道 3 格内的飞机，最终航道从入口向内计数，包括其他友机但排除发射飞机；机场、起飞区与已到终点的飞机不受影响。城墙不能放在有飞机或已有城墙的格子。</p><ul class="skill-rule-list">${Object.values(CARDS).map(c=>`<li><b>${c.name}</b>：${c.description}</li>`).join('')}</ul><p>他就堵了抽两张牌并直接结束本回合，不移动飞机。护盾抵挡时不补卡。联机 2v2 可互相查看队友手牌，敌方手牌隐藏，同屏模式请轮流操作。</p></dialog>
  <dialog id="win-dialog"><div class="win-art">✦</div><div class="eyebrow">ALL FLIGHTS ARRIVED</div><h2 id="win-title"></h2><p id="win-description"></p><button id="play-again" class="primary-button">再来一局 ↗</button></dialog>
  <div id="announcement" class="sr-only" aria-live="polite"></div>`;

const $=s=>document.querySelector(s);
const markupCache=new WeakMap();
function setMarkup(element,markup,preserveDecorations=false){
  const last=markupCache.get(element);
  if(last?.source===markup&&(preserveDecorations||last.actual===element.innerHTML))return;
  element.innerHTML=markup;markupCache.set(element,{source:markup,actual:element.innerHTML});
}
let state=createState(),busy=false,generation=0,timer=null,sound=false,online=null;
let logs=[];
const {scene}=mountBoard('board',selectPiece);
const cardPlayback=mountCardPlayback();let playbackMatch=null;
const championshipPoint=mountChampionshipPoint();
const victoryFocus=mountVictoryFocus();
let victoryTravelUntil=0;
const teamSummary=document.createElement('div');teamSummary.className='team-summary';teamSummary.id='team-summary';
$('#table-hands').before(teamSummary);
const setupRules=$('#game-rules');
const localPool=mountCardPool(setupRules,$('#setup-form .modal-note'),'local-card-pool');
setupRules.addEventListener('change',()=>{const team=setupRules.value==='skills2v2';$('#count').disabled=team;if(team)$('#count').value='4';});
const skills=mountSkills({getState:()=>state,getOnline:()=>online,isBusy:()=>busy,play:playCard,discard:discardSelected});
const feedback=mountFeedback();
const boardLegend=document.createElement('div');boardLegend.className='board-legend';boardLegend.hidden=true;boardLegend.innerHTML='<span class="legend-shield">◇ 护盾 · 抵挡一次</span><span>×2 双倍巡航</span><span class="legend-bomb">! 炸弹 · 下次自己的完整回合结束引爆</span>';$('.board-footer').after(boardLegend);
mountHistory();
let lastRoomRevision=null,lastRoomCode=null;
let roomQueue=Promise.resolve(),networkVisual=false,networkEpoch=0;
let predictedMove=null;
let onlineRoll=null;
const roster=document.createElement('details');roster.className='roster-details';
const summary=document.createElement('summary');summary.textContent='飞行员名单与归航进度';roster.append(summary);
const rosterTitle=$('#players').previousElementSibling;rosterTitle.before(roster);roster.append(rosterTitle,$('#players'));
const phoneLayout=matchMedia('(max-width:760px)');const layout=()=>{roster.open=!phoneLayout.matches;};layout();phoneLayout.addEventListener('change',layout);
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function drawDie(n=6) {
  const spots={1:[4],2:[0,8],3:[0,4,8],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8]}[n];
  const die=$('#dice');if(die.children.length!==9)die.innerHTML='<i></i>'.repeat(9);
  [...die.children].forEach((dot,i)=>dot.classList.toggle('visible',spots.includes(i)));
  $('#dice').setAttribute('aria-label',`骰子：${n} 点`);
}
function log(text,id,kind='action') { if(kind!=='card')return;logs.unshift({text,color:COLORS[id]||'#7c8e7d'});logs=logs.slice(0,12); }
function render() {
  if(playbackMatch!==state.matchId){cardPlayback.reset();victoryFocus.reset();championshipPoint.prime(state);playbackMatch=state.matchId;}
  teamSummary.hidden=!state.teamMode;
  if(state.teamMode)setMarkup(teamSummary,[0,1].map(team=>`<div><b>${teamName(team)}</b><span>${state.players.filter(p=>p.id%2===team).map(p=>`${escapeHTML(p.name)} ${p.pieces.filter(v=>v===FINISH).length}/${finishGoal(state)}`).join(' · ')}</span></div>`).join(''));
  const player=state.players[state.current],available=legalPieces(state),human=!player.ai&&(!online?.room||online.canPlay());
  document.documentElement.style.setProperty('--active',COLORS[player.id]);
  $('#active-avatar').style.background=COLORS[player.id];
  $('#active-name').textContent=state.phase==='won'?'达成目标，漂亮！':human?(player.name==='你'?'轮到你起飞':`轮到${player.name}`):`${player.name} 正在飞行`;
  let status=state.phase==='won'?'本次航程已结束':busy?'飞机正在航线上飞行':state.phase==='choose'?(available.length?'选择一架飞机，继续航程':'暂时没有可以移动的飞机'):player.ai?'正在酝酿好运…':'掷出 2、4、6 点，让飞机出发';
  $('#status').textContent=status; $('#announcement').textContent=`${$('#active-name').textContent}，${status}`;
  $('#roll').disabled=busy||!human||state.phase!=='roll'||!!player.pendingCards?.length;
  $('#roll').innerHTML=state.phase==='won'?'航程圆满结束':busy?'飞行中…':player.ai?'等待电脑行动…':state.phase==='choose'?'请先选择飞机':'掷骰子 <span>↗</span>';
  $('#turn').textContent=String(state.turn).padStart(2,'0');
  $('#player-count').textContent=`${state.players.length} PLAYERS`;
  boardLegend.hidden=state.rules!=='skills'||!!(online?.room&&!online.room.state);
  const hands=$('#table-hands');hands.hidden=state.rules!=='skills'||!!(online?.room&&!online.room.state);
  setMarkup(hands,hands.hidden?'':state.players.map(p=>`<div data-seat="${p.id}" class="table-hand ${p.id===player.id?'active':''}" style="--seat-color:${COLORS[p.id]}"><i></i><span title="${escapeHTML(p.name)}">${escapeHTML(p.name)}${p.ai?' · AI':''}</span><strong aria-label="手牌 ${p.hand.length} 张">${p.hand.length}<small> 张卡</small></strong></div>`).join(''),true);

  $('#mode-label').textContent=`${state.teamMode?'技能 2v2':state.rules==='skills'?'技能':'经典'} · ${state.players.some(p=>p.ai)?'人机对战':'朋友同屏'} · ${state.players.length} 人 · ${finishGoal(state)===3?'快速局 · 3 架获胜':'标准局'}`;
  $('#board-tip').textContent=state.phase==='choose'&&human&&available.length?'点击发光的飞机，或使用右侧编号按钮':state.phase==='won'?'所有航程，都值得庆祝':busy?'飞机出发啦，沿途风景正好':'准备好了，就掷出一颗幸运骰子';
  setMarkup($('#players'),state.players.map(p=>`<div class="player-row ${p.id===player.id?'current':''}" style="--player:${COLORS[p.id]}"><span class="small-avatar">${planeIcon}</span><div class="player-info"><strong>${escapeHTML(p.name)}${p.ai?'<span class="ai-badge">AI</span>':''}</strong><span>${NAMES[p.id]}${state.teamMode?' · '+teamName(p.id):''}${p.id===player.id?' · 当前回合':''}${state.rules==='skills'?` · ${p.hand.length} 张卡`:''}</span></div><div class="progress-dots" aria-label="${p.pieces.filter(v=>v===FINISH).length} 架已到达">${p.pieces.map(v=>`<i class="${v===FINISH?'arrived':v>=0?'flying':''}"></i>`).join('')}</div><span class="finish-count">${p.pieces.filter(v=>v===FINISH).length}<small>/${finishGoal(state)}</small></span></div>`).join(''));
  setMarkup($('#piece-actions'),human&&state.phase==='choose'&&!busy?available.map(i=>`<button data-piece="${i}">${planeIcon} ${i+1} 号${player.pieces[i]<0?'起飞':'移动'}</button>`).join(''):'');
  $('#piece-actions').querySelectorAll('button').forEach(b=>b.onclick=()=>selectPiece(Number(b.dataset.piece)));
  setMarkup($('#log'),logs.slice(0,4).map((l,i)=>`<div class="log-item ${i?'':'latest'}"><i style="background:${l.color}"></i><p>${escapeHTML(l.text)}</p><span>${i===0?'刚刚':''}</span></div>`).join('')||'<p class="skill-hint">尚无用卡记录，出牌后会显示在这里。</p>');
  $('#new-game').disabled=busy;
  const mine=online?.room?.state?state.players[online.room.members.findIndex(m=>m.id===online.memberId)]?.id:null;
  if(!networkVisual)scene.sync(state,online?.room?(online.canPlay()?mine:-1):null);
  online?.decorate();
  if(busy&&online?.room&&online.connected){$('#status').textContent='飞机正在航线上飞行';$('#roll').disabled=true;}
  if(onlineRoll){$('#roll').disabled=true;$('#roll').textContent=onlineRoll.waiting?'等待点数…':'正在掷骰…';$('#status').textContent=$('#roll').textContent;}
  skills.render();
  feedback.render(state);
  if(!online?.room)saveMatch(state);
}
function scheduleAI() {
  clearTimeout(timer);
  if(!online?.room&&state.phase==='roll'&&state.players[state.current].ai) timer=setTimeout(throwDie,950);
}
async function discardSelected(id,index){
  if(busy)return;
  if(online?.room){await online.command('discard',{index});return;}
  if(discardCard(state,id,index)){log('已完成弃牌选择',id);render();scheduleAI();}
}
async function playCard(index,args){
  if(busy||state.players[state.current].ai)return;
  if(online?.room){if(online.canPlay())await online.command('card',{index,args});return;}
  const actor=state.players[state.current],result=useCard(state,index,args);
  if(result){log(result.text,actor.id,'card');}render();if(result)playEffects(result.effects);if(state.phase==='won')showCardWin();else scheduleAI();
}
const shownResults=new Set();
async function showResultOnce(title,description,waitMs=Math.max(0,victoryTravelUntil-performance.now())){
  if(state.teamMode&&state.winner!==null){title=`${teamName(state.winner)}获胜！`;description=`${state.players.find(p=>p.id===state.winner).name}已归航 ${finishGoal(state)} 架，为整队赢得胜利！`;}
  const key=state.matchId||`${lastRoomCode||'local'}:${state.winner}:${state.turn}:${state.moves}`;
  let saved=[];try{saved=JSON.parse(localStorage.getItem('flight-shown-results')||'[]');if(!Array.isArray(saved))saved=[];}catch{}
  if(shownResults.has(key)||saved.includes(key))return;
  shownResults.add(key);try{localStorage.setItem('flight-shown-results',JSON.stringify([...saved,key].slice(-30)));}catch{}
  const match=state.matchId,winnerId=state.winner;
  if(waitMs)await delay(waitMs);
  if(state.matchId!==match||state.phase!=='won'||state.winner!==winnerId)return;
  const winningPlayer=state.players.find(p=>p.id===winnerId);
  if(winningPlayer&&Number.isInteger(state.winningPiece))await victoryFocus.play(winningPlayer,state.winningPiece);
  if(state.matchId!==match||state.phase!=='won'||state.winner!==winnerId)return;
  $('#win-dialog').style.setProperty('--winner-color',COLORS[winnerId]);
  $('#win-dialog .win-art').innerHTML='<svg viewBox="0 0 120 100" aria-hidden="true"><path d="m22 31 23 17L60 20l15 28 23-17-10 47H32Z" fill="#efc764" stroke="#ba913a" stroke-width="2"/><path d="M35 67h50M60 32v19" stroke="#fff5c7" stroke-width="4"/><g fill="#fff0b1" stroke="#ba913a"><circle cx="22" cy="29" r="5"/><circle cx="60" cy="18" r="5"/><circle cx="98" cy="29" r="5"/></g><path d="m17 85 43 8 43-8" fill="none" stroke="#d9b360" stroke-width="2"/></svg>';
  $('#win-dialog .eyebrow').textContent=state.teamMode?'TEAM VICTORY · 团队冠军':'VICTORY · 荣耀归航';
  $('#win-title').textContent=title;$('#win-description').textContent=description;
  $('#play-again').textContent=online?.room?'返回房间 · 再来一局':'再来一局 ↗';
  if(!$('#win-dialog').open)$('#win-dialog').showModal();
}
function showCardWin(){
  const winner=state.players.find(p=>p.id===state.winner);
  showResultOnce(`${winner.name}获胜！`,`已归航 ${finishGoal(state)} 架，赢得胜利！`);
}
function playEffects(effects=[]){
  if(!online?.room)effects.filter(e=>e.kind==='bomb-explode').forEach(e=>log(e.text,e.owner));
  const flight=effects.find(e=>e.kind==='extra-flight');
  const duration=flight?routeDuration([flight.from,...flight.route]):0;
  championshipPoint.observe(state,duration);
  if(flight)sounds.move([flight.from,...flight.route],duration);
  sounds.effects(effects,duration);
  scene.playEffects(effects);effects.filter(e=>e.kind==='steal').forEach(feedback.steal);effects.filter(e=>e.kind==='card-play').forEach(cardPlayback.show);
  if(state.phase==='won'&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    const travel=effects.filter(e=>e.kind==='extra-flight').reduce((ms,e)=>Math.max(ms,routeDuration([e.from,...e.route])),0);
    if(travel)victoryTravelUntil=performance.now()+travel;
  }
}
async function throwDie() {
  if(document.body.classList.contains('selecting-skill'))return;
  if(online?.room){
    if(busy||state.phase!=='roll'||!online.canPlay())return;
    const attempt={epoch:networkEpoch,waiting:false};onlineRoll=attempt;busy=true;
    $('#dice').classList.add('rolling');$('#dice-caption').textContent='正在掷骰…';
    attempt.finished=delay(400).then(()=>{
      if(onlineRoll!==attempt)return;
      attempt.waiting=true;$('#dice').classList.remove('rolling');
      $('#dice-caption').textContent='等待点数…';$('#dice').setAttribute('aria-label','等待服务器返回点数');
      [...$('#dice').children].forEach(dot=>dot.classList.remove('visible'));render();
    });
    const accepted=await online.command('roll');
    if(!accepted){await attempt.finished;if(onlineRoll===attempt){onlineRoll=null;busy=false;drawDie(state.die||6);$('#dice-caption').textContent='未完成掷骰，请重试';render();}}
    return;
  }
  if(busy||state.phase!=='roll'||document.querySelector('dialog[open]')) return;
  if(state.players[state.current].ai){
    autoDiscard(state,state.players[state.current].id);
    // Bound AI deliberation; humans may keep playing any legal cards.
    for(let used=0;used<10;used++){
      const chosen=chooseAICard(state);if(!chosen)break;
      const actor=state.players[state.current],result=useCard(state,chosen.index,chosen.args);if(!result)break;
      log(result.text,actor.id,'card');playEffects(result.effects);
      if(state.players[state.current]!==actor){render();scheduleAI();return;}
    }
  }
  if(state.phase==='won'||state.players[state.current].pendingCards?.length){render();if(state.phase==='won')showCardWin();return;}
  const token=generation; busy=true;render();$('#dice').classList.add('rolling');
  sounds.dice();
  for(let i=0;i<9;i++) {drawDie(1+Math.floor(Math.random()*6));await delay(65);if(token!==generation)return;}
  const random=new Uint32Array(1);let value;
  do { crypto.getRandomValues(random);value=random[0]; } while(value>=4294967292);
  const n=1+value%6;roll(state,n);drawDie(n);$('#dice').classList.remove('rolling');
  $('#dice-caption').textContent=n===6?'是 6！好运加一程':`${n} 点，向快乐前进`;
  const player=state.players[state.current];log(`${player.name}掷出了 ${n} 点${n===6?'，可以额外掷一次':''}`,player.id);
  busy=false;render();
  if(!legalPieces(state).length) {busy=true;render();await delay(1100);if(token!==generation)return;log(`${player.name}等待起飞，下一位接棒`,player.id);const effects=endTurn(state);busy=false;render();if(effects.length)playEffects(effects);scheduleAI();}
  else if(player.ai) {await delay(650);if(token!==generation)return;selectPiece(chooseAI(state));}
}
async function selectPiece(piece) {
  if(online?.room){
    if(busy||predictedMove||!online.canPlay()||state.phase!=='choose'||!legalPieces(state).includes(piece))return;
    const preview=structuredClone(state),player=state.players[state.current];
    const result=move(preview,piece,()=>0);if(!result)return;
    const prediction={player:player.id,piece,route:result.route,matchId:state.matchId,epoch:networkEpoch};
    predictedMove=prediction;busy=true;networkVisual=true;
    prediction.animation=scene.animate(player,piece,result.route,result.monsterMoves);render();
    const accepted=await online.command('move',{piece});
    if(!accepted){
      await prediction.animation;
      if(predictedMove===prediction){predictedMove=null;networkVisual=false;busy=false;render();}
    }
    return;
  }
  if(busy||state.phase!=='choose')return;
  const player=state.players[state.current],token=generation;
  if(!legalPieces(state).includes(piece))return;
  busy=true;
  // Keep pre-move token positions alive while the rules state advances.
  $('#roll').disabled=true;$('#new-game').disabled=true;$('#piece-actions').innerHTML='';
  const result=move(state,piece);
  await scene.animate(player,piece,result.route,result.monsterMoves);if(token!==generation)return;
  playEffects(result.effects);
  let message=result.from<0?`${player.name}的 ${piece+1} 号飞机起飞啦`:`${player.name}的 ${piece+1} 号飞机前进 ${result.steps} 格`;
  if(result.barrier!==undefined)message+=result.barrierBlocked?'，护盾抵消城墙，停在该格':'，碰到城墙，飞机撞毁回机场';if(result.blocked.length)message+=result.shieldStop?'，护盾阻挡，停在目标前一格':'，对手护盾挡住撞击';if(result.jump)message+='，同色跳跃';if(result.flight)message+='，飞越特别航线';if(result.captured.length)message+=`，撞回 ${result.captured.length} 架飞机`;if(result.target===FINISH)message+='，顺利归航！';
  log(message,player.id);
  if(state.phase==='won') {busy=false;render();showResultOnce(`${player.name==='你'?'你赢啦':player.name+'获胜'}！`,`已归航 ${finishGoal(state)} 架，历经 ${state.turn} 个回合。`);return;}
  const effects=endTurn(state);busy=false;render();if(effects.length)playEffects(effects);scheduleAI();
}
$('#roll').addEventListener('click',throwDie);
document.addEventListener('keydown',e=>{if(e.code==='Space'&&!e.repeat&&!document.querySelector('dialog[open]')&&!['INPUT','SELECT','BUTTON','TEXTAREA'].includes(document.activeElement.tagName)){e.preventDefault();if(!state.players[state.current].ai)throwDie();}});
$('#sound').addEventListener('click',()=>{sound=!sound;$('#sound').classList.toggle('sound-on',sound);$('#sound').title=sound?'关闭音效':'开启音效';$('#sound').setAttribute('aria-label',$('#sound').title);$('#sound').setAttribute('aria-pressed',String(sound));void sounds.enable(sound);});
function openDialog(id){clearTimeout(timer);$(id).showModal();}
$('#rules').addEventListener('click',()=>{
  const pool=normalizeCardPool(state.cardPool),total=pool.reduce((sum,kind)=>sum+CARD_WEIGHTS[kind],0);
  $('#pool-probabilities').textContent=`本局启用 ${pool.length} 种卡，可重复抽取：`+pool.map(kind=>CARDS[kind].name+'约 '+(CARD_WEIGHTS[kind]/total*100).toFixed(2)+'%').join('；');
  openDialog('#rules-dialog');
});
$('#new-game').addEventListener('click',()=>openDialog('#setup-dialog'));
document.querySelectorAll('dialog').forEach(d=>{d.querySelector('.close')?.addEventListener('click',()=>d.close());d.addEventListener('close',scheduleAI);d.addEventListener('click',e=>{if(e.target===d&&d.id!=='win-dialog'){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}});});
$('#setup-form').addEventListener('submit',e=>{e.preventDefault();if(!localPool.valid())return;generation++;clearTimeout(timer);const data=new FormData(e.target);feedback.reset();state=createState({mode:data.get('mode'),count:Number(data.get('count')),rules:data.get('rules'),finishGoal:Number(data.get('finishGoal')),cardPool:localPool.read()});busy=false;logs=[];log('新航程已开启，掷出你的第一份好运');$('#setup-dialog').close();drawDie();$('#dice-caption').textContent='好运正在等你';render();scheduleAI();});
$('#play-again').addEventListener('click',()=>{$('#win-dialog').close();if(online?.room)online.showRoom();else openDialog('#setup-dialog');});
drawDie();render();
async function applyRoom(room,epoch){
    if(epoch!==networkEpoch)return;
    const rolling=onlineRoll;
    if(rolling){await rolling.finished;if(epoch!==networkEpoch)return;}
    const animate=lastRoomCode===room.code&&lastRoomRevision!==null&&room.revision>lastRoomRevision;
    if(lastRoomCode!==room.code)feedback.reset();lastRoomCode=room.code;lastRoomRevision=room.revision;
    const event=room.event;
    if(animate&&event?.kind==='move'&&event.route?.length&&scene.ready){
      const player=state.players.find(p=>p.id===event.player);
      if(player){
        const prediction=predictedMove;
        busy=true;networkVisual=true;render();
        if(prediction){await prediction.animation;if(epoch!==networkEpoch)return;}
        const matches=prediction&&prediction.matchId===room.state?.matchId&&prediction.player===event.player&&prediction.piece===event.piece&&JSON.stringify(prediction.route)===JSON.stringify(event.route);
        if(predictedMove===prediction)predictedMove=null;
        if(!matches){
          // Restore the authoritative starting position before correcting a rejected preview.
          if(prediction)scene.sync(state,-1);
          await scene.animate(player,event.piece,event.route,event.monsterMoves);
        }
        networkVisual=false;
        if(epoch!==networkEpoch)return;
      }
    }
    if(predictedMove&&predictedMove.matchId!==room.state?.matchId){predictedMove=null;networkVisual=false;}
    if(onlineRoll===rolling&&(room.event?.kind==='roll'||!room.state||room.state.matchId!==state.matchId))onlineRoll=null;
    generation++;clearTimeout(timer);busy=!!predictedMove||!!onlineRoll;$('#dice').classList.remove('rolling');
    state=room.state||createState({mode:'local',count:Math.max(2,room.members.length)});
    if(!animate&&room.state&&room.event?.kind!=='start'){feedback.prime(state);championshipPoint.prime(state);}
    logs=room.cardLogs??room.logs.filter(entry=>entry.kind==='card'||entry.text.includes('使用了「'));
    if(room.lastDie&&!onlineRoll){drawDie(room.lastDie);$('#dice-caption').textContent=`${room.lastDie} 点 · 所有人同步`;}
    if(animate&&room.event?.kind==='roll')sounds.dice();
    render();if(animate)playEffects(room.event?.effects);
    if(room.state?.phase==='won'){
      const winner=state.players.find(p=>p.id===state.winner);showResultOnce(`${winner.name}获胜！`,`已归航 ${finishGoal(state)} 架！房主可在房间中再开一局。`);
    }else if($('#win-dialog').open)$('#win-dialog').close();
}
let refreshFrame=null;
function refreshOnline(){if(refreshFrame!==null)return;refreshFrame=requestAnimationFrame(()=>{refreshFrame=null;render();});}
online=mountOnline({
  apply(room,_memberId,restored=false){
    const epoch=networkEpoch;
    roomQueue=roomQueue.then(()=>{if(restored&&epoch===networkEpoch){lastRoomRevision=null;onlineRoll=null;predictedMove=null;networkVisual=false;busy=false;}return applyRoom(room,epoch);}).catch(error=>{
      console.error('Room animation failed',error);networkVisual=false;busy=false;render();
    });
  },
  reset(){networkEpoch++;onlineRoll=null;predictedMove=null;networkVisual=false;feedback.reset();lastRoomCode=null;lastRoomRevision=null;generation++;clearTimeout(timer);busy=false;state=createState();logs=[];$('#new-game').innerHTML='<span>↻</span> 开始新对局';$('.local-badge').textContent='本地畅玩';if($('#win-dialog').open)$('#win-dialog').close();drawDie();render();},
  refresh:refreshOnline
});

// Keep secondary destinations together, leaving the roll and hand close to the board.
const utilities=document.createElement('nav');utilities.className='game-utilities';utilities.setAttribute('aria-label','对局与创意');
$('#new-game').before(utilities);
for(const id of ['new-game','history-open','idea-submit-open','idea-library-open']){const button=document.getElementById(id);if(button)utilities.append(button);}
