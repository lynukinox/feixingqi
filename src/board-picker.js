import { piecePoint } from './board-position.js';
import { RING, COLORS, BOMB_REACH, BOMB_RADIUS, missileTargets, missileRange, roadRange, position } from './engine.js';

export function createBoardPicker() {
  const board = document.querySelector('#board'),
    overlay = document.createElement('div'),
    hint = document.createElement('div');
  overlay.id = 'board-targets';
  overlay.hidden = true;
  hint.id = 'target-hint';
  hint.hidden = true;
  board.append(overlay);
  board.before(hint);
  let active = false;
  function clear() {
    active = false;
    overlay.hidden = true;
    hint.hidden = true;
    hint.replaceChildren();
    overlay.replaceChildren();
    document.body.classList.remove('selecting-skill');
  }
  function begin({ kind, state, options, onPick, onBack }) {
    active = true;
    overlay.hidden = false;
    hint.hidden = false;
    document.body.classList.add('selecting-skill');
    const actor = state.players[state.current];
    function heading(text) {
      hint.replaceChildren();
      const label = document.createElement('strong');
      label.textContent = text;
      hint.append(label);
      const back = document.createElement('button');
      back.textContent = '返回列表';
      back.onclick = () => {
        clear();
        onBack();
      };
      hint.append(back);
    }
    function marker(point, label, color, click, id) {
      const button = document.createElement('button');
      button.className = 'target-plane';
      if (kind === 'bomb' && label !== '✓') button.classList.add('bomb-cell');
      button.type = 'button';
      button.style.left = `${point[0] / 9.5}%`;
      button.style.top = `${point[1] / 9.5}%`;
      button.style.setProperty('--target-color', color);
      button.textContent = label;
      button.setAttribute('aria-label', id);
      button.onclick = click;
      overlay.append(button);
    }
    function rangeDot([x, y], hit = false) {
      const dot = document.createElement('i');
      dot.className = hit ? 'range-cell hit' : 'range-cell';
      dot.style.left = x / 9.5 + '%';
      dot.style.top = y / 9.5 + '%';
      overlay.append(dot);
    }
    const missile = kind === 'missile';
    const bomb = kind === 'bomb';
    const instructions = {
      missile: '选择发射飞机，确认范围内飞机和城墙（包括友机）',
      bomb: `选原格或前后 ${BOMB_REACH} 格放置，飞机保留`,
      barrier: '点击高亮空格放置城墙',
      shield: state.teamMode ? '按颜色和编号选择自己或队友的飞机' : '点击高亮的己方飞机',
    };
    heading(instructions[kind] ?? '点击高亮的己方飞机');
    function preview({piece,cell}, point, confirm) {
      overlay.replaceChildren();
      heading(
        missile
          ? '沿航道 3 格，含最终航道：摧毁城墙，友机也会受伤，点击发射飞机确认'
          : `${cell+1} 号格 · 沿路 ${BOMB_RADIUS} 格，波及敌我和城墙，点 ✓ 选定`,
      );
      const cells = missile
        ? missileRange(state, actor, piece)
        : roadRange(state, cell, BOMB_RADIUS);
      for (const cell of cells) rangeDot(cell.at);
      if (missile) {
        for (const target of missileTargets(state, actor, piece)) {
          const player = state.players.find((p) => p.id === target.player);
          rangeDot(piecePoint(player, target.piece), true);
        }
      }
      marker(point, '✓', COLORS[actor.id], confirm, missile ? '确认范围攻击' : '确认放置定时炸弹');
    }
    const shieldGroups = new Map();
    if (kind === 'shield' && state.teamMode) {
      for (const [index, option] of options.entries()) {
        const {target, piece} = option.args;
        const owner = state.players.find(p => p.id === target);
        const point = position(owner, owner.pieces[piece], piece);
        const key = point.join(',');
        if (!shieldGroups.has(key)) shieldGroups.set(key, []);
        shieldGroups.get(key).push({index, point, owner, label:option.label});
      }
    }
    for (const [index, option] of options.entries()) {
      const { cell, piece } = option.args;
      const wall = kind === 'barrier';
      const owner = kind === 'shield' && state.teamMode
        ? state.players.find(p => p.id === option.args.target) : actor;
      const point = wall || bomb ? RING[cell] : piecePoint(owner, piece);
      const choose = () => {
        clear();
        onPick(index);
      };
      if (shieldGroups.size) {
        const group = shieldGroups.get(position(owner, owner.pieces[piece], piece).join(','));
        if (group.length > 1) {
          if (group[0].index !== index) continue;
          marker(group[0].point, group.length+'架', COLORS[owner.id], () => {
            overlay.querySelector('.shield-stack')?.remove();
            const list = document.createElement('div');
            list.className = 'shield-stack';
            for (const item of group) {
              const button = document.createElement('button');
              button.type = 'button';
              button.textContent = item.label;
              button.style.borderLeftColor = COLORS[item.owner.id];
              button.onclick = () => { clear(); onPick(item.index); };
              list.append(button);
            }
            overlay.append(list);
            list.firstChild.focus({preventScroll:true});
          }, '选择同格的 '+group.length+' 架飞机');
          continue;
        }
      }
      const click = bomb || missile ? () => preview(option.args, point, choose) : choose;
      const label = missile ? '选择自己的' + (piece + 1) + '号发射飞机' : option.label;
      marker(point, String((cell ?? piece) + 1), wall ? '#c87531' : COLORS[owner.id], click, label);
    }
    hint.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  return {
    begin,
    clear,
    get active() {
      return active;
    },
  };
}
