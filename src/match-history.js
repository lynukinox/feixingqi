import { FINISH, enemyKills, finishGoal, matchSummary } from './engine.js';
import { escapeHTML as escape } from './dom.js';

const KEY = 'flight-match-history-v1';
const recorded = new WeakMap();
export function readMatches(storage) {
  try {
    storage ??= globalThis.localStorage;
    const rows = JSON.parse(storage.getItem(KEY) || '[]');
    return Array.isArray(rows)
      ? rows.filter((r) => r && typeof r.id === 'string' && Array.isArray(r.players)).slice(0, 30)
      : [];
  } catch {
    return [];
  }
}
export function saveMatch(state, { online = false, playerId } = {}, storage) {
  if (state?.phase !== 'won' || !state.matchId) return false;
  try {
    storage ??= globalThis.localStorage;
  } catch {
    return false;
  }
  if (recorded.get(storage) === state.matchId) return false;
  const rows = readMatches(storage);
  if (rows.some((r) => r.id === state.matchId)) {
    recorded.set(storage, state.matchId);
    return false;
  }
  const mine = online
    ? playerId
    : state.players.some((p) => p.ai)
      ? state.players.find((p) => !p.ai)?.id
      : undefined;
  const won =
    mine === undefined ? null : state.teamMode ? mine % 2 === state.winner % 2 : mine === state.winner;
  const summary = matchSummary(state);
  const row = {
    id: state.matchId,
    endedAt: state.endedAt || Date.now(),
    durationMs: summary.durationMs,
    online,
    teamMode: !!state.teamMode,
    rules: state.rules,
    goal: finishGoal(state),
    turn: state.turn,
    won,
    winner: state.winner,
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      arrived: p.pieces.filter((n) => n === FINISH).length,
      captures: enemyKills(p),
      cardsUsed: p.stats?.cardsUsed || 0,
    })),
  };
  try {
    storage.setItem(KEY, JSON.stringify([row, ...rows].sort((a, b) => b.endedAt - a.endedAt).slice(0, 30)));
    recorded.set(storage, state.matchId);
    return true;
  } catch {
    return false;
  }
}
export function mountHistory() {
  const button = document.querySelector('#history-open');
  const dialog = document.createElement('dialog');
  dialog.id = 'history-dialog';
  dialog.innerHTML =
    '<button class="close" aria-label="关闭">×</button><div class="eyebrow">FLIGHT JOURNAL</div><h2>最近的航程</h2><p>最近 30 场已完成对局，仅保存在当前浏览器。清理浏览器数据后会丢失。</p><div id="history-list"></div>';
  document.body.append(dialog);
  dialog.querySelector('.close').onclick = () => dialog.close();
  button.onclick = () => {
    const rows = readMatches();
    dialog.querySelector('#history-list').innerHTML = rows.length
      ? rows
          .map((r) => {
            const seconds = r.durationMs === null ? null : Math.floor(r.durationMs / 1000),
              winner = r.players.find((p) => p.id === r.winner);
            const result =
              r.won === null
                ? `${winner?.name || '玩家'}${r.teamMode ? '所在队伍' : ''}获胜`
                : r.won
                  ? '胜利'
                  : '落败';
            return `<article class="history-entry"><header><b>${escape(result)}</b><time>${escape(new Date(r.endedAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }))}</time></header><p>${r.online ? '好友联机' : '本机对战'} · ${r.teamMode ? '技能 2v2' : r.rules === 'skills' ? '技能模式' : '经典模式'} · ${r.goal === 3 ? '快速局' : '标准局'}</p><p>${seconds === null ? '时长未记录' : `${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒`} · ${r.turn} 个回合</p><details><summary>查看玩家战绩</summary><table><thead><tr><th>玩家</th><th>归航</th><th>击毁</th><th>用卡</th></tr></thead><tbody>${r.players.map((p) => `<tr><th>${escape(p.name)}</th><td>${p.arrived}</td><td>${p.captures}</td><td>${p.cardsUsed}</td></tr>`).join('')}</tbody></table></details></article>`;
          })
          .join('')
      : '<p class="history-empty">还没有完成的对局，打完一局后会自动记录。</p>';
    dialog.showModal();
  };
}
