import { SIGNALS } from './signals.js';
import { rotatePoint } from './engine.js';
import './signal-ui.css';

export function mountSignals({ send }) {
  const controls = document.createElement('div');
  controls.id = 'signal-controls';
  controls.hidden = true;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.textContent = '快捷信号';
  toggle.setAttribute('aria-expanded', 'false');
  const menu = document.createElement('div');
  menu.id = 'signal-menu';
  menu.hidden = true;
  toggle.setAttribute('aria-controls', menu.id);
  const hint = document.createElement('small');
  hint.setAttribute('role', 'status');
  controls.append(toggle, menu, hint);
  document.querySelector('#table-hands').before(controls);
  const overlay = document.createElement('div');
  overlay.id = 'signal-overlay';
  overlay.setAttribute('aria-live', 'polite');
  document.querySelector('#board').append(overlay);
  let roomCode = null,
    match = null,
    available = false,
    cooldown = 0,
    pending = false;
  const timers = new Map();
  function close() {
    menu.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
  }
  toggle.onclick = () => {
    menu.hidden = !menu.hidden;
    toggle.setAttribute('aria-expanded', String(!menu.hidden));
  };
  let cooldownTimer;
  function tick() {
    clearTimeout(cooldownTimer);
    const seconds = Math.max(0, Math.ceil((cooldown - Date.now()) / 1000));
    toggle.disabled = !available;
    for (const button of menu.children) button.disabled = !available || pending || seconds > 0;
    hint.textContent = seconds ? `${seconds} 秒后可再次发送` : pending ? '发送中…' : '';
    if (seconds) cooldownTimer = setTimeout(tick, cooldown - Date.now() - (seconds - 1) * 1000 + 1);
  }
  for (const [id, text] of Object.entries(SIGNALS)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.dataset.signal = id;
    button.onclick = async () => {
      if (!available || pending || Date.now() < cooldown) return;
      const code = roomCode;
      pending = true;
      tick();
      try {
        const result = await send(id);
        if (code === roomCode) {
          cooldown = Date.now() + Math.max(0, result.cooldownMs ?? 5000);
          close();
        }
      } catch {
        /* The online panel reports server errors. */
      } finally {
        pending = false;
        tick();
      }
    };
    menu.append(button);
  }

  function clear() {
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
    overlay.replaceChildren();
    close();
  }
  return {
    update(room, connected) {
      if (roomCode !== room?.code || match !== room?.state?.matchId) {
        clear();
        cooldown = 0;
      }
      roomCode = room?.code;
      match = room?.state?.matchId;
      available = !!room?.state && connected;
      controls.hidden = !room?.state;
      if (!available) close();
      tick();
    },
    show(event) {
      if (
        event.code !== roomCode ||
        event.matchId !== match ||
        !SIGNALS[event.signal] ||
        !Number.isInteger(event.player) ||
        event.player < 0 ||
        event.player > 3
      )
        return;
      clearTimeout(timers.get(event.player));
      overlay.querySelector(`[data-player="${event.player}"]`)?.remove();
      const bubble = document.createElement('div');
      bubble.className = 'airport-signal';
      bubble.dataset.player = event.player;
      const [x, y] = rotatePoint([170, 185], event.player);
      bubble.style.left = `${x / 9.5}%`;
      bubble.style.top = `${y / 9.5}%`;
      const name = document.createElement('small'),
        text = document.createElement('strong');
      name.textContent = event.name;
      text.textContent = SIGNALS[event.signal];
      bubble.append(name, text);
      overlay.append(bubble);
      timers.set(
        event.player,
        setTimeout(() => {
          bubble.remove();
          timers.delete(event.player);
        }, 3000),
      );
    },
  };
}
