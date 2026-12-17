import { mountSkillIdeas, rememberIdeaToken } from './skill-ideas.js';
import { readPreferences, savePreferences } from './room-preferences.js';
import { saveMatch } from './match-history.js';
import { mountCardPool } from './card-pool-ui.js';
import { io } from 'socket.io-client';
import { teamName, CARDS, CARD_KEYS } from './engine.js';
import { mountSignals } from './signal-ui.js';

import { escapeHTML, setText } from './dom.js';
export function mountOnline({ apply, reset, refresh }) {
  const $ = (s) => document.querySelector(s);
  const readSaved = (storage, key) => {
    try {
      return JSON.parse(storage.getItem(key));
    } catch {
      return null;
    }
  };
  const saved = () => readSaved(sessionStorage, 'flight-room') || readSaved(localStorage, 'flight-room');
  const credential = (code) => readSaved(localStorage, `flight-seat-${code.toUpperCase()}`);
  const forgetSeat = (code) => {
    try {
      rememberIdeaToken(credential(code)?.token);
      localStorage.removeItem(`flight-seat-${code.toUpperCase()}`);
    } catch {}
  };
  const remember = (data) => {
    for (const storage of [sessionStorage, localStorage])
      try {
        if (data) storage.setItem('flight-room', JSON.stringify(data));
        else storage.removeItem('flight-room');
      } catch {}
    if (data)
      try {
        localStorage.setItem(`flight-seat-${data.code}`, JSON.stringify(data));
      } catch {}
  };
  let socket = null,
    room = null,
    memberId = null,
    pending = false,
    connected = false,
    leaving = false;
  let pendingAction = '';
  let serverOffset = 0;
  const remaining = deadline => Math.max(0, Math.ceil((deadline - Date.now() - serverOffset) / 1000));
  const countdown = document.createElement('small');
  countdown.id = 'action-clock';
  countdown.hidden = true;
  $('#roll').append(countdown);
  async function ensureConnected() {
    connect();
    if (socket.connected) return;
    const active = socket;
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        active.off('connect', onConnect);
        reject(Error('无法连接游戏服务，请稍后重试'));
      }, 8500);
      function onConnect() {
        clearTimeout(timer);
        resolve();
      }
      active.once('connect', onConnect);
    });
  }
  const ideas = mountSkillIdeas({
    getContext: () => ({ room, memberId, connected, token: room ? credential(room.code)?.token : null }),
    request: async (...args) => {
      await ensureConnected();
      return request(...args);
    },
  });
  const actionHint = document.createElement('div');
  actionHint.id = 'action-hint';
  actionHint.hidden = true;
  actionHint.setAttribute('role', 'status');
  document.querySelector('#board').append(actionHint);
  const signals = mountSignals({
    send: async (signal) => {
      try {
        return await request('signal', { signal });
      } catch (error) {
        message(error.message);
        throw error;
      }
    },
  });
  let reconnecting = false,
    recoveryText = '',
    recoveryTimer;
  const connectionBanner = document.createElement('div');
  connectionBanner.id = 'connection-banner';
  connectionBanner.hidden = true;
  connectionBanner.setAttribute('role', 'status');
  connectionBanner.setAttribute('aria-live', 'polite');
  $('#table-hands').after(connectionBanner);
  function recovered(text) {
    recoveryText = text;
    clearTimeout(recoveryTimer);
    recoveryTimer = setTimeout(() => {
      recoveryText = '';
      drawConnection();
    }, 5000);
  }
  function drawConnection() {
    updateSeats();
    drawBanner();
  }
  function updateSeats() {
    document.querySelectorAll('.table-hand').forEach((seat) => {
      const member = room?.members.find((m) => m.color === Number(seat.dataset.seat));
      let label = seat.querySelector('.seat-connection');
      if (!member) {
        label?.remove();
        return;
      }
      if (!label) {
        label = document.createElement('small');
        label.className = 'seat-connection';
        seat.append(label);
      }
      const status = !connected ? 'unknown' : member.bot ? 'bot' : member.connected ? 'online' : 'offline';
      if (label.dataset.state !== status) label.dataset.state = status;
      const labelText = {
        unknown: '连接确认中',
        bot: '电脑接管',
        online: '在线',
        offline: member.reconnectUntil
          ? `等待重连 ${remaining(member.reconnectUntil)} 秒`
          : '暂时离线',
      }[status];
      if (label.textContent !== labelText) label.textContent = labelText;
    });
  }
  function drawBanner() {
    let text = '',
      kind = '';
    if (room || (reconnecting && saved())) {
      if (!connected) {
        kind = 'reconnecting';
        text = socket?.connected ? '连接已恢复，正在同步对局…' : '网络暂时中断，正在自动重连… 无需退出房间';
      } else if (recoveryText) {
        kind = 'recovered';
        text = recoveryText;
      } else if (room?.state && room.state.phase !== 'won') {
        const bots = room.members.filter((m) => m.bot),
          offline = room.members.filter((m) => !m.bot && !m.connected);
        text = [
          bots.length ? `${bots.map((m) => m.name).join('、')}：电脑暂时接管` : '',
          offline.length ? `${offline.map((m) => m.name).join('、')}：暂时离线，等待重连后由电脑接管` : '',
        ]
          .filter(Boolean)
          .join('；');
        kind = 'takeover';
      }
    }
    connectionBanner.hidden = !text;
    connectionBanner.dataset.state = kind;
    if (connectionBanner.textContent !== text) connectionBanner.textContent = text;
  }
  $('.control-panel').insertAdjacentHTML(
    'beforebegin',
    '<section id="room-card" class="room-card" hidden></section>',
  );
  document.body.insertAdjacentHTML(
    'beforeend',
    `<dialog id="online-dialog"><button class="close" aria-label="关闭">×</button><div class="eyebrow">FLY TOGETHER, ANYWHERE</div><h2>和好友一起飞</h2><p>各用自己的手机，加入同一个房间。</p><label for="online-name">你的昵称</label><input id="online-name" maxlength="12" autocomplete="nickname" placeholder="输入昵称"/><label for="online-rules">新房间玩法</label><select id="online-rules"><option value="classic">经典模式</option><option value="skills">技能模式 · 自由对战</option><option value="skills2v2">技能模式 · 2v2 组队</option></select><label for="online-goal">对局节奏</label><select id="online-goal"><option value="4">标准局 · 4 架归航获胜</option><option value="3">快速局 · 3 架归航获胜</option></select><button id="room-create" class="primary-button">创建好友房间</button><div class="online-or">或加入好友的房间</div><label for="room-code">6 位房间号</label><div class="join-row"><input id="room-code" maxlength="6" autocomplete="off" autocapitalize="characters" placeholder="例如 A2B3C4"/><button id="room-join" class="primary-button">加入</button></div><p id="online-error" class="online-error" role="status"></p><p class="modal-note">2–4 人实时对战。刷新会自动重连；每次操作限时 30 秒；掉线后等待 15 秒重连，再由电脑接管。</p></dialog><div id="online-toast" role="status" hidden></div>`,
  );
  const onlinePool = mountCardPool($('#online-rules'), $('#room-create'), 'online-card-pool');
  const roomDialog = document.createElement('dialog');
  roomDialog.id = 'room-lobby-dialog';
  roomDialog.innerHTML =
    '<button class="close" aria-label="关闭房间">×</button><div class="eyebrow">FRIENDS LOBBY</div><h2>好友房间</h2>';
  document.body.append(roomDialog);
  roomDialog.querySelector('.close').onclick = () => roomDialog.close();
  roomDialog.addEventListener('close', () => {
    leaving = false;
    setText($('#room-leave'), '离开');
    $('.control-panel').before($('#room-card'));
  });
  const roomSummary = document.createElement('button');
  roomSummary.id = 'room-summary';
  roomSummary.type = 'button';
  roomSummary.hidden = true;
  roomSummary.setAttribute('aria-haspopup', 'dialog');
  $('.room-tools').prepend(roomSummary);
  roomSummary.onclick = () => showRoom();
  let roomDialogMatch = null;
  function showRoom() {
    if (!room) return;
    roomDialogMatch = room.state?.matchId;
    draw();
    roomDialog.append($('#room-card'));
    if (!roomDialog.open) roomDialog.showModal();
  }
  const preferences = readPreferences();
  $('#online-name').value = preferences.name || `飞行员${Math.floor(Math.random() * 900 + 100)}`;
  $('#online-rules').value = preferences.rules || 'classic';
  $('#online-goal').value = String(preferences.finishGoal || 4);
  onlinePool.set(preferences.cardPool || CARD_KEYS);
  const rememberPreferences = () =>
    savePreferences({
      name: $('#online-name').value.trim(),
      rules: $('#online-rules').value,
      finishGoal: Number($('#online-goal').value),
      cardPool: onlinePool.read(),
    });
  $('#online-dialog').addEventListener('change', rememberPreferences);
  $('#online-name').addEventListener('input', rememberPreferences);
  const winReady = document.createElement('button');
  winReady.id = 'win-ready';
  winReady.className = 'secondary-button';
  winReady.hidden = true;
  $('#play-again').before(winReady);
  winReady.onclick = async () => {
    if (await command('ready', { matchId: room?.state?.matchId, ready: true })) {
      $('#win-dialog').close();
      showRoom();
    }
  };
  function message(text) {
    $('#online-error').textContent = text;
    $('#online-toast').textContent = text;
    $('#online-toast').hidden = !text;
    clearTimeout(message.timer);
    message.timer = setTimeout(() => {
      $('#online-toast').hidden = true;
    }, 5000);
  }
  async function request(event, data, timeout = 8000) {
    const active = socket;
    if (!active?.connected) throw Error('网络未连接，正在重试，请稍后再试');
    let result;
    try {
      result = await active.timeout(timeout).emitWithAck(event, data);
    } catch {
      throw Error(active.connected ? '连接超时，请稍后再试' : '网络暂时中断，正在恢复连接');
    }
    if (!result?.ok) {
      throw Object.assign(Error(result?.error || '操作失败'), { serverRejected: true, code: result?.code });
    }
    return result;
  }
  function update(next, restored = false) {
    if (room?.code === next.code && next.revision <= room.revision && !restored) return;
    if (room?.code === next.code && connected) {
      const returned = next.members.filter(
        (m) =>
          m.connected && !m.bot && room.members.some((old) => old.id === m.id && (old.bot || !old.connected)),
      );
      if (returned.length)
        recovered(`${returned.map((m) => (m.id === memberId ? '你' : m.name)).join('、')}已回来，已恢复操作`);
    }
    if (next.state?.phase === 'won')
      saveMatch(next.state, {
        online: true,
        playerId: next.state.players[next.members.findIndex((m) => m.id === memberId)]?.id,
      });
    if (room?.code === next.code && room.host && room.host !== next.host)
      message(`${next.members.find((m) => m.id === next.host)?.name || '在线玩家'}成为新房主`);
    if (next.event?.kind === 'start') $('#online-toast').hidden = true;
    if (next.serverTime) serverOffset = next.serverTime - Date.now();
    room = next;
    apply(next, restored);
    draw();
    if (restored) ideas.refresh();
  }
  function connect() {
    if (socket) return;
    socket = io({
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: 250,
      reconnectionDelayMax: 2000,
      timeout: 8000,
    });
    const active = socket;
    let resumeTimer,
      resuming = false,
      connectionEpoch = 0;
    async function resume() {
      if (resuming || socket !== active || !active.connected) return;
      clearTimeout(resumeTimer);
      const previous = saved(),
        epoch = connectionEpoch;
      if (!previous) return;
      resuming = true;
      try {
        const checking = connected && room?.code === previous.code && !!memberId;
        const result = await request('join', checking ? { ...previous, revision: room.revision } : previous, 3500);
        if (epoch !== connectionEpoch || socket !== active || saved()?.token !== previous.token) return;
        if (result.unchanged) {
          serverOffset = result.serverTime - Date.now();
          tick();
          return;
        }
        // Room pushes remain live while a healthy socket checks its revision.
        if (checking && room && result.room.revision <= room.revision) return;
        memberId = result.memberId;
        remember({ ...previous, token: result.token });
        connected = true;
        if (reconnecting) recovered('已重新连接，已恢复操作');
        reconnecting = false;
        update(result.room, true);
      } catch (e) {
        if (epoch !== connectionEpoch || socket !== active) return;
        if (['ROOM_NOT_FOUND', 'SEAT_NOT_FOUND'].includes(e.code)) {
          forgetSeat(previous.code);
          remember(null);
          room = null;
          memberId = null;
          reconnecting = false;
          connected = true;
          reset();
          draw();
        } else if (!e.serverRejected && active.connected) {
          // A resumed tab may retain a dead transport: reopen it instead of retrying forever on that connection.
          connected = false;
          reconnecting = true;
          active.io.engine?.close();
        } else if (active.connected) resumeTimer = setTimeout(resume, 1200);
        message(e.message);
      } finally {
        if (epoch === connectionEpoch) resuming = false;
      }
    }
    const wake = () => {
      if (socket !== active || document.visibilityState === 'hidden' || !saved()) return;
      if (active.connected) void resume();
      else active.connect();
    };
    window.addEventListener('online', wake);
    document.addEventListener('visibilitychange', wake);
    const removeWake = () => {
      window.removeEventListener('online', wake);
      document.removeEventListener('visibilitychange', wake);
    };
    socket.on('connect', () => {
      connected = !saved();
      draw();
      void resume();
    });
    socket.on('disconnect', () => {
      connectionEpoch++;
      resuming = false;
      clearTimeout(resumeTimer);
      connected = false;
      reconnecting = !!room || !!saved();
      recoveryText = '';
      draw();
      refresh();
    });
    socket.on('connect_error', () => {
      connected = false;
      draw();
      if ($('#online-dialog').open) $('#online-error').textContent = '暂时连接不上游戏服务，请稍后重试。';
      refresh();
    });
    socket.on('room', (next) => {
      if (connected && memberId && next.code === room?.code) update(next);
    });
    socket.on('signal', (event) => signals.show(event));
    socket.on('ideas', (data) => ideas.receive(data));
    socket.on('replaced', () => {
      removeWake();
      connectionEpoch++;
      clearTimeout(resumeTimer);
      socket.disconnect();
      socket = null;
      try {
        sessionStorage.removeItem('flight-room');
      } catch {}
      room = null;
      memberId = null;
      reset();
      draw();
      message('这个席位已在另一个页面登录');
    });
  }
  function updateTransfer() {
    const transfer = $('#host-transfer');
    if (transfer) transfer.disabled = pending || !connected;
  }
  let roomMarkupKey = null;
  let clockTimer;
  let toolsKey;
  function draw() {
    const context = [room?.code, room?.state?.matchId, room?.host, memberId, connected].join(':');
    if (toolsKey !== context) {
      toolsKey = context;
      ideas.update();
      signals.update(room, connected);
    }
    drawConnection();
    winReady.hidden = room?.state?.phase !== 'won';
    winReady.disabled = pending || !connected;
    const mine = room?.members.find((m) => m.id === memberId);
    setText(winReady, mine?.ready ? '已准备 · 返回房间' : '准备好了 · 再来一局');
    document.body.classList.toggle('online-playing', !!room?.state);
    const card = $('#room-card');
    card.hidden = !room;
    roomSummary.hidden = !room;
    setText($('#online-open span'), room ? '房间信息' : '好友联机');
    $('#room-create').disabled = pending;
    $('#room-join').disabled = pending;
    if (!room) {
      countdown.hidden = true;
      leaving = false;
      clearInterval(clockTimer);
      clockTimer = undefined;
      roomMarkupKey = null;
      if (roomDialog.open) roomDialog.close();
      return;
    }
    clockTimer ??= setInterval(() => {
      if (!document.hidden) tick();
    }, 1000);
    if (roomDialog.open && room.state && room.state.phase !== 'won' && room.state.matchId !== roomDialogMatch)
      roomDialog.close();
    const host = room.host === memberId,
      waiting = !room.state,
      won = room.state?.phase === 'won';
    const humans = room.members.filter((m) => !m.bot),
      readyCount = humans.filter((m) => m.ready).length;
    const summary = `<span><b>房间 ${room.code}</b><small>${room.teamMode ? teamName(mine?.color ?? 0) : '自由对战'} · ${room.rules === 'skills' ? `${(room.cardPool || CARD_KEYS).length} 种卡` : '经典模式'} · ${won ? `${readyCount}/${humans.length} 已准备` : waiting ? `${room.members.length}/4 人` : '对局中'}</small></span><strong>查看房间 ›</strong>`;

    updateTransfer();
    const key = JSON.stringify([
      room.code,
      memberId,
      room.rules,
      room.cardPool,
      room.finishGoal,
      room.teamMode,
      room.members,
      room.swap,
      host,
      waiting,
      won,
      pending && (waiting || won),
      connected,
    ]);
    if (key === roomMarkupKey) {
      tick(false);
      return;
    }
    roomMarkupKey = key;
    leaving = false;
    roomSummary.innerHTML = summary;
    const sameRoom = card.dataset.code === room.code;
    const poolOpen = sameRoom && !!card.querySelector('.room-card-pool[open]'),
      manageOpen = sameRoom && !!card.querySelector('.room-management[open]');
    const inviteVisible = sameRoom && card.querySelector('#invite-details')?.hidden === false,
      inviteValue = card.querySelector('#invite-link')?.value,
      inviteCanvas = card.querySelector('#invite-qr');
    const dialogScroll = roomDialog.scrollTop,
      hostTarget = card.querySelector('#host-target')?.value,
      swapTarget = card.querySelector('#swap-target')?.value;
    card.dataset.code = room.code;
    card.innerHTML = `<div class="players-title"><h3>${room.teamMode ? '技能 2v2' : room.rules === 'skills' ? '技能' : '经典'}房间 · ${room.finishGoal === 3 ? '快速局 · 3 架获胜' : '标准局 · 4 架获胜'} <b>${room.code}</b></h3><span class="net-status">${connected ? '● 已连接' : '○ 重连中'}</span></div><div class="room-members">${[
      ...room.members,
    ]
      .sort((a, b) => (room.teamMode ? (a.color % 2) - (b.color % 2) || a.color - b.color : 0))
      .map(
        (m) =>
          `<div><i style="background:${['#e7473f', '#f4c534', '#3289dc', '#22a361'][m.color]}"></i><span>${escapeHTML(m.name)}${m.id === memberId ? '（你）' : ''}</span><small>${room.teamMode ? teamName(m.color) + ' · ' : ''}${m.id === room.host ? '房主 · ' : ''}${m.bot ? '电脑接管' : !m.connected ? '离线' : won ? (m.ready ? '已准备' : '未准备') : '在线'}</small></div>`,
      )
      .join(
        '',
      )}</div><p class="room-hint">${waiting ? (room.teamMode ? '需要四人：第 1、3 位红蓝队，第 2、4 位黄绿队；对角组队，逐人行动。' : '把链接或房间号发给好友，至少 2 人即可开始。') : won ? (host ? '成员都在原房间，点击「再开一局」继续。' : '已回到房间，等待房主开始下一局。') : '离开后电脑代管；同一浏览器输入原房间号可接回，关闭页面后重新打开也可恢复。'}</p><details class="room-card-pool" ${poolOpen ? 'open' : ''} ${room.rules !== 'skills' ? 'hidden' : ''}><summary>本局卡池 · ${(room.cardPool || CARD_KEYS).length} 种 <span>查看卡牌</span></summary><p>${room.rules === 'skills' ? `本局卡池 · ${(room.cardPool || CARD_KEYS).length} 种：${(room.cardPool || CARD_KEYS).map((kind) => CARDS[kind]?.name || '').join('、')}` : ''}</p></details><details class="room-management" ${manageOpen || room.swap ? 'open' : ''}><summary>房间管理 <span>换位 / 转让房主</span></summary><div class="room-management-body"></div></details><div id="turn-clock"></div><div class="room-buttons"><button id="room-invite">邀请好友</button><button id="room-ideas">技能创意箱</button>${host && (waiting || won) ? `<button id="room-start" ${pending || !connected || room.members.length < (room.teamMode ? 4 : 2) || room.members.some((m) => !m.bot && !m.connected) ? 'disabled' : ''}>${won ? '再开一局' : '开始对局'}</button>` : ''}<button id="room-leave">离开</button></div><div id="invite-details" hidden><input id="invite-link" readonly aria-label="好友邀请链接"/><canvas id="invite-qr" aria-label="扫码加入房间"></canvas><button id="copy-invite">复制邀请链接</button></div>`;
    if (host) {
      const others = room.members.filter((m) => m.id !== memberId && m.connected && !m.bot);
      if (others.length) {
        const panel = document.createElement('div');
        panel.className = 'host-transfer';
        panel.innerHTML =
          '<label for="host-target">转让房主</label><select id="host-target">' +
          others.map((m) => `<option value="${m.id}">${escapeHTML(m.name)}</option>`).join('') +
          '</select><button id="host-transfer">确认转让</button>';
        card.querySelector('.room-management-body').append(panel);
        panel.querySelector('button').disabled = pending || !connected;
        panel.querySelector('button').onclick = () =>
          command('transfer-host', { target: panel.querySelector('select').value });
      }
    }
    if (won) {
      const panel = document.createElement('div');
      panel.className = 'rematch-ready';
      panel.innerHTML = `<strong>再来一局 · ${readyCount}/${humans.length} 人准备好了</strong><small>准备状态供房主参考，由房主决定何时开始。</small><button id="room-ready">${mine?.ready ? '取消准备' : '准备好了'}</button>`;
      card.querySelector('.room-buttons').before(panel);
      panel.querySelector('button').disabled = pending || !connected;
      panel.querySelector('button').onclick = () =>
        command('ready', { matchId: room.state.matchId, ready: !mine?.ready });
    }
    $('#room-ideas').onclick = () => ideas.show();
    $('#room-start')?.addEventListener('click', () => command('start'));
    if (room.teamMode && (waiting || won)) {
      const swapPanel = document.createElement('div');
      swapPanel.className = 'room-swap';
      swapPanel.id = 'room-swap';
      const request = room.swap;
      if (request) {
        const from = room.members.find((m) => m.id === request.from),
          to = room.members.find((m) => m.id === request.to);
        const label = document.createElement('p');
        label.textContent = `${from?.name || '玩家'} 申请与 ${to?.name || '玩家'} 交换位置`;
        swapPanel.append(label);
        const reply = (title, decision) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = title;
          button.dataset.swapDecision = decision;
          button.disabled = pending || !connected;
          button.onclick = () => command('swap-reply', { requestId: request.id, decision });
          swapPanel.append(button);
        };
        if (request.to === memberId) {
          reply('同意换位', 'accept');
          reply('拒绝', 'reject');
        } else if (request.from === memberId) reply('取消申请', 'cancel');
      } else {
        const label = document.createElement('label');
        label.htmlFor = 'swap-target';
        label.textContent = '换个位置 · 调整颜色与队友';
        const select = document.createElement('select');
        select.id = 'swap-target';
        for (const m of room.members.filter((m) => m.id !== memberId && m.connected && !m.bot)) {
          const option = document.createElement('option');
          option.value = m.id;
          option.textContent = `${m.name} · ${['红', '黄', '蓝', '绿'][m.color]}方 · ${teamName(m.color)}`;
          select.append(option);
        }
        const button = document.createElement('button');
        button.type = 'button';
        button.id = 'swap-request';
        button.textContent = '申请换位';
        button.disabled = pending || !connected || !select.options.length;
        button.onclick = () => command('swap-request', { target: select.value });
        if (!select.options.length) {
          const option = document.createElement('option');
          option.textContent = '等待其他玩家加入';
          select.append(option);
          select.disabled = true;
        }
        swapPanel.append(label, select, button);
      }
      card.querySelector('.room-management-body').append(swapPanel);
    }
    card.querySelector('.room-management').hidden =
      !card.querySelector('.room-management-body').children.length;
    for (const [selector, value] of [
      ['#host-target', hostTarget],
      ['#swap-target', swapTarget],
    ]) {
      const select = card.querySelector(selector);
      if (sameRoom && select && [...select.options].some((o) => o.value === value)) select.value = value;
    }
    if (inviteVisible) {
      $('#invite-details').hidden = false;
      $('#invite-link').value = inviteValue || '';
      if (inviteCanvas) $('#invite-qr').replaceWith(inviteCanvas);
    }
    if (roomDialog.open) roomDialog.scrollTop = dialogScroll;
    $('#room-leave').addEventListener('click', async () => {
      if (!leaving) {
        leaving = true;
        $('#room-leave').textContent = room.state ? '确认暂离，电脑代管（可重连）' : '确认离开';
        return;
      }
      try {
        if (connected) await request('leave', {});
        remember(null);
        room = null;
        memberId = null;
        history.replaceState(null, '', location.pathname);
        reset();
        draw();
      } catch (e) {
        message(e.message);
      }
    });
    $('#room-invite').addEventListener('click', async () => {
      const link = new URL(location.href);
      link.search = '';
      link.searchParams.set('room', room.code);
      link.hash = '';
      $('#invite-details').hidden = false;
      $('#invite-link').value = link.href;
      const canvas = $('#invite-qr');
      try {
        const { default: QRCode } = await import('qrcode');
        if (!canvas?.isConnected) return;
        await QRCode.toCanvas(canvas, link.href, {
          width: 150,
          margin: 1,
          color: { dark: '#285e4d', light: '#ffffff' },
        });
      } catch {
        message('二维码暂未生成，可以直接复制邀请链接');
      }
    });
    $('#copy-invite').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText($('#invite-link').value);
        message('邀请链接已复制，发给好友即可');
      } catch {
        $('#invite-link').select();
        message('请长按上方链接复制');
      }
    });
    tick(false);
  }
  function tick(connection = true) {
    if (connection && room?.members.some(m => m.reconnectUntil)) updateSeats();
    const current = room?.members[room.state?.current];
    const seconds = remaining(room?.deadline);
    countdown.hidden = !connected || !room?.deadline || current?.bot;
    if (!countdown.hidden) {
      setText(countdown, (current?.reconnectUntil ? '重连 ' : '') + seconds + ' 秒');
      countdown.classList.toggle('urgent', current?.id === memberId && seconds <= 5);
    }
    const el = $('#turn-clock');
    if (el)
      setText(
        el,
        room?.deadline
          ? `${room.members[room.state?.current]?.reconnectUntil ? '等待重连' : '本次操作剩余'} ${seconds} 秒`
          : '',
      );
  }
  async function command(event, data = {}) {
    if (pending || !room || !connected) return;
    pending = true;
    const response = request(event, { ...data, revision: room.revision }, 5000);
    const text = {
      roll: '正在掷骰…',
      move: `${Number(data.piece) + 1} 号飞机准备出发…`,
      card: '正在使用技能卡…',
      disrupt: '正在拆牌…',
      discard: '正在换牌…',
    }[event];
    pendingAction = text || '正在同步操作…';
    actionHint.hidden = !text;
    actionHint.textContent = text || '';
    document.querySelector('#board').classList.toggle('action-pending', !!text);
    // Gameplay commands do not change the lobby, QR code, signals or idea list.
    if (!text) draw();
    else updateTransfer();
    refresh();
    try {
      await response;
      return true;
    } catch (e) {
      // A timed-out action may already have been accepted. Reconnect without resending it.
      if (!e.serverRejected && socket?.connected) socket.io.engine?.close();
      message(e.message);
      return false;
    } finally {
      pending = false;
      pendingAction = '';
      actionHint.hidden = true;
      document.querySelector('#board').classList.remove('action-pending');
      if (!text || room?.state?.phase === 'won') draw();
      else updateTransfer();
      refresh();
    }
  }
  async function enter(event) {
    if (event === 'create' && !onlinePool.valid()) return;
    if (pending) return;
    rememberPreferences();
    pending = true;
    draw();
    $('#online-error').textContent = '正在连接…';
    try {
      await ensureConnected();
      const name = $('#online-name').value.trim(),
        code = $('#room-code').value.trim().toUpperCase();
      const result = await request(event, {
        name,
        code,
        token: event === 'join' ? credential(code)?.token : undefined,
        rules: $('#online-rules').value,
        finishGoal: Number($('#online-goal').value),
        cardPool: onlinePool.read(),
      });
      connected = true;
      memberId = result.memberId;
      remember({ code: result.room.code, token: result.token, name });
      document.querySelectorAll('dialog[open]').forEach((d) => d.close());
      update(result.room);
      if (!result.room.state) message('已进入房间，邀请好友一起玩吧');
    } catch (e) {
      if (['ROOM_NOT_FOUND', 'SEAT_NOT_FOUND'].includes(e.code)) forgetSeat($('#room-code').value.trim());
      message(e.message);
    } finally {
      pending = false;
      draw();
      refresh();
    }
  }
  $('#online-open').addEventListener('click', () => {
    if (room) {
      showRoom();
      return;
    }
    $('#online-dialog').showModal();
    connect();
  });
  $('#online-dialog .close').addEventListener('click', () => $('#online-dialog').close());
  $('#room-create').addEventListener('click', () => enter('create'));
  $('#room-join').addEventListener('click', () => enter('join'));
  $('#room-code').addEventListener('input', (e) => {
    e.target.value = e.target.value.toUpperCase().replace(/[^0-9A-F]/g, '');
  });
  const api = {
    get room() {
      return room;
    },
    get memberId() {
      return memberId;
    },
    get connected() {
      return connected;
    },
    canPlay() {
      return !!room?.state && connected && !pending && room.members[room.state.current]?.id === memberId;
    },
    command,
    showRoom,
    updateSeats,
    get pendingAction() {
      return pendingAction;
    },
  };
  const invite = new URLSearchParams(location.search).get('room');
  if (invite && credential(invite)) remember(credential(invite));
  if (saved()) connect();
  else if (invite) {
    $('#room-code').value = invite.slice(0, 6).toUpperCase();
    $('#online-dialog').showModal();
    connect();
  }
  return api;
}
