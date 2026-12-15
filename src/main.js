import { mountHistory, saveMatch } from './match-history.js';
import './match-history.css';
import { mountCardPool } from './card-pool-ui.js';
import './style.css';
import {
  createState,
  COLORS,
  teamName,
  finishGoal,
  roll,
  move,
  endTurn,
  legalPieces,
  chooseAI,
  CARDS,
  normalizeCardPool,
  CARD_WEIGHTS,
  useCard,
  discardCard,
  autoDiscard,
  chooseAICard,
} from './engine.js';
import { mountBoard } from './board.js';
import { mountOnline } from './online.js';
import './online.css';
import { mountSkills } from './skills-ui.js';
import './theme.css';
import { mountFeedback } from './feedback-ui.js';
import './experience.css';
import './card-detail.css';
import { mountCardPlayback } from './card-playback.js';
import { renderGame } from './game-view.js';
import { mountVictoryFocus } from './victory-focus.js';
import { routeDuration } from './motion.js';
import { sounds } from './sound.js';
import { mountChampionshipPoint } from './championship-point.js';
import './mobile-polish.css';

const $ = (selector) => document.querySelector(selector);
$('.skill-rule-list').innerHTML = Object.values(CARDS)
  .map((card) => '<li><b>' + card.name + '</b>：' + card.description + '</li>')
  .join('');
let state = createState(),
  busy = false,
  generation = 0,
  timer = null,
  sound = false,
  online = null;
let logs = [],
  refreshFrame = null;
const { scene } = mountBoard('board', selectPiece);
const cardPlayback = mountCardPlayback();
let playbackMatch = null;
const championshipPoint = mountChampionshipPoint();
const victoryFocus = mountVictoryFocus();
let victoryTravelUntil = 0;
const setupRules = $('#game-rules');
const localPool = mountCardPool(setupRules, $('#setup-form .modal-note'), 'local-card-pool');
setupRules.addEventListener('change', () => {
  const team = setupRules.value === 'skills2v2';
  $('#count').disabled = team;
  if (team) $('#count').value = '4';
});
const skills = mountSkills({
  getState: () => state,
  getOnline: () => online,
  isBusy: () => busy,
  play: playCard,
  discard: discardSelected,
});
const feedback = mountFeedback();
mountHistory();
let lastRoomRevision = null,
  lastRoomCode = null;
let roomQueue = Promise.resolve(),
  networkVisual = false,
  networkEpoch = 0;
let predictedMove = null;
let onlineRoll = null;
const roster = $('.roster-details');
const phoneLayout = matchMedia('(max-width:760px)');
const layout = () => {
  roster.open = !phoneLayout.matches;
};
layout();
phoneLayout.addEventListener('change', layout);
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const dice = $('#dice');
const spots = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
function drawDie(n = 6) {
  for (let i = 0; i < 9; i++) dice.children[i].classList.toggle('visible', spots[n].includes(i));
  dice.setAttribute('aria-label', n ? '骰子：' + n + ' 点' : '等待服务器返回点数');
}

function logCard(text, id) {
  logs.unshift({ text, color: COLORS[id] });
  logs.length = Math.min(logs.length, 4);
}

function render() {
  if (refreshFrame !== null) {
    cancelAnimationFrame(refreshFrame);
    refreshFrame = null;
  }
  if (playbackMatch !== state.matchId) {
    cardPlayback.reset();
    victoryFocus.reset();
    championshipPoint.prime(state);
    playbackMatch = state.matchId;
    victoryTravelUntil = 0;
  }
  renderGame(state, { online, busy, onlineRoll, logs });
  const room = online?.room;
  const viewer = room?.state ? state.players[room.members.findIndex((m) => m.id === online.memberId)] : null;
  if (!networkVisual) scene.sync(state, room ? (online.canPlay() ? viewer.id : -1) : null);
  if (room) online.updateSeats();
  skills.render(viewer);
  feedback.render(state);
  if (!room) saveMatch(state);
}

$('#piece-actions').addEventListener('click', (event) => {
  const button = event.target.closest('[data-piece]');
  if (button) selectPiece(Number(button.dataset.piece));
});
function scheduleAI() {
  clearTimeout(timer);
  if (!busy && !online?.room && state.phase === 'roll' && state.players[state.current].ai)
    timer = setTimeout(throwDie, 950);
}
async function discardSelected(id, index) {
  if (busy) return;
  if (online?.room) {
    await online.command('discard', { index });
    return;
  }
  if (discardCard(state, id, index)) {
    render();
    scheduleAI();
  }
}
async function playCard(index, args) {
  if (busy || state.players[state.current].ai) return;
  if (online?.room) {
    if (online.canPlay()) await online.command('card', { index, args });
    return;
  }
  const actor = state.players[state.current],
    result = useCard(state, index, args);
  if (!result) return;
  logCard(result.text, actor.id);
  render();
  playEffects(result.effects);
  if (state.phase === 'won') showCardWin();
  else scheduleAI();
}
const shownResults = new Set();
async function showResultOnce(
  title,
  description,
  waitMs = Math.max(0, victoryTravelUntil - performance.now()),
) {
  if (state.teamMode && state.winner !== null) {
    title = `${teamName(state.winner)}获胜！`;
    description = `${state.players.find((p) => p.id === state.winner).name}已归航 ${finishGoal(state)} 架，为整队赢得胜利！`;
  }
  const key = state.matchId || `${lastRoomCode || 'local'}:${state.winner}:${state.turn}:${state.moves}`;
  let saved = [];
  try {
    saved = JSON.parse(localStorage.getItem('flight-shown-results') || '[]');
    if (!Array.isArray(saved)) saved = [];
  } catch {}
  if (shownResults.has(key) || saved.includes(key)) return;
  shownResults.add(key);
  try {
    localStorage.setItem('flight-shown-results', JSON.stringify([...saved, key].slice(-30)));
  } catch {}
  const match = state.matchId,
    winnerId = state.winner;
  if (waitMs) await delay(waitMs);
  if (state.matchId !== match || state.phase !== 'won' || state.winner !== winnerId) return;
  const winningPlayer = state.players.find((p) => p.id === winnerId);
  if (winningPlayer && Number.isInteger(state.winningPiece))
    await victoryFocus.play(winningPlayer, state.winningPiece);
  if (state.matchId !== match || state.phase !== 'won' || state.winner !== winnerId) return;
  $('#win-dialog').style.setProperty('--winner-color', COLORS[winnerId]);
  $('#win-dialog .win-art').innerHTML =
    '<svg viewBox="0 0 120 100" aria-hidden="true"><path d="m22 31 23 17L60 20l15 28 23-17-10 47H32Z" fill="#efc764" stroke="#ba913a" stroke-width="2"/><path d="M35 67h50M60 32v19" stroke="#fff5c7" stroke-width="4"/><g fill="#fff0b1" stroke="#ba913a"><circle cx="22" cy="29" r="5"/><circle cx="60" cy="18" r="5"/><circle cx="98" cy="29" r="5"/></g><path d="m17 85 43 8 43-8" fill="none" stroke="#d9b360" stroke-width="2"/></svg>';
  $('#win-dialog .eyebrow').textContent = state.teamMode ? 'TEAM VICTORY · 团队冠军' : 'VICTORY · 荣耀归航';
  $('#win-title').textContent = title;
  $('#win-description').textContent = description;
  $('#play-again').textContent = online?.room ? '返回房间 · 再来一局' : '再来一局 ↗';
  if (!$('#win-dialog').open) $('#win-dialog').showModal();
}
function showCardWin() {
  const winner = state.players.find((p) => p.id === state.winner);
  showResultOnce(`${winner.name}获胜！`, `已归航 ${finishGoal(state)} 架，赢得胜利！`);
}
function playEffects(effects = []) {
  const flight = effects.find((e) => e.kind === 'extra-flight');
  const duration = flight ? routeDuration([flight.from, ...flight.route]) : 0;
  championshipPoint.observe(state, duration);
  if (flight) sounds.move([flight.from, ...flight.route], duration);
  sounds.effects(effects, duration);
  scene.playEffects(effects);
  for (const effect of effects) {
    if (effect.kind === 'steal') feedback.steal(effect);
    if (effect.kind === 'card-play') cardPlayback.show(effect);
  }
  if (state.phase === 'won' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const travel = effects
      .filter((e) => e.kind === 'extra-flight')
      .reduce((ms, e) => Math.max(ms, routeDuration([e.from, ...e.route])), 0);
    if (travel) victoryTravelUntil = performance.now() + travel;
  }
}
async function throwDie() {
  if (document.body.classList.contains('selecting-skill')) return;
  if (online?.room) {
    if (
      busy ||
      state.phase !== 'roll' ||
      !online.canPlay() ||
      state.players[state.current].pendingCards.length
    )
      return;
    const attempt = { waiting: false };
    onlineRoll = attempt;
    busy = true;
    dice.classList.add('rolling');
    $('#dice-caption').textContent = '正在掷骰…';
    attempt.finished = delay(400).then(() => {
      if (onlineRoll !== attempt) return;
      attempt.waiting = true;
      dice.classList.remove('rolling');
      $('#dice-caption').textContent = '等待点数…';
      drawDie(0);
      render();
    });
    const accepted = await online.command('roll');
    if (!accepted) {
      await attempt.finished;
      if (onlineRoll === attempt) {
        onlineRoll = null;
        busy = false;
        drawDie(state.die || 6);
        $('#dice-caption').textContent = '未完成掷骰，请重试';
        render();
      }
    }
    return;
  }
  if (busy || state.phase !== 'roll' || document.querySelector('dialog[open]')) return;
  if (state.players[state.current].ai) {
    autoDiscard(state, state.players[state.current].id);
    // Bound AI deliberation; humans may keep playing any legal cards.
    for (let used = 0; used < 10; used++) {
      const chosen = chooseAICard(state);
      if (!chosen) break;
      const actor = state.players[state.current],
        result = useCard(state, chosen.index, chosen.args);
      if (!result) break;
      logCard(result.text, actor.id);
      playEffects(result.effects);
      if (state.players[state.current] !== actor) {
        render();
        scheduleAI();
        return;
      }
    }
  }
  if (state.phase === 'won' || state.players[state.current].pendingCards?.length) {
    render();
    if (state.phase === 'won') showCardWin();
    return;
  }
  const token = generation;
  busy = true;
  render();
  dice.classList.add('rolling');
  sounds.dice();
  for (let i = 0; i < 9; i++) {
    drawDie(1 + Math.floor(Math.random() * 6));
    await delay(65);
    if (token !== generation) return;
  }
  const random = new Uint32Array(1);
  let value;
  do {
    crypto.getRandomValues(random);
    value = random[0];
  } while (value >= 4294967292);
  const n = 1 + (value % 6);
  roll(state, n);
  drawDie(n);
  dice.classList.remove('rolling');
  $('#dice-caption').textContent = n === 6 ? '是 6！好运加一程' : `${n} 点，向快乐前进`;
  const player = state.players[state.current];
  if (!legalPieces(state).length) {
    render();
    await delay(1100);
    if (token === generation) finishTurn();
    return;
  }
  busy = false;
  render();
  if (player.ai) {
    await delay(650);
    if (token !== generation) return;
    selectPiece(chooseAI(state));
  }
}
async function selectPiece(piece) {
  if (busy || !legalPieces(state).includes(piece)) return;
  if (online?.room) {
    if (!online.canPlay()) return;
    const preview = structuredClone(state),
      player = state.players[state.current];
    const result = move(preview, piece, () => 0);
    if (!result) return;
    const prediction = { player: player.id, piece, route: result.route, matchId: state.matchId };
    predictedMove = prediction;
    busy = true;
    networkVisual = true;
    prediction.animation = scene.animate(player, piece, result.route, result.monsterMoves);
    render();
    const accepted = await online.command('move', { piece });
    if (!accepted) {
      await prediction.animation;
      if (predictedMove === prediction) {
        predictedMove = null;
        networkVisual = false;
        busy = false;
        render();
      }
    }
    return;
  }
  const player = state.players[state.current],
    token = generation;
  busy = true;
  // Keep pre-move token positions alive while the rules state advances.
  render();
  const result = move(state, piece);
  await scene.animate(player, piece, result.route, result.monsterMoves);
  if (token !== generation) return;
  playEffects(result.effects);
  if (state.phase === 'won') {
    busy = false;
    render();
    showResultOnce(
      `${player.name === '你' ? '你赢啦' : player.name + '获胜'}！`,
      `已归航 ${finishGoal(state)} 架，历经 ${state.turn} 个回合。`,
    );
    return;
  }
  finishTurn();
}
function finishTurn() {
  const effects = endTurn(state);
  busy = false;
  render();
  if (effects.length) playEffects(effects);
  scheduleAI();
}
$('#roll').addEventListener('click', throwDie);
document.addEventListener('keydown', (e) => {
  if (
    e.code === 'Space' &&
    !e.repeat &&
    !document.querySelector('dialog[open]') &&
    !['INPUT', 'SELECT', 'BUTTON', 'TEXTAREA'].includes(document.activeElement.tagName)
  ) {
    e.preventDefault();
    if (!state.players[state.current].ai) throwDie();
  }
});
$('#sound').addEventListener('click', () => {
  sound = !sound;
  $('#sound').classList.toggle('sound-on', sound);
  $('#sound').title = sound ? '关闭音效' : '开启音效';
  $('#sound').setAttribute('aria-label', $('#sound').title);
  $('#sound').setAttribute('aria-pressed', String(sound));
  void sounds.enable(sound);
});
function openDialog(id) {
  clearTimeout(timer);
  $(id).showModal();
}
$('#rules').addEventListener('click', () => {
  const pool = normalizeCardPool(state.cardPool),
    total = pool.reduce((sum, kind) => sum + CARD_WEIGHTS[kind], 0);
  $('#pool-probabilities').textContent =
    `本局启用 ${pool.length} 种卡，可重复抽取：` +
    pool
      .map((kind) => CARDS[kind].name + '约 ' + ((CARD_WEIGHTS[kind] / total) * 100).toFixed(2) + '%')
      .join('；');
  openDialog('#rules-dialog');
});
$('#new-game').addEventListener('click', () => openDialog('#setup-dialog'));
document.addEventListener(
  'close',
  (event) => {
    if (event.target instanceof HTMLDialogElement && !document.querySelector('dialog[open]')) scheduleAI();
  },
  true,
);
for (const button of document.querySelectorAll('#rules-dialog .close, #setup-dialog .close')) {
  button.onclick = () => button.closest('dialog').close();
}
for (const dialog of document.querySelectorAll(
  '#rules-dialog, #setup-dialog, #card-dialog, #history-dialog',
)) {
  dialog.addEventListener('click', ({ target, clientX, clientY }) => {
    if (target !== dialog) return;
    const { left, top, right, bottom } = dialog.getBoundingClientRect();
    if (clientX < left || clientX > right || clientY < top || clientY > bottom) dialog.close();
  });
}
function revealNewGame() {
  const layout = $('.game-layout');
  if (layout.getBoundingClientRect().top < 0) layout.scrollIntoView({ block: 'start' });
}
$('#setup-form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!localPool.valid()) return;
  generation++;
  clearTimeout(timer);
  const data = new FormData(e.target);
  feedback.reset();
  state = createState({
    mode: data.get('mode'),
    count: Number(data.get('count')),
    rules: data.get('rules'),
    finishGoal: Number(data.get('finishGoal')),
    cardPool: localPool.read(),
  });
  busy = false;
  logs = [];
  $('#setup-dialog').close();
  drawDie();
  $('#dice-caption').textContent = '好运正在等你';
  render();
  revealNewGame();
  scheduleAI();
});
$('#play-again').addEventListener('click', () => {
  $('#win-dialog').close();
  if (online?.room) online.showRoom();
  else openDialog('#setup-dialog');
});
drawDie();
render();
async function applyRoom(room, epoch) {
  if (epoch !== networkEpoch) return;
  const rolling = onlineRoll;
  if (rolling) {
    await rolling.finished;
    if (epoch !== networkEpoch) return;
  }
  const animate = lastRoomCode === room.code && lastRoomRevision !== null && room.revision > lastRoomRevision;
  if (lastRoomCode !== room.code) feedback.reset();
  lastRoomCode = room.code;
  lastRoomRevision = room.revision;
  const event = room.event;
  if (animate && event?.kind === 'move' && event.route?.length && scene.ready) {
    const player = state.players.find((p) => p.id === event.player);
    if (player) {
      const prediction = predictedMove;
      busy = true;
      networkVisual = true;
      render();
      if (prediction) {
        await prediction.animation;
        if (epoch !== networkEpoch) return;
      }
      const matches =
        prediction &&
        prediction.matchId === room.state?.matchId &&
        prediction.player === event.player &&
        prediction.piece === event.piece &&
        JSON.stringify(prediction.route) === JSON.stringify(event.route);
      if (predictedMove === prediction) predictedMove = null;
      if (!matches) {
        // Restore the authoritative starting position before correcting a rejected preview.
        if (prediction) scene.sync(state, -1);
        await scene.animate(player, event.piece, event.route, event.monsterMoves);
      }
      networkVisual = false;
      if (epoch !== networkEpoch) return;
    }
  }
  if (predictedMove && predictedMove.matchId !== room.state?.matchId) {
    predictedMove = null;
    networkVisual = false;
  }
  if (
    onlineRoll === rolling &&
    (room.event?.kind === 'roll' || !room.state || room.state.matchId !== state.matchId)
  )
    onlineRoll = null;
  generation++;
  clearTimeout(timer);
  busy = !!predictedMove || !!onlineRoll;
  dice.classList.remove('rolling');
  state = room.state || createState({ mode: 'local', count: Math.max(2, room.members.length) });
  if (!animate && room.state && room.event?.kind !== 'start') {
    feedback.prime(state);
    championshipPoint.prime(state);
  }
  logs = room.cardLogs;
  if (room.lastDie && !onlineRoll) {
    drawDie(room.lastDie);
    $('#dice-caption').textContent = `${room.lastDie} 点 · 所有人同步`;
  }
  if (animate && room.event?.kind === 'roll') sounds.dice();
  render();
  if (animate && event?.kind === 'start') revealNewGame();
  if (animate) playEffects(room.event?.effects);
  if (room.state?.phase === 'won') {
    const winner = state.players.find((p) => p.id === state.winner);
    showResultOnce(`${winner.name}获胜！`, `已归航 ${finishGoal(state)} 架！房主可在房间中再开一局。`);
  } else if ($('#win-dialog').open) $('#win-dialog').close();
}

function refreshOnline() {
  if (refreshFrame !== null) return;
  refreshFrame = requestAnimationFrame(() => {
    refreshFrame = null;
    render();
  });
}
online = mountOnline({
  apply(room, _memberId, restored = false) {
    const epoch = networkEpoch;
    roomQueue = roomQueue
      .then(() => {
        if (restored && epoch === networkEpoch) {
          lastRoomRevision = null;
          onlineRoll = null;
          predictedMove = null;
          networkVisual = false;
          busy = false;
        }
        return applyRoom(room, epoch);
      })
      .catch((error) => {
        console.error('Room animation failed', error);
        networkVisual = false;
        busy = false;
        render();
      });
  },
  reset() {
    networkEpoch++;
    onlineRoll = null;
    predictedMove = null;
    networkVisual = false;
    feedback.reset();
    lastRoomCode = null;
    lastRoomRevision = null;
    generation++;
    clearTimeout(timer);
    busy = false;
    state = createState();
    logs = [];
    if ($('#win-dialog').open) $('#win-dialog').close();
    drawDie();
    render();
  },
  refresh: refreshOnline,
});
