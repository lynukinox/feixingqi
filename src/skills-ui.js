import { CARDS, RING } from './engine.js';
import { escapeHTML } from './dom.js';
import './skills.css';
import { createBoardPicker } from './board-picker.js';
import { mountHand } from './hand-view.js';
import { cardArt } from './card-art.js';

export function mountSkills({ getState, getOnline, isBusy, play, discard, disrupt }) {
  const inspection = document.createElement('dialog');
  inspection.id = 'disrupt-dialog';
  inspection.setAttribute('aria-labelledby', 'disrupt-title');
  inspection.innerHTML = '<div class="eyebrow">精准拆牌</div><h2 id="disrupt-title"></h2><p class="modal-note"></p><div class="disrupt-options"></div>';
  document.body.append(inspection);
  inspection.oncancel = event => event.preventDefault();
  const optionsBox = inspection.querySelector('.disrupt-options');
  optionsBox.onclick = event => {
    const button = event.target.closest('[data-remove-card]');
    if (button && !button.disabled) void disrupt(Number(button.dataset.removeCard));
  };
  function renderInspection(state, online) {
    const room = online?.room;
    const target = state.players.find(p => p.id === state.disruptTarget);
    const cards = room ? state.disruptHand : target?.hand;
    if (state.phase !== 'disrupt' || !cards || (room && !online.connected)) {
      if (inspection.open) inspection.close();
      optionsBox.replaceChildren();
      inspection.querySelector('h2').textContent = '';
      return;
    }
    inspection.querySelector('h2').textContent = target.name + '的手牌';
    inspection.querySelector('p').textContent = '点击一张牌直接拆掉。' + (room ? '超时由电脑代选。' : '');
    if (!inspection.open) {
      optionsBox.innerHTML = cards.map((kind, i) =>
        `<button type="button" data-remove-card="${i}" data-kind="${kind}">${cardArt(kind)}<strong>${CARDS[kind].name}</strong><span>拆掉这张</span></button>`
      ).join('');
      inspection.showModal();
    }
    for (const button of optionsBox.children) button.disabled = isBusy() || (room && !online.canPlay());
  }
  const panel = document.createElement('section');
  panel.id = 'skills-panel';
  panel.className = 'skills-panel';
  document.querySelector('#piece-actions').after(panel);
  const teammatePanel = document.createElement('section');
  teammatePanel.className = 'teammate-hand';
  teammatePanel.hidden = true;
  panel.before(teammatePanel);
  let teammateKey = '';
  const dialog = document.createElement('dialog');
  dialog.id = 'card-dialog';
  dialog.innerHTML =
    '<button class="close" aria-label="取消出牌">×</button><div class="eyebrow">FLIGHT SKILL</div><h2></h2><p class="card-description"></p><form><label for="card-target">选择目标</label><select id="card-target"></select><div id="barrier-map"></div><p class="modal-note">确认后消耗此卡，掷骰前还可继续使用其他卡。</p><button class="primary-button" type="submit">确认使用</button></form>';
  document.body.append(dialog);
  const preview = document.createElement('div');
  preview.className = 'card-preview';
  dialog.querySelector('h2').before(preview);
  const picker = createBoardPicker();
  const boardButton = document.createElement('button');
  boardButton.id = 'pick-on-board';
  boardButton.type = 'button';
  boardButton.className = 'secondary-button';
  boardButton.textContent = '在棋盘上选择目标';
  dialog.querySelector('form').prepend(boardButton);
  let lastKey = '';
  const renderHand = mountHand(panel, open, discard);
  dialog.querySelector('.close').onclick = () => dialog.close();
  const target = dialog.querySelector('#card-target'),
    map = dialog.querySelector('#barrier-map');
  function mark() {
    map
      .querySelectorAll('[data-option]')
      .forEach((c) => c.classList.toggle('selected', c.dataset.option === target.value));
  }
  target.onchange = mark;
  function selectCell(event) {
    const cell = event.target.closest('[data-option]');
    if (!cell) return;
    event.preventDefault();
    target.value = cell.dataset.option;
    mark();
  }
  map.onclick = selectCell;
  map.onkeydown = (event) => {
    if (event.key === 'Enter' || event.key === ' ') selectCell(event);
  };
  function open(index, options) {
    const state = getState(),
      kind = state.players[state.current].hand[index];

    dialog.querySelector('form').onsubmit = (event) => {
      event.preventDefault();
      dialog.close();
      void play(index, options[target.selectedIndex].args);
    };
    boardButton.hidden = !['missile', 'shield', 'barrier', 'cruise', 'bomb'].includes(kind);
    boardButton.textContent = kind === 'bomb' ? '在棋盘选格并预览爆炸范围' : '在棋盘上选择目标';
    boardButton.onclick = () => {
      picker.begin({
        kind,
        state,
        options,
        onBack: () => dialog.showModal(),
        onPick: (optionIndex) => {
          target.value = String(optionIndex);
          mark();
          dialog.showModal();
        },
      });
      dialog.close();
    };
    dialog.querySelector('h2').textContent = CARDS[kind].name;
    dialog.querySelector('[type=submit]').textContent = kind === 'disrupt' ? '消耗此卡并查看' : '确认使用';
    dialog.dataset.kind = kind;
    preview.innerHTML = cardArt(kind);
    dialog.querySelector('.modal-note').textContent =
      kind === 'disrupt'
        ? '确认后锁定对手，不能取消或改选。拆牌后仍可出牌、掷骰。'
        : kind === 'recycle'
        ? '确认后消耗此卡，抽两张牌并直接结束本回合。'
        : '确认后消耗此卡，掷骰前还可继续使用其他卡。';
    dialog.querySelector('.card-description').textContent = CARDS[kind].description;

    dialog.querySelector('label[for=card-target]').textContent =
      kind === 'missile'
        ? '选择发射飞机（将命中列出的飞机和城墙）'
        : kind === 'dice'
          ? '选择飞机和额外步数'
          : kind === 'bomb' ? '选择放置位置' : '选择目标';
    target.innerHTML = options.map((o, i) => `<option value="${i}">${escapeHTML(o.label)}</option>`).join('');
    map.innerHTML =
      kind === 'barrier'
        ? `<p>点击小棋盘选格，也可用上方列表选择。</p><svg viewBox="0 0 950 950" role="group" aria-label="选择城墙位置"><image href="/board.svg?v=dc35d5ee" width="950" height="950"/>${options
            .map((o, i) => {
              const [x, y] = RING[o.args.cell];
              return `<g data-option="${i}" role="button" tabindex="0" aria-label="${o.label}"><circle cx="${x}" cy="${y}" r="24"/><text x="${x}" y="${y + 7}" text-anchor="middle">${o.args.cell + 1}</text></g>`;
            })
            .join('')}</svg>`
        : '';
    mark();
    dialog.showModal();
  }
  function render(viewer) {
    const state = getState(),
      online = getOnline(),
      room = online?.room;
    panel.hidden = state.rules !== 'skills' || (room && !room.state);
    renderInspection(state, online);
    const teammate =
      viewer && state.teamMode
        ? state.players.find((p) => p.id !== viewer.id && p.id % 2 === viewer.id % 2)
        : null;
    teammatePanel.hidden = !teammate;
    const nextTeammateKey = JSON.stringify(teammate ? [teammate.id, teammate.name, teammate.hand] : null);
    if (nextTeammateKey !== teammateKey) {
      teammateKey = nextTeammateKey;
      teammatePanel.innerHTML = teammate
        ? `<div class="players-title"><h3>队友 · ${escapeHTML(teammate.name)}</h3><span>${teammate.hand.length} 张手牌</span></div><div class="teammate-cards">${teammate.hand.map((kind) => `<span class="teammate-card" data-team-card="${kind || 'hidden'}" title="${escapeHTML(CARDS[kind]?.description || '')}" >${escapeHTML(CARDS[kind]?.name || '隐藏手牌')}</span>`).join('') || '<span class="skill-hint">队友暂无手牌</span>'}</div><p class="teammate-note">手牌互相可见，由队友本人使用</p>`
        : '';
    }
    if (panel.hidden) {
      if (lastKey) {
        picker.clear();
        dialog.close();
        lastKey = '';
      }
      return;
    }
    const owner = room ? viewer : state.players[state.current];
    const busy = isBusy() || !!(room && (!online.connected || online.pendingAction));
    const canPlay =
      !busy &&
      !owner.ai &&
      state.phase === 'roll' &&
      !owner.pendingCards.length &&
      (!room || online.canPlay());
    // Only invalidate target selection when the visible play or available actions change.
    const key = JSON.stringify([
      state.matchId,
      state.current,
      state.phase,
      state.die,
      state.round,
      state.barriers,
      state.monsters,
      state.bombs,
      state.players.map((p) => [
        p.id,
        p.name,
        p.ai,
        p.pieces,
        p.hand,
        p.pendingCards,
        p.shields,
        p.cruise,
        p.triple,
        p.completedTurns,
      ]),
      owner.id,
      !!room,
      canPlay,
      busy,
    ]);
    if (key === lastKey) return;
    lastKey = key;
    if (picker.active) picker.clear();
    if (dialog.open) dialog.close();
    renderHand(state, owner, !!room, busy || state.disruptTarget === owner.id, canPlay);
  }
  return { render };
}
