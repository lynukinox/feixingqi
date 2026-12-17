import { CARD_KEYS, COLORS, FINISH, normalizeCardPool, legalPieces } from './engine.js';

const key = 'flight-local-match-v1';
const validCard = kind => CARD_KEYS.includes(kind);
const four = (v, check) => Array.isArray(v) && v.length === 4 && v.every(check);

export function readCheckpoint(storage, now = Date.now()) {
  try {
    storage ??= globalThis.localStorage;
    const {state:s, logs, savedAt} = JSON.parse(storage.getItem(key));
    if (!Number.isFinite(savedAt) || !Number.isFinite(s.startedAt) || typeof s.matchId !== 'string' ||
        !['roll','choose','disrupt'].includes(s.phase) || !['classic','skills'].includes(s.rules) ||
        ![3,4].includes(s.finishGoal) || ![2,3,4].includes(s.players.length) ||
        !Number.isInteger(s.current) || !s.players[s.current] || !Number.isInteger(s.turn) ||
        !Array.isArray(s.barriers) || !Array.isArray(s.monsters) || !Array.isArray(s.bombs) ||
        (s.teamMode && s.players.length !== 4)) return null;
    normalizeCardPool(s.cardPool);
    if (!s.players.every((p,i)=> p.id === (s.players.length===2 ? i*2 : i) &&
        typeof p.name==='string' && typeof p.ai==='boolean' && p.stats &&
        four(p.pieces,v=>Number.isInteger(v) && v>=-1 && v<=FINISH) &&
        four(p.shields,v=>typeof v==='boolean') && four(p.cruise,v=>typeof v==='boolean') &&
        p.hand.every(validCard) && p.pendingCards.every(validCard))) return null;
    if (s.phase==='choose' && (!Number.isInteger(s.die) || s.die<1 || s.die>6 ||
        !legalPieces(s).length || s.players[s.current].ai)) return null;
    if (s.phase==='disrupt' && !s.players.find(p=>p.id===s.disruptTarget)?.hand.length) return null;
    // Paused time is excluded from the match clock.
    s.startedAt += Math.max(0,now-savedAt);
    return {state:s,logs:logs.filter(e=>typeof e.text==='string' && COLORS.includes(e.color)).slice(0,4)};
  } catch { return null; }
}

export function checkpoint(state, logs, storage, now = Date.now()) {
  try {
    storage ??= globalThis.localStorage;
    if (state.phase==='won') {
      if (readCheckpoint(storage)?.state.matchId===state.matchId) storage.removeItem(key);
      return true;
    }
    if (state.phase==='moving' || (state.phase==='choose' &&
        (state.players[state.current].ai || !legalPieces(state).length))) return false;
    storage.setItem(key,JSON.stringify({state,logs,savedAt:now}));
    return true;
  } catch { return false; }
}

export function settingsOf(state) {
  return {
    mode:state.players.some(p=>p.ai)?'ai':'local',
    rules:state.teamMode?'skills2v2':state.rules,
    count:state.players.length,finishGoal:state.finishGoal,cardPool:[...state.cardPool],
  };
}
