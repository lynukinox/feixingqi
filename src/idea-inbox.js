import { escapeHTML as esc } from './dom.js';
import './idea-inbox.css';
const labels = { pending: '待审核', accepted: '已采纳', implemented: '已实现', declined: '不采用' };
export function mountIdeaInbox(request) {
  const dialog = document.createElement('dialog');
  dialog.id = 'idea-inbox-dialog';
  dialog.innerHTML = `<button class="close" aria-label="关闭">×</button><div class="eyebrow">IDEAS FOR OUR GAME</div><h2>给游戏提创意</h2><p>提交后发送给游戏管理员。昵称和内容仅你与管理员可见；采纳不代表立即加入游戏。</p>
 <form id="inbox-submit"><label>你的昵称<input name="name" maxlength="12" required autocomplete="nickname"></label><label>卡牌名称<input name="title" maxlength="24" required></label><label>技能效果<textarea name="effect" maxlength="500" rows="3" required placeholder="对谁使用？有什么效果？持续多久？"></textarea></label><button class="primary-button">发送给管理员</button></form>
 <details><summary>管理员收件箱</summary><form id="inbox-login"><label>管理密钥<input name="key" type="password" required autocomplete="off"></label><button class="secondary-button">进入审核</button></form><button id="inbox-logout" hidden>退出管理</button></details>
 <p class="inbox-status" role="status"></p><h3 id="inbox-heading">我的投稿</h3><div class="inbox-tools"><select aria-label="筛选投稿状态" id="inbox-filter"><option value="all">全部状态</option>${Object.entries(
   labels,
 )
   .map(([v, t]) => `<option value="${v}">${t}</option>`)
   .join(
     '',
   )}</select><button id="inbox-refresh">刷新</button></div><div id="inbox-items"></div><div class="inbox-tools"><button id="inbox-prev">上一页</button><span id="inbox-page"></span><button id="inbox-next">下一页</button></div><p class="idea-note">保留此浏览器的数据，可以回来查看审核进度。原有个人收藏不会自动发送给管理员。</p>`;
  document.body.append(dialog);
  const $ = (s) => dialog.querySelector(s),
    form = $('#inbox-submit'),
    login = $('#inbox-login'),
    message = $('.inbox-status');
  let key = null,
    token = null,
    page = 0,
    total = 0,
    items = [],
    busy = false,
    requestId = null;
  const credentials = () => (key ? { key } : { token });
  function identity() {
    let saved = localStorage.getItem('flight-inbox-token');
    if (!/^[a-f0-9]{48}$/.test(saved || '')) {
      saved = Array.from(crypto.getRandomValues(new Uint8Array(24)), (v) =>
        v.toString(16).padStart(2, '0'),
      ).join('');
      localStorage.setItem('flight-inbox-token', saved);
    }
    return saved;
  }
  function draw() {
    $('#inbox-heading').textContent = key ? '所有玩家的投稿' : '我的投稿';
    login.hidden = !!key;
    $('#inbox-logout').hidden = !key;
    $('#inbox-items').innerHTML = items.length
      ? items
          .map(
            (i) =>
              `<article class="skill-idea"><header><strong>${esc(i.title)}</strong><span>${labels[i.status] || labels.pending}</span></header><small>${esc(i.author)} · ${new Date(i.createdAt).toLocaleDateString()}</small><p>${esc(i.effect)}</p>${
                key
                  ? `<label>审核状态<select data-id="${esc(i.id)}">${Object.entries(labels)
                      .map(
                        ([v, t]) => `<option value="${v}" ${v === i.status ? 'selected' : ''}>${t}</option>`,
                      )
                      .join('')}</select></label>`
                  : ''
              }</article>`,
          )
          .join('')
      : '<p class="idea-empty">暂无符合条件的投稿。</p>';
  }
  function updateControls() {
    dialog.querySelectorAll('button,input,textarea,select').forEach((e) => {
      e.disabled = busy;
    });
    $('#inbox-prev').disabled = busy || page === 0;
    $('#inbox-next').disabled = busy || (page + 1) * 30 >= total;
    $('#inbox-page').textContent = `${page + 1} / ${Math.max(1, Math.ceil(total / 30))} 页 · ${total} 条`;
  }
  async function reload() {
    const data = await request('inbox-list', { ...credentials(), page, status: $('#inbox-filter').value });
    items = data.items;
    total = data.total;
  }
  async function run(action) {
    if (busy) return;
    busy = true;
    message.textContent = '处理中…';
    updateControls();
    try {
      await action();
      message.textContent = '已更新';
    } catch (e) {
      message.textContent = e.message;
    } finally {
      busy = false;
      draw();
      updateControls();
    }
  }
  form.addEventListener('input', () => (requestId = null));
  form.onsubmit = (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    requestId ??= crypto.randomUUID();
    void run(async () => {
      await request('inbox-submit', { ...data, token, requestId });
      form.elements.title.value = '';
      form.elements.effect.value = '';
      requestId = null;
      page = 0;
      $('#inbox-filter').value = 'all';
      await reload();
    });
  };
  login.onsubmit = (e) => {
    e.preventDefault();
    const candidate = login.elements.key.value;
    void run(async () => {
      const data = await request('inbox-list', { key: candidate, status: $('#inbox-filter').value, page: 0 });
      key = candidate;
      login.reset();
      page = 0;
      items = data.items;
      total = data.total;
    });
  };
  $('#inbox-logout').onclick = () => {
    key = null;
    items = [];
    total = 0;
    page = 0;
    draw();
    void run(reload);
  };
  $('#inbox-refresh').onclick = () => void run(reload);
  $('#inbox-filter').onchange = () => {
    page = 0;
    void run(reload);
  };
  $('#inbox-prev').onclick = () => {
    page--;
    void run(reload);
  };
  $('#inbox-next').onclick = () => {
    page++;
    void run(reload);
  };
  $('#inbox-items').onchange = (e) => {
    const id = e.target.dataset.id,
      status = e.target.value;
    if (id)
      void run(async () => {
        await request('inbox-review', { key, id, status });
        await reload();
      });
  };
  $('.close').onclick = () => dialog.close();
  dialog.addEventListener('cancel', (e) => {
    if (busy) e.preventDefault();
  });
  dialog.addEventListener('close', () => {
    key = null;
    login.reset();
    items = [];
    total = 0;
    $('#inbox-items').replaceChildren();
  });
  return {
    show() {
      if (busy) return;
      try {
        token = identity();
      } catch {
        message.textContent = '浏览器无法保存投稿凭据，请允许本地存储后再试。';
        dialog.showModal();
        form.querySelector('button').disabled = true;
        return;
      }
      page = 0;
      key = null;
      items = [];
      total = 0;
      draw();
      dialog.showModal();
      void run(reload);
    },
  };
}
