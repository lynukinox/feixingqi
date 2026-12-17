import {
  FINISH, CARD_WEIGHTS, HAND_LIMIT, allies, chooseAI, chooseAICard, createState, endTurn,
  legalPieces, move, normalizeCardPool, roll, tripleLayers, useCard,
} from '../src/engine.js';

export function settings(input) {
  const {rules, finishGoal, games, seed, label = ''} = input;
  if (!['classic', 'skills', 'skills2v2'].includes(rules) || ![3, 4].includes(finishGoal))
    throw Error('请选择玩法和归航目标');
  if (!Number.isInteger(games) || games < 1 || games > 1000) throw Error('模拟局数需为 1 到 1000 的整数');
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) throw Error('起始种子需为 0 到 4294967295 的整数');
  if (typeof label !== 'string' || label.length > 40) throw Error('报告名称最长 40 个字');
  const cardPool = rules === 'classic' ? [] : normalizeCardPool(input.cardPool);
  const noCaptureReward = rules !== 'classic' && input.noCaptureReward === true;
  const missileWeight = cardPool.includes('missile') ? input.missileWeight ?? CARD_WEIGHTS.missile : null;
  if (missileWeight !== null && ![5, 7.5, 10].includes(missileWeight)) throw Error('导弹权重仅支持 5、7.5、10');
  const count = input.count ?? 4;
  if (![2,4].includes(count) || (rules==='skills2v2' && count!==4)) throw Error('对局人数与玩法不匹配');
  return {rules, count, finishGoal, games, seed, label:label.trim(), cardPool, noCaptureReward, missileWeight};
}

// Independent streams keep the dice sequence stable when the pool changes.
function randomStream(seed) {
  return max => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let n = Math.imul(seed ^ (seed >>> 15), seed | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return Math.floor(((n ^ (n >>> 14)) >>> 0) * max / 4294967296);
  };
}

// Compress only the missile interval of the engine's half-unit ticket range.
// The only other use of this stream is theft, which samples at most HAND_LIMIT slots.
export function cardStream({cardPool, missileWeight}, random) {
  const index = cardPool.indexOf('missile');
  if (index < 0 || missileWeight == null || missileWeight === CARD_WEIGHTS.missile) return random;
  const units = pool => pool.reduce((total,k)=>total+2*CARD_WEIGHTS[k],0);
  const total = units(cardPool);
  const cut = 2*(CARD_WEIGHTS.missile-missileWeight);
  const boundary = units(cardPool.slice(0,index))+2*missileWeight;
  if (total <= HAND_LIMIT || cut < 0) throw Error('无法映射当前卡池的导弹权重');
  return max => {
    if (max !== total) return random(max);
    const ticket = random(total-cut);
    return ticket < boundary ? ticket : ticket+cut;
  };
}

function cardStats(pool) {
  return Object.fromEntries(pool.map(kind => [kind, {
    draws:0, uses:0, held:0, kills:0, friendly:0, distance:0, moves:0, users:0, wins:0,
  }]));
}

const arrivals = player => player.pieces.filter(v => v === FINISH).length;
const furthest = player => Math.max(-1,...player.pieces.filter(v=>v!==FINISH));
const stage = progress => progress < 0 ? 'airport' : progress < 26 ? 'early' : progress <= 50 ? 'late' : 'home';

export function simulate(config, seed) {
  const dice = randomStream(seed);
  const rng = cardStream(config, randomStream(seed ^ 0x93ad273b));
  const cards = cardStats(config.cardPool);
  const dragon = cards.sacrifice;
  if (dragon) Object.assign(dragon, {
    full:0, bothEnemies:0, crashed:0, reverted:0, unfinished:0, duration:0, passive:0,
  });
  const combos = {};
  const economy = {sources:{}, draws:[0,0,0,0], chains:{}, gap:null};
  const seats = Array.from({length:4}, () => ({
    held:[], used:new Set(), firstLaunch:null, idle:0, maxIdle:0,
  }));
  let firstHome = null, point = null, trailing = [];
  const finish = {
    start:null, turns:{airport:0,early:0,late:0,home:0}, threatsAtHome:0,
    crashes:{}, victimCounts:[0,0,0,0], retreats:0, retreatSteps:0, allRetreats:0,
    bounces:0, allBounces:0, forcedOut:0, homeEntries:0, firstHomeTurn:null,
    leaderRolls:0, noMove:0, pointId:null,
  };
  if (config.rules==='skills2v2') finish.team = {
    crashes:0, friendly:0, retreats:0, bounces:0, homeTurns:0,
  };
  let lastTurn = 0, wasHome = false;
  let bounces = 0, rolls = 0, skips = 0, forced = 0, lateCrashes = 0;

  // Mirror hand slots, including pending rewards, to distinguish duplicate cards and theft.
  const observer = {
    draw(player, kind, reason) {
      economy.sources[reason] = (economy.sources[reason] ?? 0) + 1;
      economy.draws[player.id]++;
      cards[kind].draws++;
      seats[player.id].held.push(player.completedTurns);
    },
    remove(player, index, recipient) {
      seats[player.id].held.splice(index, 1);
      if (recipient) seats[recipient.id].held.push(recipient.completedTurns);
    },
    play(player, index, kind) {
      const seat = seats[player.id];
      const [received] = seat.held.splice(index, 1);
      cards[kind].held += player.completedTurns - received;
      cards[kind].uses++;
      if (kind === 'sacrifice') {
        seat.started = state.turn;
        seat.enemyMeals = 0;
      }
      seat.used.add(kind);
    },
    kill(attacker, victim, kind) {
      if (point) {
        lateCrashes++;
        finish.victimCounts[victim.id]++;
        if (finish.team && allies(state,point.id,victim.id)) {
          finish.team.crashes++;
          if (attacker && allies(state,attacker.id,victim.id)) finish.team.friendly++;
        }
        if (victim.id===point.id) {
          const cause = kind || 'collision';
          finish.crashes[cause] = (finish.crashes[cause] ?? 0) + 1;
        }
      }
      if (!kind || !attacker) return;
      if (allies(state, attacker.id, victim.id)) cards[kind].friendly++;
      else {
        cards[kind].kills++;
        if (kind === 'sacrifice') seats[attacker.id].enemyMeals++;
      }
    },
  };
  const state = createState({...config, cardPool:config.cardPool.length ? config.cardPool : undefined, rng, observer});
  // Duel seats use colors 0 and 2, but current is an array index.
  const byId = Object.fromEntries(state.players.map(p=>[p.id,p]));
  // Kept on simulation state so AI lookahead clones apply the same rule.
  if (config.noCaptureReward) state.simulateNoCaptureReward = true;
  for (const player of state.players) player.ai = true;

  // Observe between actions too: a player can enter and leave the home lane
  // during a single card chain, before the next natural roll.
  function observeFinish() {
    if (!point) return;
    const leader=byId[point.id];
    const atHome=furthest(leader)>50;
    if (atHome && !wasHome) {
      finish.homeEntries++;
      finish.firstHomeTurn ??= state.turn-point.turn;
    }
    if (wasHome && !atHome && arrivals(leader)<config.finishGoal) finish.forcedOut++;
    wasHome=atHome;
  }

  // Keep the original object until removal so a second meal is visible even
  // when the transformation starts and ends during a single turn.
  function trackDragons(turn, movement) {
    if (!dragon) return;
    for (const player of state.players) {
      const seat = seats[player.id];
      const active = state.monsters.find(m=>m.owner===player.id);
      if (active) seat.dragon = active;
      else if (seat.dragon) {
        const m = seat.dragon;
        if (m.kills === 2) {
          dragon.full++;
          if (seat.enemyMeals === 2) dragon.bothEnemies++;
        } else if (player.pieces[m.piece] < 0) dragon.crashed++;
        else dragon.reverted++;
        dragon.duration += 1 + Math.floor((turn - seat.started) / state.players.length);
        seat.dragon = null;
      }
    }
    if (movement?.monsterDestroyed) dragon.passive++;
  }

  function observeMove(player, movement, kind, layers) {
    if (movement.from < 0) return;
    if (movement.route.slice(0,-1).includes(FINISH)) {
      bounces++;
      if (point) {
        finish.allBounces++;
        if (finish.team && allies(state,point.id,player.id)) finish.team.bounces++;
        if (point.id===player.id) finish.bounces++;
      }
    }
    if (point && kind==='retreat' && !allies(state,state.players[state.current].id,player.id)) {
      finish.allRetreats++;
      if (finish.team && allies(state,point.id,player.id)) finish.team.retreats++;
      if (point.id===player.id) {
        finish.retreats++;
        if (!movement.destroyed) finish.retreatSteps+=Math.max(0,movement.from-movement.target);
      }
    }
    const effects = [];
    if (movement.boosted) effects.push('triple');
    if (movement.cruising) effects.push('cruise');
    if (movement.dragon) effects.push('sacrifice');
    if (kind) effects.push(kind);
    const distance = movement.destroyed ? 0 : (movement.target - movement.from) * (kind === 'retreat' ? -1 : 1);
    for (const effect of effects) {
      cards[effect].distance += distance;
      cards[effect].moves++;
    }
    if (movement.monsterMoves.length) effects.push('sacrifice');
    if (movement.boosted && layers === 2) effects.unshift('triple');
    if (effects.length > 1) {
      const key = effects.join('+');
      combos[key] = (combos[key] ?? 0) + 1;
    }
    const count = arrivals(player);
    if (count && !firstHome) firstHome = {id:player.id, turn:state.turn};
    if (!point && count === config.finishGoal - 1) {
      point = {id:player.id, turn:state.turn};
      finish.pointId=player.id;
      finish.start=furthest(player);
      const scores = Object.fromEntries(state.players.map(p=>[p.id,arrivals(p)]));
      if (state.teamMode) {
        for (const id of [0,1]) scores[id] = scores[id+2] = Math.max(scores[id],scores[id+2]);
      }
      trailing = state.players.filter(p => scores[p.id] === Math.min(...Object.values(scores))).map(p => p.id);
      if (trailing.length < state.players.length) {
        const leaders = state.players.filter(p => scores[p.id] === Math.max(...Object.values(scores))).map(p => p.id);
        const mean = (ids, get) => ids.reduce((n,id)=>n+get(id),0)/ids.length;
        const stats = ids => ({
          drawn:mean(ids,id=>economy.draws[id]),
          held:mean(ids,id=>byId[id].hand.length),
          used:mean(ids,id=>byId[id].stats.cardsUsed),
        });
        economy.gap = {ahead:stats(leaders), behind:stats(trailing)};
      }
    }
  }

  let acted = false;
  for (let step = 0; state.phase !== 'won'; step++) {
    if (step >= 3000) return {seed, issue:'超过 3000 次行动', turns:state.turn};
    const actor = state.players[state.current];
    const seat = seats[actor.id];
    const turn = state.turn;
    if (point && turn>point.turn && turn!==lastTurn) {
      lastTurn=turn;
      finish.turns[stage(furthest(byId[point.id]))]++;
      if (state.players.some(p=>arrivals(p)===config.finishGoal-1 && furthest(p)>50)) finish.threatsAtHome++;
      if (finish.team && state.players.some(p=>allies(state,p.id,point.id) &&
          arrivals(p)===config.finishGoal-1 && furthest(p)>50)) finish.team.homeTurns++;
    }
    let chain = 0;
    for (let i = 0; i < 10; i++) {
      const choice = chooseAICard(state);
      if (!choice) break;
      const {index,args} = choice;
      const layers = tripleLayers(actor);
      const result = useCard(state,index,args,rng);
      if (!result) throw Error('AI 选择了无效技能');
      chain++;
      trackDragons(turn,result.movement);
      acted = true;
      if (result.movement) {
        const mover = result.kind === 'retreat' ? byId[args.target] : actor;
        observeMove(mover,result.movement,result.kind,layers);
      }
      observeFinish();
      if (actor.pieces.some(v=>v>=0)) seat.firstLaunch ??= actor.completedTurns + 1;
      if (state.phase === 'won' || state.turn !== turn) break;
    }
    if (chain) economy.chains[chain] = (economy.chains[chain] ?? 0) + 1;
    if (state.phase !== 'won' && state.turn === turn) {
      roll(state,dice(6)+1);
      rolls++;
      const choices = legalPieces(state);
      if (point?.id===actor.id) {
        finish.leaderRolls++;
        if (!choices.length) finish.noMove++;
      }
      if (!choices.length) skips++;
      else {
        acted = true;
        if (choices.length === 1) forced++;
        const piece = choices.length === 1 ? choices[0] : chooseAI(state);
        const layers = tripleLayers(actor);
        const result = move(state,piece,rng);
        if (!result) throw Error('AI 选择了无效飞机');
        trackDragons(turn,result);
        seat.firstLaunch ??= actor.completedTurns + 1;
        observeMove(actor,result,null,layers);
        observeFinish();
      }
      endTurn(state,rng);
      observeFinish();
      trackDragons(turn);
    }
    if (acted) seat.idle = 0;
    else if (state.turn !== turn) seat.idle++;
    seat.maxIdle = Math.max(seat.maxIdle,seat.idle);
    if (state.turn !== turn) acted = false;
  }
  if (dragon) dragon.unfinished = state.monsters.length;
  const won = id => allies(state,id,state.winner);
  for (const [id, seat] of seats.entries()) {
    for (const kind of seat.used) {
      cards[kind].users++;
      if (won(id)) cards[kind].wins++;
    }
  }
  const losses = state.players.map(p=>p.stats.destroyed);
  const kills = state.players.map(p=>p.stats.enemyKills);
  economy.top = state.players.filter(p=>p.stats.enemyKills>0 && p.stats.enemyKills===Math.max(...kills)).map(p=>p.id);
  economy.lost = state.players.filter(p=>p.stats.destroyed>0 && p.stats.destroyed===Math.max(...losses)).map(p=>p.id);
  economy.trailing = trailing;
  const mostLost = state.players.filter(p => p.stats.destroyed === Math.max(...losses) && p.stats.destroyed > 0);
  return {
    seed, turns:state.turn, winner:state.winner, rolls, skips, forced, bounces, lateCrashes, economy, finish,
    launches:seats.map(s=>s.firstLaunch).filter(n=>n!==null),
    idle:Math.max(...seats.map(s=>s.maxIdle)), crashes:losses.reduce((a,b)=>a+b,0),
    firstHome:firstHome.turn, homeWin:won(firstHome.id), pointWin:won(point.id),
    tail:state.turn - point.turn, comeback:trailing.length === state.players.length ? null : trailing.includes(state.winner),
    mostLostWins:mostLost.filter(p=>won(p.id)).length, mostLostCount:mostLost.length, cards, combos,
  };
}
