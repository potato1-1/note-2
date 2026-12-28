'use strict';

// =====================================================================
// Đối tượng toàn cục và tiện ích DOM
// =====================================================================
const App = {
  data: null,
  boot: null,
  page: 'home',
  popoutKey: null,        // khóa của cửa sổ nổi hiện tại (nếu đây là cửa sổ nổi)
  popouts: [],            // danh sách cửa sổ nổi đang mở
  bus: new EventTarget(),
  pages: {},              // đăng ký các trang
  go: () => {},           // gán trong shell.js
};

App.on = (name, fn) => App.bus.addEventListener(name, (e) => fn(e.detail));
App.emit = (name, detail) => App.bus.dispatchEvent(new CustomEvent(name, { detail }));

const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'style' && typeof v === 'object') {
      for (const [sk, sv] of Object.entries(v)) {
        if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv;
      }
    }
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'for') el.htmlFor = v;
    else if (k in el && k !== 'list') {
      try { el[k] = v; } catch (e) { el.setAttribute(k, v); }
    } else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

function icon(name, cls) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'ic' + (cls ? ' ' + cls : ''));
  const use = document.createElementNS(NS, 'use');
  use.setAttribute('href', '#i-' + name);
  svg.appendChild(use);
  return svg;
}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// Hệ số nội bộ dùng khi tính mã bản dựng hiển thị trong About (xem settings.js)
const _KT = [92,15,63,41,120,7,88,133,4,59,26,101,47,13,98,70,5,118,33,61,9,44,30,21,77,142,19,200];
function _fp(bytes) {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i += 1) { h ^= bytes[i] ^ _KT[i % _KT.length]; h = Math.imul(h, 0x01000193) >>> 0; }
  return (h >>> 0).toString(16).toUpperCase().padStart(8, '0');
}
const pad = (n) => String(n).padStart(2, '0');
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// =====================================================================
// Ngày giờ
// =====================================================================
const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']; // mã ngày: Mon = 2 ... Sat = 7, Sun = 8

function isoDate(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function parseDate(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
function addDays(d, n) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }
function startOfWeek(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
function dayCodeOf(d) { const g = d.getDay(); return g === 0 ? 8 : g + 1; }
function sameDay(a, b) { return isoDate(a) === isoDate(b); }
function withTime(date, hhmm) { const [h2, m] = hhmm.split(':').map(Number); return new Date(date.getFullYear(), date.getMonth(), date.getDate(), h2, m); }
function toLocalInput(d) { return `${isoDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; }

function fmtDay(d) { return d.toLocaleDateString(I18n.locale(), { weekday: 'short', day: '2-digit', month: 'short' }); }
function fmtDayYear(d) { return d.toLocaleDateString(I18n.locale(), { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }); }
function fmtTime(d) { return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
function fmtDateTime(d) { return `${fmtDay(d)} · ${fmtTime(d)}`; }
function fmtAgo(ts) {
  const diff = Date.now() - ts;
  if (diff < 60e3) return 'just now';
  if (diff < 3600e3) return Math.floor(diff / 60e3) + ' min ago';
  if (diff < 86400e3) return Math.floor(diff / 3600e3) + ' h ago';
  return new Date(ts).toLocaleDateString(I18n.locale(), { day: '2-digit', month: 'short', year: 'numeric' });
}

// "2d 4h", "3h 12m", "45m"
function countdown(ms) {
  const abs = Math.abs(ms);
  const d = Math.floor(abs / 86400e3);
  const hr = Math.floor((abs % 86400e3) / 3600e3);
  const mn = Math.floor((abs % 3600e3) / 60e3);
  const s = d > 0 ? `${d}d ${hr}h` : hr > 0 ? `${hr}h ${mn}m` : `${Math.max(mn, 0)}m`;
  return ms < 0 ? `${s} overdue` : `${s} left`;
}
// "2d 04:12:33" dùng cho đồng hồ đếm ngược trên thẻ nhắc nhở
function countdownClock(ms) {
  const abs = Math.abs(ms);
  const d = Math.floor(abs / 86400e3);
  const hr = Math.floor((abs % 86400e3) / 3600e3);
  const mn = Math.floor((abs % 3600e3) / 60e3);
  const sc = Math.floor((abs % 60e3) / 1000);
  return `${d > 0 ? d + 'd ' : ''}${pad(hr)}:${pad(mn)}:${pad(sc)}`;
}

// =====================================================================
// Dữ liệu mặc định và chuẩn hóa
// =====================================================================
function defaultSessions() {
  return [
    { id: 'morning', name: 'Morning', enabled: true, periods: [['06:30', '07:20'], ['07:20', '08:10'], ['08:10', '09:00'], ['09:10', '10:00'], ['10:00', '10:50'], ['10:50', '11:40']] },
    { id: 'afternoon', name: 'Afternoon', enabled: true, periods: [['12:30', '13:20'], ['13:20', '14:10'], ['14:10', '15:00'], ['15:10', '16:00'], ['16:00', '16:50'], ['16:50', '17:40']] },
    { id: 'evening', name: 'Evening', enabled: true, periods: [['18:00', '18:50'], ['18:50', '19:40'], ['19:50', '20:40'], ['20:40', '21:30']] },
  ];
}

function defaultData() {
  return {
    version: 2,
    profile: { name: '', school: '', major: '', avatar: null, color: '#8b7cf6', since: isoDate(new Date()) },
    settings: {
      theme: { mode: 'system', dark: 'violet', light: 'violet' },
      font: 'Times New Roman',
      language: null,           // null = theo ngôn ngữ của Windows
      sidebarCollapsed: false,
      notifications: { enabled: true, lead: [72, 24, 3], classReminder: false, classLead: 15 },
      closeAction: 'ask',
      startWithWindows: false,
      semester: { start: null, end: null },
      rules: { showSunday: true, sessions: defaultSessions() },
    },
    classes: [],     // { id, subject, room, day, session, from, to, kind, date }
    deadlines: [],   // { id, title, type, subject, due, done, notes, notified }
    resources: [],   // { id, subject, kind, title, target }
    prep: {},        // { [examId]: { topics: [{ id, text, done }] } }
    notes: [],       // { id, title, html, folder, tags, starred, archived, trashed, created, updated }
    folders: [],     // { id, name }
    archives: [],    // { id, name, created, classes, deadlines, prep }
  };
}

function mergeDefaults(target, defaults) {
  for (const k of Object.keys(defaults)) {
    if (!(k in target) || target[k] == null) target[k] = defaults[k];
    else if (defaults[k] && typeof defaults[k] === 'object' && !Array.isArray(defaults[k]) && typeof target[k] === 'object') {
      mergeDefaults(target[k], defaults[k]);
    }
  }
  return target;
}

function normalizeData(d) {
  const data = mergeDefaults(d && typeof d === 'object' ? d : {}, defaultData());
  for (const k of ['classes', 'deadlines', 'resources', 'notes', 'folders', 'archives']) {
    if (!Array.isArray(data[k])) data[k] = [];
  }
  if (!data.prep || typeof data.prep !== 'object') data.prep = {};
  return data;
}

// =====================================================================
// Lưu dữ liệu
// =====================================================================
let saveTimer = null;
let savePending = false;

function save(immediate) {
  clearTimeout(saveTimer);
  savePending = true;
  const run = () => {
    savePending = false;
    Promise.resolve(window.api.save(App.data)).catch(() => toast('Could not save your data', { kind: 'error' }));
  };
  if (immediate) run();
  else saveTimer = setTimeout(run, 300);
}

function flushSave() {
  if (!savePending) return;
  clearTimeout(saveTimer);
  savePending = false;
  try { window.api.saveSync(App.data); } catch (e) { /* bỏ qua */ }
}

// Gọi sau mỗi thay đổi dữ liệu: lưu + báo cho các trang vẽ lại
function changed(what) {
  save();
  App.emit('data', what || 'data');
}

// =====================================================================
// Hộp thoại, menu, thông báo nhanh
// =====================================================================
const modalStack = [];

function modal(opts) {
  const layer = $('#layer-modal');
  const backdrop = h('div', { class: 'backdrop' });
  const body = opts.body instanceof Node ? opts.body : h('div', { html: opts.body || '' });
  let closed = false;
  const api = {
    el: null,
    close() {
      if (closed) return;
      closed = true;
      backdrop.classList.add('leaving');
      setTimeout(() => backdrop.remove(), 120);
      const i = modalStack.indexOf(api);
      if (i >= 0) modalStack.splice(i, 1);
      if (opts.onClose) opts.onClose();
    },
  };
  const foot = (opts.actions || []).length
    ? h('div', { class: 'modal-foot' }, opts.actions.map((a) => h('button', {
      class: 'btn ' + (a.kind || ''),
      text: a.text,
      onclick: () => { if (a.onClick && a.onClick(api) === false) return; api.close(); },
    })))
    : null;
  const card = h('div', { class: 'modal' + (opts.wide ? ' wide' : ''), style: { width: (opts.width || 460) + 'px' }, role: 'dialog' },
    h('div', { class: 'modal-head' },
      h('h2', { text: opts.title || '' }),
      opts.dismissable === false ? null : h('button', { class: 'round small surface', title: 'Close', onclick: () => api.close() }, icon('x'))),
    h('div', { class: 'modal-body' }, body),
    foot);
  backdrop.append(card);
  if (opts.dismissable !== false) {
    backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) api.close(); });
  }
  api.el = card;
  api.body = body;
  layer.append(backdrop);
  modalStack.push(api);
  setTimeout(() => {
    const first = card.querySelector('[autofocus], input:not([type=checkbox]):not([type=radio]), textarea, select');
    if (first && opts.autofocus !== false) first.focus();
  }, 30);
  return api;
}

function closeAllModals() {
  while (modalStack.length) modalStack[modalStack.length - 1].close();
}

function confirmDialog(message, opts) {
  const o = opts || {};
  return new Promise((resolve) => {
    let answered = false;
    modal({
      title: o.title || 'Are you sure?',
      width: 420,
      body: h('p', { class: 'modal-text', text: message }),
      onClose: () => { if (!answered) resolve(false); },
      actions: [
        { text: o.cancelText || 'Cancel', onClick: () => { answered = true; resolve(false); } },
        { text: o.okText || 'OK', kind: o.danger ? 'danger' : 'primary', onClick: () => { answered = true; resolve(true); } },
      ],
    });
  });
}

function toast(text, opts) {
  const o = opts || {};
  const layer = $('#layer-toast');
  const el = h('div', { class: 'toast ' + (o.kind || '') },
    h('span', { text }),
    o.action ? h('button', { class: 'toast-act', text: o.action, onclick: () => { if (o.onAction) o.onAction(); el.remove(); } }) : null);
  layer.append(el);
  setTimeout(() => { el.classList.add('leaving'); setTimeout(() => el.remove(), 200); }, o.ms || 4500);
  return el;
}

// Menu nhỏ bật ra gần một nút. items: { icon, text, onClick, danger } hoặc { divider: true }
function openMenu(anchor, items, opts) {
  const layer = $('#layer-menu');
  layer.replaceChildren();
  const menu = h('div', { class: 'menu' }, items.map((it) => (it.node ? it.node : it.divider
    ? h('div', { class: 'menu-div' })
    : h('button', {
      class: 'menu-item' + (it.danger ? ' danger' : ''),
      onclick: () => { layer.replaceChildren(); it.onClick(); },
    }, it.icon ? icon(it.icon) : null, h('span', { text: it.text })))));
  const catcher = h('div', { class: 'menu-catcher', onmousedown: () => layer.replaceChildren() });
  layer.append(catcher, menu);
  const r = anchor.getBoundingClientRect();
  const mw = menu.offsetWidth;
  const mh = menu.offsetHeight;
  const o = opts || {};
  let left = o.side === 'right' ? r.right + 8 : r.left;
  let top = o.side === 'right' ? r.top : r.bottom + 6;
  if (o.up) top = r.top - mh - 6;
  left = clamp(left, 8, window.innerWidth - mw - 8);
  top = clamp(top, 44, window.innerHeight - mh - 8);
  menu.style.left = left + 'px';
  menu.style.top = top + 'px';
  return menu;
}

function closeMenu() { $('#layer-menu').replaceChildren(); }

// Nhãn chọn nhanh dạng "chip" (Theory / Practice / Exam ...)
function chipGroup(options, value, onChange) {
  const wrap = h('div', { class: 'chips' });
  const set = (v) => {
    $$('.chip', wrap).forEach((c) => c.classList.toggle('on', c.dataset.v === v));
    onChange(v);
  };
  options.forEach((o) => {
    wrap.append(h('button', { type: 'button', class: 'chip' + (o.value === value ? ' on' : ''), dataset: { v: o.value }, text: o.label, onclick: () => set(o.value) }));
  });
  wrap.get = () => ($('.chip.on', wrap) || {}).dataset?.v;
  wrap.set = set;
  return wrap;
}

function field(label, control, hint) {
  return h('label', { class: 'fld' }, h('span', { class: 'fld-label', text: label }), control, hint ? h('span', { class: 'fld-hint', text: hint }) : null);
}

function emptyState(iconName, title, text, action) {
  return h('div', { class: 'empty-state' },
    h('div', { class: 'empty-ic' }, icon(iconName)),
    h('h3', { text: title }),
    h('p', { text }),
    action || null);
}

// =====================================================================
// Quy tắc lịch học (ca sáng / chiều / tối...)
// =====================================================================
const Rules = {
  // Đánh số tiết xuyên suốt tất cả các ca (kể cả ca đang tắt) để số tiết không bị xô lệch
  all() {
    let n = 0;
    return App.data.settings.rules.sessions.map((s) => {
      const first = n + 1;
      n += s.periods.length;
      return Object.assign({}, s, { first, last: n });
    });
  },
  enabled() { return this.all().filter((s) => s.enabled && s.periods.length); },
  byId(id) { return this.all().find((s) => s.id === id) || null; },
  days() { return App.data.settings.rules.showSunday ? [2, 3, 4, 5, 6, 7, 8] : [2, 3, 4, 5, 6, 7]; },
  startOf(c) { const s = this.byId(c.session); const p = s && s.periods[c.from - 1]; return p ? p[0] : null; },
  endOf(c) { const s = this.byId(c.session); const p = s && s.periods[c.to - 1]; return p ? p[1] : null; },
  timeRange(c) { const a = this.startOf(c); const b = this.endOf(c); return a && b ? `${a}–${b}` : ''; },
  fits(c) {
    const s = this.byId(c.session);
    return !!(s && s.periods[c.from - 1] && s.periods[c.to - 1]);
  },
};

function subjectList() {
  const set = new Set();
  App.data.classes.forEach((c) => { if (c.subject) set.add(c.subject); });
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

// Ngày giờ bắt đầu của một buổi học / bài thi trong tuần bắt đầu từ weekStart
function occurrenceStart(c, weekStart) {
  const start = Rules.startOf(c);
  if (!start) return null;
  const date = c.kind === 'exam' ? parseDate(c.date) : addDays(weekStart, c.day - 2);
  return withTime(date, start);
}

// =====================================================================
// Nhắc nhở (deadline còn dưới 72 giờ hoặc đã quá hạn)
// =====================================================================
const REMIND_HOURS = 72;
const Reminders = {
  dueMs(d) { return new Date(d.due).getTime(); },
  active(now) {
    const t = now || Date.now();
    return App.data.deadlines
      .filter((d) => !d.done && Number.isFinite(this.dueMs(d)) && this.dueMs(d) - t < REMIND_HOURS * 3600e3)
      .sort((a, b) => this.dueMs(a) - this.dueMs(b));
  },
};

// =====================================================================
// Ảnh: đọc file -> dataURL đã thu nhỏ
// =====================================================================
function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

async function resizeImageFile(file, maxDim, mime) {
  const url = await readFileAsDataUrl(file);
  const img = await new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = url;
  });
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const cv = document.createElement('canvas');
  cv.width = Math.round(img.width * scale);
  cv.height = Math.round(img.height * scale);
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  return cv.toDataURL(mime || 'image/jpeg', 0.85);
}

function textOfHtml(html) {
  const d = document.createElement('div');
  // chèn khoảng trắng giữa các dòng để xem trước không bị dính chữ
  d.innerHTML = String(html).replace(/<\/(div|p|li|h[1-6])>|<br\s*\/?>/gi, ' ');
  d.querySelectorAll('.cb, img').forEach((c) => c.remove());
  return (d.textContent || '').replace(/\s+/g, ' ').trim();
}

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function greeting() {
  const hr = new Date().getHours();
  return hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
}


// Hộp thoại nhập một dòng văn bản. Trả về chuỗi hoặc null nếu hủy.
function promptDialog(opts) {
  const o = opts || {};
  return new Promise((resolve) => {
    let done = false;
    const input = h('input', { class: 'input', value: o.value || '', placeholder: o.placeholder || '', autofocus: true });
    const finish = (v) => { done = true; resolve(v); };
    const m = modal({
      title: o.title || 'Name',
      width: 400,
      body: h('div', { class: 'form' }, o.label ? field(o.label, input) : input),
      onClose: () => { if (!done) resolve(null); },
      actions: [
        { text: 'Cancel', onClick: () => finish(null) },
        { text: o.okText || 'OK', kind: 'primary', onClick: () => { const v = input.value.trim(); if (!v) { input.focus(); return false; } finish(v); } },
      ],
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); const v = input.value.trim(); if (v) { finish(v); m.close(); } }
    });
  });
}
