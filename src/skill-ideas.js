import { mountIdeaInbox } from './idea-inbox.js';
import { escapeHTML } from './dom.js';
import './skill-ideas.css';
const labels = { pending: '待考虑', accepted: '已采纳', declined: '不采用' };
const ARCHIVES = 'flight-idea-archives-v1',
  ACCESS = 'flight-idea-access-v1';
export function rememberIdeaToken(token) {
  if (typeof token !== 'string' || !/^[a-f0-9]{48}$/.test(token)) return;
  try {
    const saved = JSON.parse(localStorage.getItem(ACCESS) || '[]'),
      tokens = Array.isArray(saved) ? saved : [];
    if (!tokens.includes(token)) localStorage.setItem(ACCESS, JSON.stringify([...tokens, token]));
  } catch {}
}
const readArchives = () => {
  try {
    const rows = JSON.parse(localStorage.getItem(ARCHIVES) || '[]');
    return Array.isArray(rows)
      ? rows.filter((r) => r && typeof r.archiveId === 'string' && typeof r.token === 'string')
      : [];
  } catch {
    return [];
  }
};
export function mountSkillIdeas({ getContext, request }) {
  const dialog = document.createElement('dialog');
  dialog.id = 'skill-ideas-dialog';
  dialog.innerHTML =
    '<button class="close" aria-label="关闭创意箱">×</button><div class="eyebrow">IDEAS FROM EVERYONE</div><h2>技能创意箱</h2><p>一起想新卡，由房主筛选。采纳只加入候选，不会自动改变游戏规则。</p><div id="idea-archive-picker" hidden><label for="idea-archive-select">选择收藏</label><select id="idea-archive-select"></select></div><form id="idea-form"><label for="idea-title">卡牌名称</label><input id="idea-title" maxlength="24" required placeholder="给你的技能起个名字"><label for="idea-effect">技能效果</label><textarea id="idea-effect" maxlength="500" rows="3" required placeholder="对谁使用？有什么效果？持续多久？"></textarea><button type="submit" class="primary-button">提交创意</button></form><p class="idea-status" role="status"></p><div class="idea-list-heading"><h3>本房间的创意</h3><button id="ideas-export" type="button">导出收藏</button></div><label class="idea-filter-label" for="idea-filter">筛选状态</label><select id="idea-filter"><option value="all">全部创意</option><option value="pending">待考虑</option><option value="accepted">已采纳</option><option value="declined">不采用</option></select><div id="idea-list"></div><p class="idea-note">创意独立存档，房间过期后仍可在「创意收藏」查看。同一浏览器保存访问凭据，清理浏览器数据会失去入口；建议导出备份。服务器存储丢失也会影响存档。</p>';
  document.body.append(dialog);
  dialog.querySelector('.close').onclick = () => dialog.close();
  const form = dialog.querySelector('form'),
    title = dialog.querySelector('#idea-title'),
    effect = dialog.querySelector('#idea-effect'),
    status = dialog.querySelector('.idea-status'),
    list = dialog.querySelector('#idea-list');
  let code = null,
    items = [],
    pending = false,
    submission = null,
    loaded = false,
    loadSerial = 0,
    lastListKey = '',
    library = false,
    selected = null,
    archiveHost = false;
  const archiveSelect = dialog.querySelector('#idea-archive-select'),
    filter = dialog.querySelector('#idea-filter');
  filter.onchange = () => draw();
  const inbox = mountIdeaInbox(request);
  document.querySelector('#idea-library-open').onclick = showLibrary;
  document.querySelector('#idea-submit-open').onclick = inbox.show;
  function remember(data) {
    const token = getContext().token;
    if (!data.archiveId || !token) return;
    const rows = readArchives(),
      entry = { archiveId: data.archiveId, code: data.code, token };
    try {
      localStorage.setItem(
        ARCHIVES,
        JSON.stringify([entry, ...rows.filter((r) => r.archiveId !== entry.archiveId)]),
      );
    } catch {
      status.textContent = '浏览器未能保存收藏入口，请及时导出备份。';
    }
  }
  function draw() {
    const context = getContext(),
      host = library ? archiveHost : context.room?.host === context.memberId,
      enabled = context.connected && (library ? !!selected : context.room?.code === code);
    dialog.querySelector('h2').textContent = library ? '创意收藏' : '技能创意箱';
    form.hidden = library;
    dialog.querySelector('#idea-archive-picker').hidden = !library || !archiveSelect.options.length;
    dialog.querySelector('.idea-list-heading h3').textContent = library ? '独立创意收藏' : '本房间的创意';
    form.querySelector('button').disabled = pending || !enabled;
    dialog.querySelector('#ideas-export').disabled = !items.length;
    const listKey = JSON.stringify([code, items, host, pending, enabled, loaded, filter.value, library]);
    if (listKey === lastListKey) return;
    lastListKey = listKey;
    const visible = items.filter((i) => filter.value === 'all' || i.status === filter.value);
    list.innerHTML = visible.length
      ? [...visible]
          .reverse()
          .map(
            (idea) =>
              `<article class="skill-idea"><header><strong>${escapeHTML(idea.title)}</strong><span data-status="${Object.hasOwn(labels, idea.status) ? idea.status : 'pending'}">${labels[idea.status] || labels.pending}</span></header><small>提出者：${escapeHTML(idea.author)}</small><p>${escapeHTML(idea.effect)}</p>${
                host
                  ? `<label>房主审核 <select data-review="${escapeHTML(idea.id)}" ${pending || !enabled ? 'disabled' : ''}>${Object.entries(
                      labels,
                    )
                      .map(
                        ([value, text]) =>
                          `<option value="${value}" ${idea.status === value ? 'selected' : ''}>${text}</option>`,
                      )
                      .join('')}</select></label>`
                  : ''
              }</article>`,
          )
          .join('')
      : `<p class="idea-empty">${loaded ? (items.length ? '暂无符合筛选条件的创意。' : library ? '还没有收藏。加入好友房间，打开技能创意箱即可收藏本房间的创意。' : '还没有创意，来提交第一张吧。') : '正在获取房间创意…'}</p>`;
  }
  function update() {
    if (library) {
      if (dialog.open) draw();
      return;
    }
    const context = getContext();
    if (context.room?.code !== code) {
      code = context.room?.code ?? null;
      items = [];
      loaded = false;
      submission = null;
      loadSerial++;
      form.reset();
      status.textContent = '';
      if (dialog.open) dialog.close();
    }
    if (dialog.open) draw();
  }
  function receive(data) {
    if (data.code !== getContext().room?.code) return;
    remember(data);
    if (library) {
      if (data.archiveId === selected?.archiveId) {
        items = data.items || [];
        if (dialog.open) draw();
      }
      return;
    }
    code = data.code;
    items = data.items || [];
    loaded = true;
    if (dialog.open) draw();
  }
  async function reload() {
    const serial = ++loadSerial,
      current = code,
      archived = library;
    try {
      const data = await request(
        archived ? 'idea-archive' : 'idea-list',
        archived ? { archiveId: selected.archiveId, token: selected.token } : {},
      );
      if (serial !== loadSerial || code !== current || archived !== library) return;
      if (archived) {
        items = data.items || [];
        archiveHost = !!data.canReview;
        loaded = true;
        draw();
      } else receive(data);
    } catch (e) {
      if (serial === loadSerial) status.textContent = e.message;
    }
  }
  async function show() {
    library = false;
    selected = null;
    update();
    if (!code) return;
    if (!dialog.open) dialog.showModal();
    draw();
    await reload();
  }
  async function showLibrary() {
    library = true;
    selected = null;
    const serial = ++loadSerial;
    archiveSelect.replaceChildren();
    items = [];
    loaded = true;
    archiveHost = false;
    status.textContent = '';
    if (!dialog.open) dialog.showModal();
    draw();
    try {
      const remembered = JSON.parse(localStorage.getItem(ACCESS) || '[]'),
        tokens = Array.isArray(remembered)
          ? remembered.filter((t) => typeof t === 'string' && /^[a-f0-9]{48}$/.test(t))
          : [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key?.startsWith('flight-seat-')) continue;
        try {
          const seat = JSON.parse(localStorage.getItem(key));
          if (/^[a-f0-9]{48}$/.test(seat?.token)) if (!tokens.includes(seat.token)) tokens.push(seat.token);
        } catch {}
      }
      const all = readArchives();
      for (let i = 0; i < tokens.length; i += 100) {
        const result = await request('idea-archives', { tokens: tokens.slice(i, i + 100) });
        for (const row of result.archives)
          if (!all.some((old) => old.archiveId === row.archiveId)) all.push(row);
      }
      localStorage.setItem(ARCHIVES, JSON.stringify(all));
    } catch (e) {
      status.textContent = e.message;
    }
    if (serial !== loadSerial || !dialog.open) return;
    const rows = readArchives();
    archiveSelect.replaceChildren(
      ...rows.map((row) => {
        const option = document.createElement('option');
        option.value = row.archiveId;
        option.textContent = row.personal ? '个人创意收藏' : `房间 ${row.code} 的创意`;
        return option;
      }),
    );
    selected = rows[0] || null;
    code = selected?.code || null;
    draw();
    if (selected) await reload();
  }
  archiveSelect.onchange = async () => {
    selected = readArchives().find((r) => r.archiveId === archiveSelect.value);
    code = selected?.code || null;
    items = [];
    loaded = false;
    archiveHost = false;
    status.textContent = '';
    draw();
    if (selected) await reload();
  };
  form.addEventListener('input', () => (submission = null));
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (pending || library) return;
    const current = code;
    const payload = { title: title.value.trim(), effect: effect.value.trim() };
    if (!payload.title || !payload.effect) {
      status.textContent = '请填写卡牌名称和效果。';
      return;
    }
    submission ??= crypto.randomUUID();
    pending = true;
    draw();
    status.textContent = '正在提交…';
    try {
      await request('idea-submit', { ...payload, requestId: submission });
      if (library || current !== code) return;
      form.reset();
      submission = null;
      status.textContent = '已提交，等待房主筛选。';
    } catch (e) {
      if (current === code) status.textContent = e.message;
    } finally {
      pending = false;
      draw();
    }
  };
  list.onchange = async (event) => {
    const select = event.target;
    if (!select.matches('[data-review]') || pending) return;
    const current = code;
    pending = true;
    draw();
    try {
      await request(library ? 'idea-archive-review' : 'idea-review', {
        id: select.dataset.review,
        status: select.value,
        ...(library ? { archiveId: selected.archiveId, token: selected.token } : {}),
      });
      if (current === code) {
        status.textContent = '审核结果已同步给房间成员。';
        await reload();
      }
    } catch (e) {
      if (current === code) status.textContent = e.message;
    } finally {
      pending = false;
      draw();
    }
  };
  dialog.querySelector('#ideas-export').onclick = () => {
    const text =
      `飞行棋技能创意 · 房间 ${code}\n采纳仅代表候选，不代表已加入游戏。\n\n` +
      items
        .map((i) => `【${labels[i.status] || labels.pending}】${i.title}\n提出者：${i.author}\n${i.effect}`)
        .join('\n\n');
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' })),
      a = document.createElement('a');
    a.href = url;
    a.download = `飞行棋技能创意-${code}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return {
    show,
    update,
    receive,
    refresh() {
      update();
      if (dialog.open && (!library || selected)) void reload();
    },
  };
}
