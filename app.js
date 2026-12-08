/* =========================================================
 * 生活助手 · 单页应用逻辑
 * 纯前端、零依赖，数据保存在浏览器 localStorage
 * ========================================================= */
'use strict';

/* ---------------- 常量 ---------------- */
const STORAGE_KEY = 'life-assistant-v1';
const APP_VERSION = '1.0.0';
const PRIORITIES = {
  high: { label: '高', chip: 'red' },
  mid:  { label: '中', chip: 'orange' },
  low:  { label: '低', chip: 'green' }
};
const EXPENSE_STATUS = {
  pending:  { label: '待报销', chip: 'gray' },
  progress: { label: '进行中', chip: 'blue' },
  done:     { label: '已报销', chip: 'green' }
};
const TAB_TITLES = {
  todo: '待办事项',
  puzzle: '生活困惑',
  expense: '报销记录',
  trip: '出差日历'
};

/* ---------------- 数据层 ---------------- */
function defaultData() {
  return {
    version: 1,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    todos: [],
    puzzles: [],
    expenses: [],
    projects: []
  };
}

let db = loadData();

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultData();
    const d = JSON.parse(raw);
    const base = defaultData();
    if (!d || typeof d !== 'object') return base;
    return {
      ...base,
      ...d,
      todos: Array.isArray(d.todos) ? d.todos : [],
      puzzles: Array.isArray(d.puzzles) ? d.puzzles : [],
      expenses: Array.isArray(d.expenses) ? d.expenses : [],
      projects: Array.isArray(d.projects) ? d.projects : []
    };
  } catch (err) {
    console.error('读取本地数据失败：', err);
    return defaultData();
  }
}

function saveData() {
  db.updatedAt = Date.now();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch (err) {
    console.error('保存失败：', err);
    toast('保存失败：手机存储空间不足');
  }
}

/* ---------------- 工具函数 ---------------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function esc(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function pad2(n) { return String(n).padStart(2, '0'); }

function ymd(date) {
  return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
}

function today() { return ymd(new Date()); }

function parseYMD(s) {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt;
}

function addDays(s, n) {
  const dt = parseYMD(s);
  if (!dt) return s;
  dt.setDate(dt.getDate() + n);
  return ymd(dt);
}

function diffDays(fromYMD, toYMD) {
  const a = parseYMD(fromYMD), b = parseYMD(toYMD);
  if (!a || !b) return 0;
  return Math.round((b - a) / 86400000);
}

function isWeekend(s) {
  const dt = parseYMD(s);
  if (!dt) return false;
  const w = dt.getDay();
  return w === 0 || w === 6;
}

function fmtCN(s) {
  if (!s) return '';
  const [y, m, d] = s.split('-').map(Number);
  return `${y}年${m}月${d}日`;
}

function fmtShort(s) {
  if (!s) return '';
  const [, m, d] = s.split('-').map(Number);
  return `${m}月${d}日`;
}

function money(n) {
  const v = Number(n) || 0;
  return v.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function sumAmount(list) {
  return list.reduce((s, x) => s + (Number(x.amount) || 0), 0);
}

function timeAgo(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/* ---------------- 全局 UI 状态 ---------------- */
const ui = {
  tab: 'todo',
  todoTab: 'active',
  puzzleTab: 'active',
  expenseTab: 'active',
  query: '',
  cal: { y: new Date().getFullYear(), m: new Date().getMonth() },
  calSel: null,
  showAllProjects: false
};

/* ---------------- 提示 / 滚动 ---------------- */
let toastTimer = null;
function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1900);
}

function refresh() {
  const main = document.getElementById('main');
  const y = main ? main.scrollTop : 0;
  render();
  if (main) main.scrollTop = y;
}

/* ---------------- 弹窗 ---------------- */
function openModal(html) {
  const root = document.getElementById('modal-root');
  root.innerHTML = `<div class="modal-mask"><div class="modal">${html}</div></div>`;
  const mask = root.querySelector('.modal-mask');
  mask.addEventListener('click', (e) => { if (e.target === mask) closeModal(); });
  return root.querySelector('.modal');
}
function closeModal() {
  document.getElementById('modal-root').innerHTML = '';
}

function showConfirm(opts, onOk) {
  const m = openModal(`
    <h2>${esc(opts.title)}</h2>
    <p style="color:var(--text-2);line-height:1.7;font-size:14px;margin:0 0 6px;white-space:pre-wrap">${esc(opts.text || '')}</p>
    <div class="modal-actions">
      <button class="btn ghost" id="cf-cancel">取消</button>
      <button class="btn ${opts.danger ? 'danger' : ''}" id="cf-ok">${esc(opts.okText || '确定')}</button>
    </div>`);
  m.querySelector('#cf-cancel').onclick = closeModal;
  m.querySelector('#cf-ok').onclick = () => { closeModal(); onOk(); };
}

/* ---------------- 渲染入口 ---------------- */
function render() {
  const titleEl = document.getElementById('page-title');
  if (titleEl) titleEl.textContent = TAB_TITLES[ui.tab] || '生活助手';
  $$('#tabbar button').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === ui.tab);
  });
  const main = document.getElementById('main');
  if (ui.tab === 'todo') renderTodo(main);
  else if (ui.tab === 'puzzle') renderPuzzle(main);
  else if (ui.tab === 'expense') renderExpense(main);
  else renderTrip(main);
}

/* =========================================================
 * 一、待办
 * ========================================================= */
function isOverdueTodo(t) {
  return !t.done && t.due && diffDays(today(), t.due) < 0;
}

function dueInfo(t) {
  if (!t.due) return { cls: '', text: '无截止日期' };
  const d = diffDays(today(), t.due);
  if (t.done) return { cls: '', text: '截止 ' + t.due };
  if (d < 0) return { cls: 'overdue', text: `${t.due} · 已逾期 ${-d} 天` };
  if (d === 0) return { cls: 'soon', text: `${t.due} · 今天到期` };
  if (d <= 3) return { cls: 'soon', text: `${t.due} · ${d} 天后到期` };
  return { cls: '', text: t.due };
}

function renderTodo(root) {
  const active = db.todos.filter((t) => !t.done);
  const done = db.todos.filter((t) => t.done);
  const overdue = active.filter(isOverdueTodo).length;

  root.innerHTML = `
    <div class="summary-bar">
      <div class="cell"><div class="k">进行中</div><div class="v">${active.length}</div></div>
      <div class="cell"><div class="k">已逾期</div><div class="v" style="${overdue ? 'color:var(--danger)' : ''}">${overdue}</div></div>
      <div class="cell"><div class="k">已完成</div><div class="v">${done.length}</div></div>
    </div>
    <div class="search">
      <span class="ico">🔍</span>
      <input id="q-input" type="text" placeholder="搜索待办事项…" value="${esc(ui.query)}">
    </div>
    <div class="segmented">
      <button data-seg="active" class="${ui.todoTab === 'active' ? 'active' : ''}">进行中</button>
      <button data-seg="done" class="${ui.todoTab === 'done' ? 'active' : ''}">已完成总表</button>
    </div>
    <div id="list-area"></div>
    <button class="fab" data-action="new-todo" aria-label="新建待办">+</button>
  `;
  fillTodoList();
  bindSearch(root, () => fillTodoList());
  root.querySelector('.segmented').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-seg]');
    if (!b) return;
    ui.todoTab = b.dataset.seg;
    renderTodo(root);
  });
}

function fillTodoList() {
  const area = document.getElementById('list-area');
  if (!area) return;
  const q = ui.query.trim().toLowerCase();
  const match = (t) => !q || (t.title + ' ' + (t.note || '')).toLowerCase().includes(q);

  if (ui.todoTab === 'active') {
    const list = db.todos.filter((t) => !t.done && match(t));
    list.sort((a, b) => {
      const pa = { high: 0, mid: 1, low: 2 }[a.priority] ?? 1;
      const pb = { high: 0, mid: 1, low: 2 }[b.priority] ?? 1;
      if (pa !== pb) return pa - pb;
      if (a.due && b.due) return a.due.localeCompare(b.due);
      if (a.due) return -1;
      if (b.due) return 1;
      return b.createdAt - a.createdAt;
    });
    area.innerHTML = list.length ? list.map(todoCard).join('') : emptyState('🗒️', q ? '没有匹配的待办' : '还没有待办事项\n点右下角 + 添加第一件');
  } else {
    const list = db.todos.filter((t) => t.done && match(t));
    list.sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
    area.innerHTML = list.length
      ? `<div class="section-title">按完成时间倒序 <span class="count">共 ${list.length} 件</span></div>` + list.map(todoCard).join('')
      : emptyState('📚', q ? '没有匹配的记录' : '还没有已完成的待办');
  }
}

function todoCard(t) {
  const p = PRIORITIES[t.priority] || PRIORITIES.mid;
  const di = dueInfo(t);
  return `
    <div class="card todo p-${t.priority || 'mid'} ${t.done ? 'done' : ''}" data-id="${t.id}">
      <button class="check ${t.done ? 'on' : ''}" data-action="toggle-todo" data-id="${t.id}" aria-label="${t.done ? '恢复' : '完成'}">✓</button>
      <div class="todo-body" data-action="edit-todo" data-id="${t.id}">
        <div class="todo-title">${esc(t.title)}</div>
        <div class="todo-meta">
          <span class="chip ${p.chip}">${p.label}优先级</span>
          <span class="due ${di.cls}">${di.cls === 'overdue' ? '⏰ ' : '📅 '}${esc(di.text)}</span>
        </div>
        ${t.note ? `<div class="todo-note">${esc(t.note)}</div>` : ''}
        ${t.done && t.doneNote ? `<div class="todo-note">✔ 完成情况：${esc(t.doneNote)}</div>` : ''}
        ${t.done ? `<div class="todo-meta"><span>完成于 ${timeAgo(t.doneAt)}</span></div>` : ''}
      </div>
    </div>`;
}

function emptyState(icon, text) {
  return `<div class="empty"><span class="big">${icon}</span>${esc(text).replace(/\n/g, '<br>')}</div>`;
}

function newTodo() { editTodo(null); }

function editTodo(id) {
  const t = id ? db.todos.find((x) => x.id === id) : null;
  const cur = t || { title: '', priority: 'mid', due: '', note: '' };
  let prio = cur.priority || 'mid';

  const m = openModal(`
    <h2>${t ? '编辑待办' : '新建待办'}</h2>
    <div class="field">
      <label>事项</label>
      <input type="text" id="f-title" placeholder="要做什么？" value="${esc(cur.title)}">
    </div>
    <div class="field">
      <label>优先级</label>
      <div class="prio-picker" id="f-prio">
        <button data-p="high" class="${prio === 'high' ? 'on' : ''}"><i style="background:var(--high)"></i>高</button>
        <button data-p="mid" class="${prio === 'mid' ? 'on' : ''}"><i style="background:var(--mid)"></i>中</button>
        <button data-p="low" class="${prio === 'low' ? 'on' : ''}"><i style="background:var(--low)"></i>低</button>
      </div>
    </div>
    <div class="field">
      <label>截止日期</label>
      <input type="date" id="f-due" value="${cur.due || ''}">
      <div class="hint">可以不填，表示没有明确期限</div>
    </div>
    <div class="field">
      <label>备注</label>
      <textarea id="f-note" placeholder="补充说明（可选）">${esc(cur.note || '')}</textarea>
    </div>
    <div class="modal-actions">
      ${t ? '<button class="btn ghost" id="f-del">删除</button>' : ''}
      <button class="btn" id="f-save">保存</button>
    </div>
  `);

  m.querySelector('#f-prio').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-p]');
    if (!b) return;
    prio = b.dataset.p;
    $$('#f-prio button', m).forEach((x) => x.classList.toggle('on', x === b));
  });

  m.querySelector('#f-save').onclick = () => {
    const title = m.querySelector('#f-title').value.trim();
    if (!title) { toast('请填写事项内容'); m.querySelector('#f-title').focus(); return; }
    const due = m.querySelector('#f-due').value || '';
    const note = m.querySelector('#f-note').value.trim();
    if (t) {
      Object.assign(t, { title, priority: prio, due, note });
    } else {
      db.todos.push({
        id: uid(), title, priority: prio, due, note,
        done: false, doneAt: null, doneNote: '', createdAt: Date.now()
      });
    }
    saveData();
    closeModal();
    refresh();
    toast(t ? '已保存' : '已添加待办');
  };

  const del = m.querySelector('#f-del');
  if (del) {
    del.onclick = () => {
      showConfirm({
        title: '删除待办',
        text: `确定删除「${t.title}」吗？删除后无法恢复。`,
        okText: '删除',
        danger: true
      }, () => {
        db.todos = db.todos.filter((x) => x.id !== t.id);
        saveData(); refresh(); toast('已删除');
      });
    };
  }
}

function toggleTodo(id) {
  const t = db.todos.find((x) => x.id === id);
  if (!t) return;
  if (t.done) {
    t.done = false;
    t.doneAt = null;
    t.doneNote = '';
    saveData(); refresh(); toast('已恢复到进行中');
    return;
  }
  const m = openModal(`
    <h2>完成待办</h2>
    <p style="color:var(--text-2);font-size:14px;line-height:1.6;margin:0 0 14px">「${esc(t.title)}」</p>
    <div class="field">
      <label>完成情况（可选）</label>
      <textarea id="f-done-note" placeholder="例如：已完成，结果如何…"></textarea>
    </div>
    <div class="modal-actions">
      <button class="btn ghost" id="f-cancel">取消</button>
      <button class="btn" id="f-ok">确认完成</button>
    </div>
  `);
  m.querySelector('#f-cancel').onclick = closeModal;
  m.querySelector('#f-ok').onclick = () => {
    t.done = true;
    t.doneAt = Date.now();
    t.doneNote = m.querySelector('#f-done-note').value.trim();
    saveData(); closeModal(); refresh(); toast('已完成，已移入总表');
  };
}

/* =========================================================
 * 二、困惑
 * ========================================================= */
function renderPuzzle(root) {
  const open = db.puzzles.filter((p) => !p.solved);
  const solved = db.puzzles.filter((p) => p.solved);

  root.innerHTML = `
    <div class="summary-bar">
      <div class="cell"><div class="k">待解决</div><div class="v">${open.length}</div></div>
      <div class="cell"><div class="k">已解决</div><div class="v">${solved.length}</div></div>
    </div>
    <div class="search">
      <span class="ico">🔍</span>
      <input id="q-input" type="text" placeholder="搜索困惑与解答…" value="${esc(ui.query)}">
    </div>
    <div class="segmented">
      <button data-seg="active" class="${ui.puzzleTab === 'active' ? 'active' : ''}">待解决</button>
      <button data-seg="done" class="${ui.puzzleTab === 'done' ? 'active' : ''}">已解决总表</button>
    </div>
    <div id="list-area"></div>
    <button class="fab" data-action="new-puzzle" aria-label="记录困惑">+</button>
  `;
  fillPuzzleList();
  bindSearch(root, () => fillPuzzleList());
  root.querySelector('.segmented').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-seg]');
    if (!b) return;
    ui.puzzleTab = b.dataset.seg;
    renderPuzzle(root);
  });
}

function fillPuzzleList() {
  const area = document.getElementById('list-area');
  if (!area) return;
  const q = ui.query.trim().toLowerCase();
  const match = (p) => {
    if (!q) return true;
    const text = [p.question, ...(p.answers || []).map((a) => a.text)].join(' ').toLowerCase();
    return text.includes(q);
  };

  if (ui.puzzleTab === 'active') {
    const list = db.puzzles.filter((p) => !p.solved && match(p))
      .sort((a, b) => b.createdAt - a.createdAt);
    area.innerHTML = list.length ? list.map(puzzleCard).join('')
      : emptyState('💡', q ? '没有匹配的困惑' : '还没有困惑\n点右下角 + 记下第一个问题');
  } else {
    const list = db.puzzles.filter((p) => p.solved && match(p))
      .sort((a, b) => (b.solvedAt || 0) - (a.solvedAt || 0));
    area.innerHTML = list.length
      ? `<div class="section-title">按解决时间倒序 <span class="count">共 ${list.length} 条</span></div>` + list.map(puzzleCard).join('')
      : emptyState('📚', q ? '没有匹配的记录' : '还没有已解决的困惑');
  }
}

function puzzleCard(p) {
  const answers = (p.answers || []).map((a) => `
    <div class="answer">${esc(a.text)}<span class="at">${timeAgo(a.at)}</span></div>`).join('');
  return `
    <div class="card" data-id="${p.id}">
      <div class="q-label">困惑</div>
      <div class="q-question">${esc(p.question)}</div>
      <div class="q-answers">
        ${answers || '<div class="answer placeholder">还没有写解答，想清楚后可以补充</div>'}
      </div>
      <div class="row-actions">
        <button class="btn ghost small" data-action="add-answer" data-id="${p.id}">✏️ 写解答</button>
        ${p.solved
          ? `<button class="btn ghost small" data-action="unsolve-puzzle" data-id="${p.id}">↩︎ 撤销解决</button>`
          : `<button class="btn small" data-action="solve-puzzle" data-id="${p.id}">✓ 标记已解决</button>`}
        <button class="btn ghost small" data-action="edit-puzzle" data-id="${p.id}">编辑</button>
        <button class="btn ghost small" data-action="del-puzzle" data-id="${p.id}">删除</button>
      </div>
      ${p.solved ? `<div class="todo-meta" style="margin-top:8px"><span class="chip green">已解决 · ${timeAgo(p.solvedAt)}</span></div>` : ''}
    </div>`;
}

function editPuzzle(id) {
  const p = id ? db.puzzles.find((x) => x.id === id) : null;
  const m = openModal(`
    <h2>${p ? '编辑困惑' : '记录一个困惑'}</h2>
    <div class="field">
      <label>困惑</label>
      <textarea id="f-q" placeholder="我现在困惑的是…" style="min-height:96px">${esc(p ? p.question : '')}</textarea>
    </div>
    ${p ? '' : `
    <div class="field">
      <label>初步解答（可选）</label>
      <textarea id="f-a" placeholder="现在已经有答案的话可以写在这里"></textarea>
    </div>`}
    <div class="modal-actions">
      <button class="btn" id="f-save">保存</button>
    </div>
  `);
  m.querySelector('#f-save').onclick = () => {
    const q = m.querySelector('#f-q').value.trim();
    if (!q) { toast('请填写困惑内容'); return; }
    if (p) {
      p.question = q;
    } else {
      const a = m.querySelector('#f-a') ? m.querySelector('#f-a').value.trim() : '';
      const answers = a ? [{ id: uid(), text: a, at: Date.now() }] : [];
      db.puzzles.push({ id: uid(), question: q, answers, solved: false, solvedAt: null, createdAt: Date.now() });
    }
    saveData(); closeModal(); refresh(); toast(p ? '已保存' : '已记录困惑');
  };
}

function addAnswer(id) {
  const p = db.puzzles.find((x) => x.id === id);
  if (!p) return;
  const m = openModal(`
    <h2>补充解答</h2>
    <p style="color:var(--text-2);font-size:14px;line-height:1.6;margin:0 0 12px">困惑：${esc(p.question)}</p>
    <div class="field">
      <label>这次的解答</label>
      <textarea id="f-a" placeholder="可以分多次补充，逐步想通…" style="min-height:110px"></textarea>
    </div>
    <div class="modal-actions">
      <button class="btn" id="f-save">保存解答</button>
    </div>
  `);
  m.querySelector('#f-save').onclick = () => {
    const text = m.querySelector('#f-a').value.trim();
    if (!text) { toast('请填写解答'); return; }
    p.answers = p.answers || [];
    p.answers.push({ id: uid(), text, at: Date.now() });
    saveData(); closeModal(); refresh(); toast('已补充解答');
  };
}

function solvePuzzle(id) {
  const p = db.puzzles.find((x) => x.id === id);
  if (!p) return;
  if (!(p.answers || []).length) {
    showConfirm({
      title: '还没有解答',
      text: '这条困惑还空着解答，确定直接标记为已解决吗？',
      okText: '仍然标记'
    }, () => {
      p.solved = true; p.solvedAt = Date.now();
      saveData(); refresh(); toast('已移入已解决总表');
    });
    return;
  }
  p.solved = true;
  p.solvedAt = Date.now();
  saveData(); refresh(); toast('已移入已解决总表');
}

function unsolvePuzzle(id) {
  const p = db.puzzles.find((x) => x.id === id);
  if (!p) return;
  p.solved = false;
  p.solvedAt = null;
  saveData(); refresh(); toast('已回到待解决');
}

function delPuzzle(id) {
  const p = db.puzzles.find((x) => x.id === id);
  if (!p) return;
  showConfirm({
    title: '删除困惑',
    text: `确定删除「${p.question}」及其全部解答吗？删除后无法恢复。`,
    okText: '删除', danger: true
  }, () => {
    db.puzzles = db.puzzles.filter((x) => x.id !== id);
    saveData(); refresh(); toast('已删除');
  });
}

/* =========================================================
 * 三、报销
 * ========================================================= */
function renderExpense(root) {
  const pending = db.expenses.filter((e) => e.status === 'pending');
  const progress = db.expenses.filter((e) => e.status === 'progress');
  const done = db.expenses.filter((e) => e.status === 'done');

  root.innerHTML = `
    <div class="summary-bar">
      <div class="cell"><div class="k">待报销</div><div class="v">¥${money(sumAmount(pending))}</div></div>
      <div class="cell"><div class="k">进行中</div><div class="v">¥${money(sumAmount(progress))}</div></div>
      <div class="cell"><div class="k">已报销</div><div class="v" style="color:var(--ok)">¥${money(sumAmount(done))}</div></div>
    </div>
    <div class="search">
      <span class="ico">🔍</span>
      <input id="q-input" type="text" placeholder="搜索报销事由…" value="${esc(ui.query)}">
    </div>
    <div class="segmented">
      <button data-seg="active" class="${ui.expenseTab === 'active' ? 'active' : ''}">进行中 (${pending.length + progress.length})</button>
      <button data-seg="done" class="${ui.expenseTab === 'done' ? 'active' : ''}">已报销总表</button>
    </div>
    <div id="list-area"></div>
    <button class="fab" data-action="new-expense" aria-label="记一笔报销">+</button>
  `;
  fillExpenseList();
  bindSearch(root, () => fillExpenseList());
  root.querySelector('.segmented').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-seg]');
    if (!b) return;
    ui.expenseTab = b.dataset.seg;
    renderExpense(root);
  });
}

function fillExpenseList() {
  const area = document.getElementById('list-area');
  if (!area) return;
  const q = ui.query.trim().toLowerCase();
  const match = (e) => !q || ((e.title || '') + ' ' + (e.note || '')).toLowerCase().includes(q);

  if (ui.expenseTab === 'active') {
    const list = db.expenses
      .filter((e) => e.status !== 'done' && match(e))
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    area.innerHTML = list.length ? list.map(expenseCard).join('')
      : emptyState('🧾', q ? '没有匹配的报销' : '还没有报销记录\n点右下角 + 记一笔');
  } else {
    const list = db.expenses
      .filter((e) => e.status === 'done' && match(e))
      .sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
    if (!list.length) {
      area.innerHTML = emptyState('📚', q ? '没有匹配的记录' : '还没有已报销的记录');
      return;
    }
    // 按月份分组
    const groups = new Map();
    list.forEach((e) => {
      const key = (e.date || timeAgo(e.doneAt)).slice(0, 7);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(e);
    });
    let html = '';
    groups.forEach((items, key) => {
      const [y, mo] = key.split('-');
      html += `<div class="section-title">${y}年${Number(mo)}月 <span class="count">${items.length} 笔 · 合计 ¥${money(sumAmount(items))}</span></div>`;
      html += items.map(expenseCard).join('');
    });
    area.innerHTML = html;
  }
}

function expenseCard(e) {
  const st = EXPENSE_STATUS[e.status] || EXPENSE_STATUS.pending;
  return `
    <div class="card expense" data-id="${e.id}">
      <div class="left">
        <div class="amount"><small>¥</small>${money(e.amount)}</div>
        <div class="title">${esc(e.title || '（未填写事由）')}</div>
        <div class="sub">
          <span class="chip ${st.chip}">${st.label}</span>
          ${e.date ? `<span>📅 ${esc(e.date)}</span>` : ''}
          ${e.note ? `<span>📝 ${esc(e.note)}</span>` : ''}
        </div>
        <div class="row-actions">
          ${e.status === 'pending' ? `<button class="btn ghost small" data-action="expense-progress" data-id="${e.id}">开始报销</button>` : ''}
          ${e.status === 'progress' ? `<button class="btn small" data-action="expense-done" data-id="${e.id}">✓ 标记已报销</button>` : ''}
          ${e.status === 'done' ? `<button class="btn ghost small" data-action="expense-undo" data-id="${e.id}">↩︎ 撤销报销</button>` : ''}
          <button class="btn ghost small" data-action="edit-expense" data-id="${e.id}">编辑</button>
          <button class="btn ghost small" data-action="del-expense" data-id="${e.id}">删除</button>
        </div>
      </div>
    </div>`;
}

function editExpense(id) {
  const e = id ? db.expenses.find((x) => x.id === id) : null;
  const cur = e || { title: '', amount: '', status: 'pending', date: today(), note: '' };
  let status = cur.status || 'pending';

  const m = openModal(`
    <h2>${e ? '编辑报销' : '记一笔报销'}</h2>
    <div class="field">
      <label>报销事由</label>
      <input type="text" id="f-title" placeholder="例如：11月上海出差住宿" value="${esc(cur.title || '')}">
    </div>
    <div class="field">
      <label>金额（元）</label>
      <input type="number" id="f-amount" inputmode="decimal" step="0.01" min="0" placeholder="0.00" value="${cur.amount === '' || cur.amount == null ? '' : cur.amount}">
    </div>
    <div class="field">
      <label>发生日期</label>
      <input type="date" id="f-date" value="${cur.date || today()}">
    </div>
    <div class="field">
      <label>报销进度</label>
      <div class="status-picker" id="f-status">
        <button data-s="pending" class="${status === 'pending' ? 'on' : ''}">待报销</button>
        <button data-s="progress" class="${status === 'progress' ? 'on' : ''}">进行中</button>
        <button data-s="done" class="${status === 'done' ? 'on' : ''}">已报销</button>
      </div>
    </div>
    <div class="field">
      <label>备注</label>
      <textarea id="f-note" placeholder="备注（可选）">${esc(cur.note || '')}</textarea>
    </div>
    <div class="modal-actions">
      <button class="btn" id="f-save">保存</button>
    </div>
  `);

  m.querySelector('#f-status').addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-s]');
    if (!b) return;
    status = b.dataset.s;
    $$('#f-status button', m).forEach((x) => x.classList.toggle('on', x === b));
  });

  m.querySelector('#f-save').onclick = () => {
    const title = m.querySelector('#f-title').value.trim();
    const raw = m.querySelector('#f-amount').value;
    const amount = Number(raw);
    if (!title) { toast('请填写报销事由'); return; }
    if (raw === '' || isNaN(amount) || amount < 0) { toast('请填写正确的金额'); return; }
    const date = m.querySelector('#f-date').value || today();
    const note = m.querySelector('#f-note').value.trim();
    const wasDone = e && e.status === 'done';
    if (e) {
      Object.assign(e, { title, amount, date, note, status });
      if (status === 'done' && !wasDone) e.doneAt = Date.now();
      if (status !== 'done') e.doneAt = null;
    } else {
      db.expenses.push({
        id: uid(), title, amount, date, note, status,
        doneAt: status === 'done' ? Date.now() : null,
        createdAt: Date.now()
      });
    }
    saveData(); closeModal(); refresh(); toast('已保存');
  };
}

function setExpenseStatus(id, status) {
  const e = db.expenses.find((x) => x.id === id);
  if (!e) return;
  e.status = status;
  e.doneAt = status === 'done' ? Date.now() : null;
  saveData(); refresh();
  toast(status === 'done' ? '已移入报销总表' : '已更新进度');
}

function delExpense(id) {
  const e = db.expenses.find((x) => x.id === id);
  if (!e) return;
  showConfirm({
    title: '删除报销',
    text: `确定删除「${e.title}」¥${money(e.amount)} 吗？删除后无法恢复。`,
    okText: '删除', danger: true
  }, () => {
    db.expenses = db.expenses.filter((x) => x.id !== id);
    saveData(); refresh(); toast('已删除');
  });
}

/* =========================================================
 * 四、出差
 * ========================================================= */
function expandAllTripDays() {
  const map = new Map();
  db.projects.forEach((p) => {
    (p.trips || []).forEach((t) => {
      const kind = t.kind === 'overtime' ? 'overtime' : 'trip';
      let cur = t.start;
      const end = t.end || t.start;
      let guard = 0;
      while (cur && cur <= end && guard++ < 1500) {
        // 同一天既出差又加班时，出差优先显示
        if (map.get(cur) !== 'trip') map.set(cur, kind);
        cur = addDays(cur, 1);
      }
    });
  });
  return map;
}

/** 统计某年内某类（trip / overtime）的天数 */
function yearDaysByKind(year, dayMap, kind) {
  let n = 0;
  dayMap.forEach((k, d) => { if (k === kind && d.slice(0, 4) === String(year)) n++; });
  return n;
}

/** 统计某年某月（month0 从 0 起）内某类的天数 */
function monthDaysByKind(year, month0, dayMap, kind) {
  const prefix = `${year}-${pad2(month0 + 1)}`;
  let n = 0;
  dayMap.forEach((k, d) => { if (k === kind && d.startsWith(prefix)) n++; });
  return n;
}

/** 某个项目各类型的原始天数（不去重，按段累加） */
function projectDayStats(p) {
  const out = { trip: 0, overtime: 0 };
  (p.trips || []).forEach((t) => {
    const n = Math.max(0, diffDays(t.start, t.end || t.start)) + 1;
    out[t.kind === 'overtime' ? 'overtime' : 'trip'] += n;
  });
  return out;
}

function renderTrip(root) {
  const dayMap = expandAllTripDays();
  const now = new Date();
  const thisYear = now.getFullYear();
  const yTrip = yearDaysByKind(thisYear, dayMap, 'trip');
  const yOt = yearDaysByKind(thisYear, dayMap, 'overtime');
  const mTrip = monthDaysByKind(thisYear, now.getMonth(), dayMap, 'trip');
  const mOt = monthDaysByKind(thisYear, now.getMonth(), dayMap, 'overtime');
  const monthCount = db.projects.filter((p) => projectOverlapsMonth(p, ui.cal.y, ui.cal.m)).length;
  const small = '<small style="font-size:12px;color:var(--text-2)"> 天</small>';

  root.innerHTML = `
    <div class="summary-bar trip-summary">
      <div class="cell"><div class="k">${thisYear} 年出差</div><div class="v" style="color:var(--trip-fg)">${yTrip}${small}</div></div>
      <div class="cell"><div class="k">${thisYear} 年加班</div><div class="v" style="color:var(--ot-fg)">${yOt}${small}</div></div>
      <div class="cell"><div class="k">本月出差</div><div class="v">${mTrip}${small}</div></div>
      <div class="cell"><div class="k">本月加班</div><div class="v">${mOt}${small}</div></div>
    </div>

    <div class="cal-head">
      <div class="m">${ui.cal.y} 年 ${ui.cal.m + 1} 月</div>
      <div class="cal-nav">
        <button data-action="cal-prev" aria-label="上个月">‹</button>
        <button data-action="cal-today" style="font-size:12px;width:auto;padding:0 10px">今天</button>
        <button data-action="cal-next" aria-label="下个月">›</button>
      </div>
    </div>
    <div id="cal-wrap"></div>
    <div id="cal-detail"></div>

    <div class="cal-legend">
      <span><i class="legend-trip"></i>工作日出差</span>
      <span><i class="legend-trip-weekend"></i>周末出差</span>
      <span><i class="legend-ot"></i>周末上班</span>
      <span><i class="legend-today"></i>今天</span>
    </div>

    <div class="all-toggle${ui.showAllProjects ? ' open' : ''}" id="all-toggle" data-action="toggle-all-projects" role="button" tabindex="0" aria-expanded="${ui.showAllProjects ? 'true' : 'false'}">
      <span>全部项目 <span class="count">共 ${db.projects.length} 个</span></span>
      <span class="chev">▸</span>
    </div>
    <div id="all-project-area"></div>

    <div class="section-title">${ui.cal.y} 年 ${ui.cal.m + 1} 月项目 <span class="count">共 ${monthCount} 个</span></div>
    <div id="project-area"></div>
    <button class="fab" data-action="new-project" aria-label="新建出差项目">+</button>
  `;

  fillCalendar(dayMap);
  fillCalendarDetail(dayMap);
  fillProjects();
}

/** 项目是否与某年某月有交集（有日期段跨到该月即算） */
function projectOverlapsMonth(p, year, month0) {
  const first = `${year}-${pad2(month0 + 1)}-01`;
  const lastDay = new Date(year, month0 + 1, 0).getDate();
  const last = `${year}-${pad2(month0 + 1)}-${pad2(lastDay)}`;
  return (p.trips || []).some((t) => {
    const te = t.end || t.start;
    return t.start <= last && te >= first;
  });
}

function fillCalendar(dayMap) {
  const wrap = document.getElementById('cal-wrap');
  if (!wrap) return;
  const { y, m } = ui.cal;
  const first = new Date(y, m, 1);
  const startWeekday = (first.getDay() + 6) % 7; // 周一 = 0
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const t = today();

  let html = '<div class="cal-grid">';
  ['一', '二', '三', '四', '五', '六', '日'].forEach((w) => { html += `<div class="wd">${w}</div>`; });
  for (let i = 0; i < startWeekday; i++) html += '<div class="cal-day blank"></div>';
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${y}-${pad2(m + 1)}-${pad2(d)}`;
    const kind = dayMap.get(ds);
    const wk = isWeekend(ds);
    const cls = ['cal-day'];
    if (wk) cls.push('weekend');
    if (kind === 'trip') cls.push('trip');
    else if (kind === 'overtime') cls.push('overtime');
    if (ds === t) cls.push('today');
    if (ui.calSel === ds) cls.push('sel');
    html += `<div class="${cls.join(' ')}" data-action="cal-day" data-date="${ds}">${d}</div>`;
  }
  html += '</div>';
  wrap.innerHTML = html;
}

function fillCalendarDetail(dayMap) {
  const box = document.getElementById('cal-detail');
  if (!box) return;
  if (!ui.calSel) { box.innerHTML = ''; return; }
  const ds = ui.calSel;
  const hits = [];
  db.projects.forEach((p) => {
    (p.trips || []).forEach((t) => {
      const end = t.end || t.start;
      if (ds >= t.start && ds <= end) {
        hits.push({ project: p.name, start: t.start, end, kind: t.kind === 'overtime' ? 'overtime' : 'trip' });
      }
    });
  });
  const kind = dayMap.get(ds);
  const tag = kind === 'trip' ? '<span class="chip green">出差</span>'
    : kind === 'overtime' ? '<span class="chip blue">加班</span>' : '';
  box.innerHTML = `
    <div class="card day-detail">
      <div class="section-title" style="margin-top:0">${fmtCN(ds)} ${isWeekend(ds) ? '<span class="chip orange">周末</span>' : ''} ${tag}</div>
      ${hits.length
        ? hits.map((h) => `<div style="font-size:14px;line-height:1.9">${h.kind === 'overtime' ? '💼' : '🧳'} ${esc(h.project)}<span style="color:var(--text-3);font-size:12px"> · ${h.kind === 'overtime' ? '加班' : '出差'} ${fmtShort(h.start)} ~ ${fmtShort(h.end)}</span></div>`).join('')
        : `<div style="color:var(--text-3);font-size:13.5px">这天没有${isWeekend(ds) ? '加班或出差' : '出差'}安排</div>`}
    </div>`;
}

function projectCardHtml(p) {
  const trips = (p.trips || []).slice().sort((a, b) => a.start.localeCompare(b.start));
  const st = projectDayStats(p);
  const chips = [
    st.trip ? `<span class="chip green">出差 ${st.trip} 天</span>` : '',
    st.overtime ? `<span class="chip blue">加班 ${st.overtime} 天</span>` : ''
  ].filter(Boolean).join(' ') || '<span class="chip gray">暂无记录</span>';
  return `
      <div class="card">
        <div class="trip-project">
          <div class="name">${esc(p.name)}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">${chips}</div>
        </div>
        <div style="margin-top:6px">
          ${trips.length
            ? trips.map((t) => {
              const isOt = t.kind === 'overtime';
              return `
              <div class="trip-range">
                <span class="chip ${isOt ? 'blue' : 'green'}" style="flex:none">${isOt ? '加班' : '出差'}</span>
                <span class="r">${fmtShort(t.start)} ~ ${fmtShort(t.end || t.start)}</span>
                <span class="days">${Math.max(0, diffDays(t.start, t.end || t.start)) + 1} 天</span>
                <button class="icon-btn" data-action="del-trip" data-id="${p.id}" data-trip="${t.id}" aria-label="删除日期段" style="font-size:15px">✕</button>
              </div>`;
            }).join('')
            : '<div style="color:var(--text-3);font-size:13px;padding:6px 2px">还没有日期记录</div>'}
        </div>
        <div class="row-actions">
          <button class="btn ghost small" data-action="add-trip" data-id="${p.id}">+ 添加日期段</button>
          <button class="btn ghost small" data-action="edit-project" data-id="${p.id}">改名</button>
          <button class="btn ghost small" data-action="del-project" data-id="${p.id}">删除</button>
        </div>
      </div>`;
}

/** 项目卡片：当月区只渲染与当前月有交集的项目，全部项目折叠区渲染全部 */
function fillProjects() {
  const area = document.getElementById('project-area');
  if (!area) return;
  const allArea = document.getElementById('all-project-area');
  if (!db.projects.length) {
    area.innerHTML = emptyState('🧳', '还没有出差项目\n点右下角 + 新建项目，再添加出差日期');
    if (allArea) allArea.innerHTML = '';
    return;
  }
  const monthList = db.projects.filter((p) => projectOverlapsMonth(p, ui.cal.y, ui.cal.m));
  area.innerHTML = monthList.length
    ? monthList.map(projectCardHtml).join('')
    : emptyState('🗓', `${ui.cal.y} 年 ${ui.cal.m + 1} 月没有出差或加班\n切换月份看其他月份，或点右下角 + 新建项目`);
  if (allArea) allArea.innerHTML = ui.showAllProjects ? db.projects.map(projectCardHtml).join('') : '';
}

function toggleAllProjects() {
  ui.showAllProjects = !ui.showAllProjects;
  const btn = document.getElementById('all-toggle');
  if (btn) {
    btn.classList.toggle('open', ui.showAllProjects);
    if (btn.setAttribute) btn.setAttribute('aria-expanded', ui.showAllProjects ? 'true' : 'false');
  }
  const allArea = document.getElementById('all-project-area');
  if (allArea) allArea.innerHTML = ui.showAllProjects ? db.projects.map(projectCardHtml).join('') : '';
}

function editProject(id) {
  const p = id ? db.projects.find((x) => x.id === id) : null;
  const m = openModal(`
    <h2>${p ? '修改项目名' : '新建出差项目'}</h2>
    <div class="field">
      <label>项目名称</label>
      <input type="text" id="f-name" placeholder="例如：杭州地铁 3 号线" value="${esc(p ? p.name : '')}">
    </div>
    <div class="modal-actions">
      <button class="btn" id="f-save">保存</button>
    </div>
  `);
  m.querySelector('#f-save').onclick = () => {
    const name = m.querySelector('#f-name').value.trim();
    if (!name) { toast('请填写项目名称'); return; }
    if (p) p.name = name;
    else db.projects.push({ id: uid(), name, trips: [], createdAt: Date.now() });
    saveData(); closeModal(); refresh(); toast(p ? '已改名' : '已新建项目');
  };
}

function addTrip(projectId) {
  const p = db.projects.find((x) => x.id === projectId);
  if (!p) return;
  const m = openModal(`
    <h2>添加日期段</h2>
    <p style="color:var(--text-2);font-size:13.5px;margin:0 0 14px">项目：${esc(p.name)}</p>
    <div class="field">
      <label>类型</label>
      <div class="seg-choice">
        <label class="seg-item"><input type="radio" name="f-kind" value="trip" checked><span>🧳 出差</span></label>
        <label class="seg-item"><input type="radio" name="f-kind" value="overtime"><span>💼 周末上班</span></label>
      </div>
    </div>
    <div class="field">
      <label>开始日期</label>
      <input type="date" id="f-start" value="${today()}">
    </div>
    <div class="field">
      <label>结束日期</label>
      <input type="date" id="f-end" value="${today()}">
    </div>
    <div class="modal-actions">
      <button class="btn" id="f-save">添加</button>
    </div>
  `);
  m.querySelector('#f-save').onclick = () => {
    const start = m.querySelector('#f-start').value;
    const end = m.querySelector('#f-end').value;
    const el = m.querySelector('input[name="f-kind"]:checked');
    const kind = el ? el.value : 'trip';
    if (!start || !end) { toast('请选择起止日期'); return; }
    if (end < start) { toast('结束日期不能早于开始日期'); return; }
    p.trips = p.trips || [];
    p.trips.push({ id: uid(), start, end, kind });
    saveData(); closeModal(); refresh(); toast(kind === 'overtime' ? '已添加加班日期' : '已添加出差日期');
  };
}

function delTrip(projectId, tripId) {
  const p = db.projects.find((x) => x.id === projectId);
  if (!p) return;
  const t = (p.trips || []).find((x) => x.id === tripId);
  if (!t) return;
  showConfirm({
    title: '删除日期段',
    text: `确定删除 ${fmtShort(t.start)} ~ ${fmtShort(t.end || t.start)} 这段${t.kind === 'overtime' ? '加班' : '出差'}记录吗？`,
    okText: '删除', danger: true
  }, () => {
    p.trips = p.trips.filter((x) => x.id !== tripId);
    saveData(); refresh(); toast('已删除日期段');
  });
}

function delProject(id) {
  const p = db.projects.find((x) => x.id === id);
  if (!p) return;
  showConfirm({
    title: '删除项目',
    text: `确定删除「${p.name}」及其全部出差日期吗？删除后无法恢复。`,
    okText: '删除', danger: true
  }, () => {
    db.projects = db.projects.filter((x) => x.id !== id);
    saveData(); refresh(); toast('已删除项目');
  });
}

/* =========================================================
 * 搜索绑定
 * ========================================================= */
function bindSearch(root, onInput) {
  const input = root.querySelector('#q-input');
  if (!input) return;
  input.addEventListener('input', () => {
    ui.query = input.value;
    onInput();
  });
}

/* =========================================================
 * 设置 / 备份
 * ========================================================= */
function openSettings() {
  const counts = {
    todos: db.todos.length,
    puzzles: db.puzzles.length,
    expenses: db.expenses.length,
    projects: db.projects.length
  };
  const m = openModal(`
    <h2>设置</h2>
    <div class="setting-item">
      <div><div class="k">导出备份</div><div class="d">生成 JSON 文件保存到手机</div></div>
      <button class="btn ghost small" id="s-export">导出</button>
    </div>
    <div class="setting-item">
      <div><div class="k">导入备份</div><div class="d">从 JSON 文件恢复数据</div></div>
      <button class="btn ghost small" id="s-import">选择文件</button>
      <input type="file" id="s-file" accept="application/json,.json" style="display:none">
    </div>
    <div class="setting-item">
      <div><div class="k">清空全部数据</div><div class="d">删除所有记录，不可恢复</div></div>
      <button class="btn danger small" id="s-clear">清空</button>
    </div>
    <div class="setting-item">
      <div><div class="k">数据统计</div><div class="d">待办 ${counts.todos} · 困惑 ${counts.puzzles} · 报销 ${counts.expenses} · 项目 ${counts.projects}</div></div>
      <span class="v">v${APP_VERSION}</span>
    </div>
    <div class="modal-actions">
      <button class="btn ghost" id="s-close">关闭</button>
    </div>
  `);

  m.querySelector('#s-close').onclick = closeModal;

  m.querySelector('#s-export').onclick = () => {
    const data = JSON.stringify(db, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const a = document.createElement('a');
    const d = new Date();
    const stamp = `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}`;
    a.href = URL.createObjectURL(blob);
    a.download = `生活助手备份-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    toast('备份文件已导出');
  };

  const fileInput = m.querySelector('#s-file');
  m.querySelector('#s-import').onclick = () => fileInput.click();
  fileInput.onchange = () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        if (!data || typeof data !== 'object' ||
            !['todos', 'puzzles', 'expenses', 'projects'].every((k) => Array.isArray(data[k]))) {
          throw new Error('格式不对');
        }
        showConfirm({
          title: '确认导入',
          text: '导入会覆盖当前全部数据，建议先导出一次当前数据做备份。确定继续吗？',
          okText: '覆盖导入', danger: true
        }, () => {
          db = { ...defaultData(), ...data };
          saveData();
          ui.calSel = null;
          closeModal();
          refresh();
          toast('数据已恢复');
        });
      } catch (err) {
        toast('导入失败：不是有效的备份文件');
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  m.querySelector('#s-clear').onclick = () => {
    showConfirm({
      title: '清空全部数据',
      text: '将删除全部待办、困惑、报销和出差记录，且无法恢复！建议先导出备份。',
      okText: '确定清空', danger: true
    }, () => {
      db = defaultData();
      saveData();
      closeModal();
      refresh();
      toast('数据已清空');
    });
  };
}

/* =========================================================
 * 事件委托
 * ========================================================= */
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const action = el.dataset.action;
  const id = el.dataset.id;

  switch (action) {
    case 'new-todo': newTodo(); break;
    case 'edit-todo': editTodo(id); break;
    case 'toggle-todo': toggleTodo(id); break;
    case 'new-puzzle': editPuzzle(null); break;
    case 'edit-puzzle': editPuzzle(id); break;
    case 'add-answer': addAnswer(id); break;
    case 'solve-puzzle': solvePuzzle(id); break;
    case 'unsolve-puzzle': unsolvePuzzle(id); break;
    case 'del-puzzle': delPuzzle(id); break;
    case 'new-expense': editExpense(null); break;
    case 'edit-expense': editExpense(id); break;
    case 'expense-progress': setExpenseStatus(id, 'progress'); break;
    case 'expense-done': setExpenseStatus(id, 'done'); break;
    case 'expense-undo': setExpenseStatus(id, 'progress'); break;
    case 'del-expense': delExpense(id); break;
    case 'new-project': editProject(null); break;
    case 'edit-project': editProject(id); break;
    case 'add-trip': addTrip(id); break;
    case 'del-trip': delTrip(id, el.dataset.trip); break;
    case 'del-project': delProject(id); break;
    case 'cal-prev': ui.cal.m--; if (ui.cal.m < 0) { ui.cal.m = 11; ui.cal.y--; } ui.calSel = null; refresh(); break;
    case 'cal-next': ui.cal.m++; if (ui.cal.m > 11) { ui.cal.m = 0; ui.cal.y++; } ui.calSel = null; refresh(); break;
    case 'cal-today': {
      const n = new Date();
      ui.cal.y = n.getFullYear(); ui.cal.m = n.getMonth(); ui.calSel = today(); refresh();
      break;
    }
    case 'cal-day': ui.calSel = el.dataset.date; refresh(); break;
    case 'toggle-all-projects': toggleAllProjects(); break;
  }
});

document.getElementById('tabbar').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tab]');
  if (!b) return;
  ui.tab = b.dataset.tab;
  ui.query = '';
  document.getElementById('main').scrollTop = 0;
  render();
});

document.getElementById('settings-btn').addEventListener('click', openSettings);

/* =========================================================
 * 启动
 * ========================================================= */
render();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((err) => console.warn('SW 注册失败', err));
  });
}
