import { FINISH, endTurn, globalIndex, move, position } from './engine.js';
import { piecePoint } from './board-position.js';

const colors = {
  normal: '#226c80',
  capture: '#c43243',
  danger: '#b84213',
  finish: '#b27900',
};

export function previewLanding(state, piece) {
  const player = state.players[state.current];
  const copy = structuredClone(state);
  const result = move(copy, piece, () => 0);
  if (!result) return null;
  const after = copy.players[state.current];
  const target = result.route.at(-1);
  const at = position(player, target, piece);
  const route = [piecePoint(player, piece), ...result.route.map(v => position(player, v, piece))];
  const captures = result.captured.map(hit => {
    const victim = state.players.find(p => p.id === hit.player);
    return position(victim, victim.pieces[hit.piece], hit.piece);
  });

  // Resolve only blasts due at the end of this action. A six or a win defers/skips them.
  const lostOnMove = after.pieces[piece] < 0;
  if (copy.bombs?.some(b => b.owner === player.id && b.remaining === 1)) endTurn(copy, () => 0);
  const lost = after.pieces[piece] < 0;
  const details = [];
  if (result.boosted) details.push('三倍推进');
  if (result.cruising && result.from >= 0) details.push('双倍巡航');
  for (let i = result.walkSteps; i < result.route.length; i++) {
    const stride = result.route[i] - result.route[i - 1];
    if (stride === 12) details.push('飞跃');
    if (stride === 4) details.push('跳跃');
  }
  if (result.route.slice(0,-1).includes(FINISH)) details.push('折返');
  if (captures.length) details.push('打掉 ' + captures.length + ' 架');
  if (result.shieldStop) details.push('敌方护盾拦截');
  if (result.barrierBlocked) details.push('护盾挡住路障');
  if (result.monsterStopped) details.push('护盾挡住奶龙');
  if (lost) {
    if (!lostOnMove) details.push('回合结束时被炸毁');
    else details.push(result.barrier !== undefined ? '撞上路障' : '被奶龙吃掉');
  } else if (player.shields[piece] && !after.shields[piece] && target !== FINISH &&
             !result.barrierBlocked && !result.monsterStopped) {
    details.push('消耗护盾');
  }

  let destination;
  if (target === FINISH) destination = '归航';
  else if (target === 0) destination = '起飞区';
  else if (target > 50) destination = '终道 ' + (target - 50);
  else destination = (globalIndex(player,target) + 1) + ' 号格';
  let kind = 'normal';
  if (lost) kind = 'danger';
  else if (target === FINISH) kind = 'finish';
  else if (captures.length) kind = 'capture';
  const summary = [piece + 1 + ' 号 → ' + destination, ...details];
  if (lost) summary.push('回机场');
  return {piece, at, route, captures, kind, destination, text:summary.join(' · '), color:colors[kind]};
}

export function mountMovePreview(scene) {
  const strip = document.querySelector('#route-options');
  const tip = document.querySelector('#board-tip');
  const actions = document.querySelector('#piece-actions');
  let previous, choices = [], selected;

  function show(piece) {
    const choice = choices.find(item => item.piece === piece);
    if (!choice) return;
    tip.textContent = choice.text;
    if (selected === choice) return;
    selected = choice;
    for (const button of strip.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.route) === piece));
    }
    scene.showRoute(choice);
  }

  strip.addEventListener('click', event => {
    const button = event.target.closest('[data-route]');
    if (button) show(Number(button.dataset.route));
  });
  function inspect(event) {
    const button = event.target.closest('[data-piece]');
    if (button) show(Number(button.dataset.piece));
  }
  actions.addEventListener('focusin', inspect);
  actions.addEventListener('pointerover', inspect);
  scene.onInspect = show;

  return (state, available) => {
    if (!available.length) {
      if (!previous) return;
      previous = selected = null;
      choices = [];
      strip.hidden = true;
      strip.replaceChildren();
      scene.showRoute(null);
      return;
    }
    if (previous === state) {
      tip.textContent = selected.text;
      return;
    }
    previous = state;
    choices = available.map(piece => previewLanding(state,piece));
    strip.hidden = false;
    const title = document.createElement('span');
    title.textContent = '看路线';
    strip.replaceChildren(title);
    for (const choice of choices) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.route = choice.piece;
      button.dataset.kind = choice.kind;
      button.style.setProperty('--route-color', choice.color);
      button.setAttribute('aria-label', '预览 ' + choice.text);
      const mark = choice.kind === 'danger' ? '⚠ ' + choice.destination.replace(' 号格','格') : choice.destination;
      button.innerHTML = '<b>' + (choice.piece+1) + ' 号</b><span>' + mark + '</span>';
      strip.append(button);
    }
    const player = state.players[state.current];
    const first = choices.find(c => c.piece === selected?.piece) ??
      choices.find(c => player.pieces[c.piece] >= 0) ?? choices[0];
    show(first.piece);
  };
}
