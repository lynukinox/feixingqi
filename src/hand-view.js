import { CARDS, HAND_LIMIT, cardOptions, tripleLayers, moveMultiplier } from './engine.js';
import { cardFace } from './card-art.js';
import { setText } from './dom.js';

function createCard(kind) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'skill-card';
  button.dataset.kind = kind;
  button.title = CARDS[kind]?.description ?? '对手的手牌';
  button.innerHTML = cardFace(kind, CARDS[kind]?.name ?? '隐藏手牌', '');
  return button;
}

export function mountHand(panel, open, discard) {
  panel.innerHTML = `
    <div class="players-title"><h3><svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 18 3 6l10-3 1 3"/><rect x="9" y="7" width="12" height="15" rx="2"/><path d="m15 11 2 3-2 3-2-3z"/></svg><b></b></h3><span></span></div>
    <p class="skill-hint"></p>
    <div class="skill-hand"></div>
    <p class="skill-empty" hidden>暂无手牌，归航或被撞毁可补卡。</p>
    <p class="skill-hint bomb-countdown" hidden></p>
    <div class="hand-footer">
      <p class="skill-round"></p>
      <button type="button" class="secondary-button" hidden>主动弃牌</button>
    </div>`;
  const hand = panel.querySelector('.skill-hand');
  const toggle = panel.querySelector('button');
  const hint = panel.querySelector('.skill-hint');
  const round = panel.querySelector('.skill-round');
  const bombs = panel.querySelector('.bomb-countdown');
  let scope,
    voluntary = false;
  let options = new Map();
  hand.onclick = (event) => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    const { card, kind, discard: index } = button.dataset;
    if (voluntary || index !== undefined) discard(Number(panel.dataset.owner), Number(index ?? card));
    else open(Number(card), options.get(kind));
  };

  // Reuse the existing artwork, even when the same card occurs more than once.
  function updateCards(cards) {
    const pool = [...hand.children];
    for (const [position, card] of cards.entries()) {
      const index = pool.findIndex((node) => node.dataset.kind === card.kind);
      const button = index < 0 ? createCard(card.kind) : pool.splice(index, 1)[0];
      if (card.discard) {
        button.dataset.discard = card.index;
        delete button.dataset.card;
      } else {
        button.dataset.card = card.index;
        delete button.dataset.discard;
      }
      button.disabled = card.disabled;
      setText(button.querySelector('.card-action'), card.label);
      if (hand.children[position] !== button) hand.insertBefore(button, hand.children[position] ?? null);
    }
    for (const unused of pool) unused.remove();
  }

  return function renderHand(state, owner, online, busy, canPlay) {
    const nextScope = `${state.matchId}:${owner.id}`;
    if (scope !== nextScope) {
      scope = nextScope;
      hand.replaceChildren();
      hand.scrollLeft = 0;
    }
    panel.dataset.owner = owner.id;
    const hidden = !online && owner.ai;
    const overflow = !hidden && owner.pendingCards.length > 0;
    const title = overflow ? owner.name + ' · 选择弃牌' : (online ? '我的' : owner.name + '的') + '技能卡';
    setText(panel.querySelector('h3 b'), title);
    setText(panel.querySelector('.players-title span'), `${owner.hand.length} / ${HAND_LIMIT}`);
    panel.querySelector('.skill-empty').hidden = overflow || owner.hand.length > 0;
    toggle.hidden = overflow || !canPlay || !owner.hand.length;
    panel.classList.toggle('discarding', overflow);
    round.hidden = overflow;
    const ownBombs = state.bombs.filter((b) => b.owner === owner.id);
    bombs.hidden = overflow || !ownBombs.length;
    if (!bombs.hidden)
      setText(
        bombs,
        '我的炸弹：' +
          ownBombs.map((b) => `${b.cell + 1} 号格 · ${b.remaining} 回合`).join('；') +
          '。棋盘显示最近引爆倒计时，× 表示同格数量。',
      );
    setText(round, `第 ${state.round} 轮 · 再完成 ${4 - (owner.completedTurns % 4)} 个自己的完整回合补卡`);
    voluntary = false;
    options = new Map();
    if (overflow) {
      setText(
        hint,
        `手牌已满，还有 ${owner.pendingCards.length} 张新卡待选择。点击弃掉一张旧牌换入新卡，或放弃新卡。`,
      );
      const choices = owner.hand.map((kind, index) => ({ kind, index, label: '弃掉此卡，换入新卡' }));
      choices.unshift({ kind: owner.pendingCards[0], index: owner.hand.length, label: '新获得 · 放弃此卡' });
      updateCards(choices.map((card) => ({ ...card, discard: true, disabled: busy })));
      return;
    }

    let guidance =
      state.phase === 'won'
        ? '本局已结束'
        : canPlay
          ? '掷骰前可连续出牌，也可直接掷骰'
          : '等待自己的掷骰阶段出牌';
    if (owner.triple)
      guidance += ` · 强行顶 ${tripleLayers(owner)}/2 层，下一次移动 ×${moveMultiplier(owner)}`;
    const cards = owner.hand.map((value, index) => {
      const kind = hidden ? 'hidden' : value;
      if (canPlay && !options.has(kind)) options.set(kind, cardOptions(state, index));
      const enabled = canPlay && options.get(kind).length > 0;
      return {
        kind,
        index,
        disabled: !enabled,
        label: enabled ? '点击使用 ↗' : canPlay ? '暂无有效目标' : '等待使用',
      };
    });
    function showCards() {
      panel.classList.toggle('discarding', voluntary);
      setText(hint, voluntary ? '选择要弃掉的牌（不会补牌），点击取消可返回。' : guidance);
      setText(toggle, voluntary ? '取消弃牌' : '主动弃牌');
      updateCards(voluntary ? cards.map((card) => ({ ...card, disabled: false, label: '弃掉此卡' })) : cards);
    }
    toggle.onclick = () => {
      voluntary = !voluntary;
      showCards();
    };
    showCards();
  };
}
