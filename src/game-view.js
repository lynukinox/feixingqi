import { COLORS, FINISH, NAMES, dragonFor, enemyKills, finishGoal, legalPieces, teamName } from './engine.js';
import { escapeHTML, setText } from './dom.js';

const planeIcon = document.querySelector('.brand-icon').innerHTML;
const byId = (id) => document.getElementById(id);
const rollButton = byId('roll');
const pieceActions = byId('piece-actions');
const hands = byId('table-hands');
const legend = document.querySelector('.board-legend');
const teams = byId('team-summary');
const newGame = byId('new-game');
const badge = document.querySelector('.local-badge');

// The connection badges are added separately. Compare the last input, never the decorated DOM.
const markup = new WeakMap();
function setMarkup(element, html) {
  if (markup.get(element) === html) return;
  element.innerHTML = html;
  markup.set(element, html);
}

function actionFor(state, online, busy, onlineRoll, canMove) {
  const room = online?.room;
  if (room && !online.connected) return ['重连中…', '网络暂时中断，正在恢复对局'];
  if (room && !room.state) return ['等待房主开始', `房间号 ${room.code} · ${room.members.length}/4 人`];
  if (state.phase === 'won') return ['航程圆满结束', '本次航程已结束'];
  if (onlineRoll) {
    const label = onlineRoll.waiting ? '等待点数…' : '正在掷骰…';
    return [label, label];
  }
  const player = state.players[state.current];
  if (busy) {
    if (state.phase === 'roll' && !room) return ['正在掷骰…', '正在掷骰…'];
    if (state.phase === 'choose' && !canMove) return ['等待下一位', '本次没有可以移动的飞机'];
    return ['飞行中…', '飞机正在航线上飞行'];
  }
  if (room && online.pendingAction) return ['同步中…', online.pendingAction];
  if (room && !online.canPlay()) {
    return room.members[room.state.current].bot
      ? ['电脑正在行动…', '电脑已接管离开的玩家，正在思考']
      : ['等待好友行动', '轮到好友操作，请稍候'];
  }
  if (player.ai) return ['等待电脑行动…', '正在酝酿好运…'];
  if (state.phase === 'disrupt') return ['精准拆牌', '请选择要拆掉的对手手牌'];
  if (player.pendingCards.length) return ['请先选择弃牌', '手牌已满，请选择要弃掉的牌'];
  if (state.phase === 'choose')
    return ['请先选择飞机', canMove ? '请选择要移动的飞机' : '暂时没有可以移动的飞机'];
  return ['掷骰子', '掷出 2、4、6 点，让飞机出发'];
}

function renderPlayers(state, current, goal, waiting) {
  const showCards = state.rules === 'skills' && !waiting;
  const rows = state.players.map((p) => ({
    ...p,
    name: escapeHTML(p.name),
    arrived: p.pieces.filter((n) => n === FINISH).length,
  }));
  const localTeam = (id) =>
    rows
      .filter((p) => p.id % 2 === id)
      .map((p) => `${p.name} ${p.arrived}/${goal}`)
      .join(' · ');
  teams.hidden = !state.teamMode;
  if (state.teamMode)
    setMarkup(
      teams,
      [0, 1].map((id) => `<div><b>${teamName(id)}</b><span>${localTeam(id)}</span></div>`).join(''),
    );
  legend.hidden = !showCards;
  hands.hidden = waiting;
  setMarkup(
    hands,
    !waiting
      ? rows
          .map(
            (p) => `
    <div data-seat="${p.id}" class="table-hand ${p.id === current ? 'active' : ''}" style="--seat-color:${COLORS[p.id]}">
      <i></i><span title="${p.name}">${p.name}${p.ai ? ' · AI' : ''}</span>
      ${showCards ? `<strong aria-label="手牌 ${p.hand.length} 张">${p.hand.length}<small> 张卡</small></strong>` : ''}
      <div class="seat-stats">
        <span>打掉 <b>${enemyKills(p)}</b></span>
        <span>坠机 <b>${p.stats?.destroyed ?? 0}</b></span>
      </div>
    </div>`,
          )
          .join('')
      : '',
  );
  setMarkup(
    byId('players'),
    rows
      .map((p) => {
        const labels = [NAMES[p.id]];
        if (state.teamMode) labels.push(teamName(p.id));
        if (p.id === current) labels.push('当前回合');
        if (showCards) labels.push(`${p.hand.length} 张卡`);
        const dots = p.pieces
          .map((n) => `<i class="${n === FINISH ? 'arrived' : n >= 0 ? 'flying' : ''}"></i>`)
          .join('');
        return `<div class="player-row ${p.id === current ? 'current' : ''}" style="--player:${COLORS[p.id]}">
      <span class="small-avatar">${planeIcon}</span>
      <div class="player-info"><strong>${p.name}${p.ai ? '<span class="ai-badge">AI</span>' : ''}</strong><span>${labels.join(' · ')}</span></div>
      <div class="progress-dots" aria-label="${p.arrived} 架已到达">${dots}</div>
      <span class="finish-count">${p.arrived}<small>/${goal}</small></span>
    </div>`;
      })
      .join(''),
  );
}

export function renderGame(state, { online, busy, onlineRoll, logs }) {
  const room = online?.room;
  const waiting = room && !room.state;
  const player = state.players[state.current];
  const human = !player.ai && (!room || online.canPlay());
  const available = legalPieces(state);
  const canChoose = human && !busy && available.length > 0;
  const [action, status] = actionFor(state, online, busy, onlineRoll, available.length > 0);
  const goal = finishGoal(state);
  const settings = room || state;
  const mode = settings.teamMode ? '技能 2v2' : settings.rules === 'skills' ? '技能模式' : '经典模式';
  const pace = settings.finishGoal === 3 ? '快速局 · 3 架获胜' : '标准局';
  const localMode = state.players.some((p) => p.ai) ? '人机对战' : '朋友同屏';
  setText(byId('board-mode'), mode);
  setText(
    byId('mode-detail'),
    room ? `${pace} · 联网 ${room.code}` : `${localMode} · ${state.players.length} 人 · ${pace}`,
  );
  badge.classList.toggle('reconnecting', !!room && !online.connected);
  setText(badge, !room ? '本地畅玩' : online.connected ? '好友联机' : '正在重连');
  setText(newGame.querySelector('span'), room ? '联网对局中' : '开始新对局');
  newGame.disabled = busy || !!room;

  const name = waiting
    ? '等待好友加入'
    : state.phase === 'won'
      ? '达成目标，漂亮！'
      : human
        ? player.name === '你'
          ? '轮到你起飞'
          : `轮到${player.name}`
        : `${player.name} 正在飞行`;
  document.documentElement.style.setProperty('--active', COLORS[player.id]);
  setText(byId('active-name'), name);
  setText(byId('status'), status);
  setText(byId('announcement'), `${name}，${status}`);
  setText(byId('turn'), String(state.turn).padStart(2, '0'));
  setText(byId('player-count'), `${state.players.length} PLAYERS`);
  const tip = canChoose
    ? '点击发光的飞机，或使用编号按钮'
    : human && !busy && state.phase === 'roll' && !player.pendingCards.length
      ? `率先归航 ${goal} 架飞机即可获胜`
      : status;
  setText(byId('board-tip'), tip);
  rollButton.disabled = busy || !human || state.phase !== 'roll' || player.pendingCards.length > 0;
  setText(rollButton.querySelector('span'), action);
  setMarkup(
    pieceActions,
    canChoose
      ? available
          .map(
            (i) =>
              `<button data-piece="${i}">${planeIcon} ${i + 1} 号${dragonFor(state, player, i) ? '奶龙' : player.pieces[i] < 0 ? '起飞' : '移动'}</button>`,
          )
          .join('')
      : '',
  );
  renderPlayers(state, player.id, goal, waiting);
  document.querySelector('.log-panel').hidden = state.rules !== 'skills' || waiting;
  setMarkup(
    byId('log'),
    logs
      .slice(0, 4)
      .map(
        (entry, index) => `
    <div class="log-item ${index ? '' : 'latest'}"><i style="background:${entry.color}"></i>
    <p>${escapeHTML(entry.text)}</p><span>${index === 0 ? '刚刚' : ''}</span></div>`,
      )
      .join('') || '<p class="skill-hint">尚无用卡记录，出牌后会显示在这里。</p>',
  );
  return canChoose ? available : [];
}
