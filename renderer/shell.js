'use strict';

// =====================================================================
// Khung ứng dụng: thanh bên, chuyển trang, hồ sơ, phím tắt, nhắc nhở, cửa sổ nổi
// =====================================================================
const NAV = [
  ['home', 'Home', 'home'],
  ['timetable', 'Timetable', 'calendar'],
  ['notes', 'Notes', 'pencil'],
  ['deadlines', 'Deadlines', 'flag'],
  ['resources', 'Resources', 'book'],
  ['exam', 'Exam Prep', 'cap'],
];
const AVATAR_COLORS = ['#8b7cf6', '#5b8def', '#2dd4bf', '#4ade80', '#fbbf24', '#fb923c', '#f87171', '#f472b6'];

const Shell = { pageRoot: null, lastArg: null, popout: false, classNotified: new Set() };

function avatarNode(size) {
  const p = App.data.profile;
  const style = { width: size + 'px', height: size + 'px' };
  if (p.avatar) return h('img', { class: 'avatar', src: p.avatar, style });
  return h('div', { class: 'avatar', style: Object.assign({ background: p.color, fontSize: Math.round(size * 0.4) + 'px' }, style) }, p.name.trim() ? initials(p.name) : icon('user'));
}

// ---------------------------------------------------------------------
// Chuyển trang
// ---------------------------------------------------------------------
Shell.updateNav = () => {};

Shell.renderPage = () => {
  const page = App.pages[App.page];
  if (!page || !Shell.pageRoot) return;
  page.render(Shell.pageRoot, { popout: false, section: Shell.lastArg });
};

App.go = (page, arg) => {
  if (Shell.popout) { window.api.focusMain(page); return; }
  if (!App.pages[page]) return;
  closeAllModals();
  closeMenu();
  const prev = App.pages[App.page];
  if (prev && App.page !== page && prev.leave) prev.leave(); // hủy chế độ xóa / thêm khi chuyển tab
  App.page = page;
  Shell.lastArg = arg || null;
  Shell.renderPage();
  Shell.updateNav();
  Shell.pageRoot.classList.remove('fade');
  void Shell.pageRoot.offsetWidth;
  Shell.pageRoot.classList.add('fade');
  // Gỡ hiệu ứng sau khi chạy xong, để các lần vẽ lại (kéo thả, sửa lịch) không nhấp nháy
  clearTimeout(Shell.fadeTimer);
  Shell.fadeTimer = setTimeout(() => Shell.pageRoot.classList.remove('fade'), 250);
};

// ---------------------------------------------------------------------
// Hồ sơ: bảng xem thông tin, bấm Edit mới chuyển sang chỉnh sửa
// ---------------------------------------------------------------------
Shell.openProfile = () => {
  const p = App.data.profile;
  let editing = false;
  const body = h('div', { class: 'profile' });
  const m = modal({ title: 'Profile', body, width: 470 });

  const bigAvatar = (draft) => (draft.avatar
    ? h('img', { class: 'avatar', src: draft.avatar, style: { width: '96px', height: '96px' } })
    : h('div', { class: 'avatar', style: { width: '96px', height: '96px', fontSize: '38px', background: draft.color } }, (draft.name || '').trim() ? initials(draft.name) : icon('user')));

  const view = () => {
    const week = Timetable.countThisWeek();
    const upcoming = ExamPrep.exams().filter((e) => ExamPrep.when(e).days >= 0).length;
    const stat = (n, label) => h('div', { class: 'stat-mini' }, h('b', { text: n }), h('span', { text: label }));
    const since = p.since ? parseDate(p.since).toLocaleDateString(I18n.locale(), { day: '2-digit', month: 'short', year: 'numeric' }) : '';
    body.replaceChildren(
      h('div', { class: 'profile-card' },
        bigAvatar({ avatar: p.avatar, color: p.color, name: p.name }),
        h('div', { class: 'profile-info' },
          h('h2', { 'data-user': '', class: p.name ? '' : 'muted', text: p.name || 'Your name' }),
          h('div', { 'data-user': '', class: 'profile-line' + (p.school ? '' : ' muted'), text: p.school || 'Add your school' }),
          h('div', { 'data-user': '', class: 'profile-line' + (p.major ? '' : ' muted'), text: p.major || 'Add your major or class' }),
          since ? h('div', { class: 'profile-since' }, icon('clock'), h('span', { text: 'Using Potato Note since' }), h('b', { text: since })) : null)),
      h('div', { class: 'stats-mini two' }, stat(week.classes, 'classes this week'), stat(App.data.deadlines.filter((d) => !d.done).length, 'deadlines to do'), stat(App.data.notes.filter((n) => !n.trashed && !n.archived).length, 'notes'), stat(upcoming, 'upcoming exams')),
      h('div', { class: 'profile-foot' },
        h('button', { class: 'btn', text: 'Close', onclick: () => m.close() }),
        h('button', { class: 'btn primary', onclick: () => { editing = true; edit(); } }, icon('edit'), 'Edit profile')));
  };

  const edit = () => {
    const draft = { avatar: p.avatar, color: p.color, name: p.name };
    const name = h('input', { class: 'input', value: p.name, placeholder: 'Your name' });
    const school = h('input', { class: 'input', value: p.school, placeholder: 'School or university' });
    const major = h('input', { class: 'input', value: p.major, placeholder: 'Major or class' });
    const preview = h('div', { class: 'profile-prev' });
    const drawPreview = () => { draft.name = name.value; preview.replaceChildren(bigAvatar(draft)); };
    name.addEventListener('input', drawPreview);
    drawPreview();
    const file = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' }, onchange: async (e) => {
      if (e.target.files[0]) { draft.avatar = await resizeImageFile(e.target.files[0], 192, 'image/jpeg'); drawPreview(); }
    } });
    const swatches = h('div', { class: 'swatches row' }, AVATAR_COLORS.map((c) => h('button', {
      class: 'sw', style: { background: c }, title: c, onclick: () => { draft.color = c; draft.avatar = null; drawPreview(); },
    })));
    const save1 = () => {
      Object.assign(p, { name: name.value.trim(), school: school.value.trim(), major: major.value.trim(), avatar: draft.avatar, color: draft.color });
      changed('profile');
      editing = false;
      view();
      toast('Profile saved');
    };
    [name, school, major].forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save1(); } }));
    body.replaceChildren(h('div', { class: 'form' },
      h('div', { class: 'profile-top' }, preview,
        h('div', { class: 'profile-btns' },
          h('button', { class: 'btn small', onclick: () => file.click() }, icon('image'), 'Choose photo'), file,
          h('button', { class: 'btn small', text: 'Remove photo', onclick: () => { draft.avatar = null; drawPreview(); } }))),
      field('Avatar color', swatches), field('Name', name), field('School', school), field('Major', major)),
    h('div', { class: 'profile-foot' },
      h('button', { class: 'btn', text: 'Cancel', onclick: () => { editing = false; view(); } }),
      h('button', { class: 'btn primary', text: 'Save', onclick: save1 })));
    setTimeout(() => name.focus(), 30);
  };

  view();
};

Shell.quickAdd = (anchor) => {
  openMenu(anchor, [
    { icon: 'pencil', text: 'New note', onClick: () => { App.go('notes'); Notes.create(); } },
    { icon: 'flag', text: 'New deadline', onClick: () => { App.go('deadlines'); Deadlines.openForm(); } },
    { icon: 'calendar', text: 'Add class or exam', onClick: () => { App.go('timetable'); Timetable.openForm({}); } },
    { icon: 'link', text: 'Add link', onClick: () => { App.go('resources'); Resources.openLinkForm(); } },
    { divider: true },
    { icon: 'scan', text: 'Scan a QR code', onClick: () => QRUI.scan() },
  ], { side: 'right' });
};

// ---------------------------------------------------------------------
// Nhắc nhở nền (deadline và giờ học)
// ---------------------------------------------------------------------
function notifyUser(title, body, page) {
  try { window.api.notify({ title: I18n.tr(title), body: I18n.tr(body), page }); } catch (e) { /* bỏ qua */ }
}

function checkReminders() {
  const n = App.data.settings.notifications;
  const now = Date.now();
  let dirty = false;
  if (n.enabled) {
    const leads = n.lead.slice().sort((a, b) => a - b);
    for (const d of App.data.deadlines) {
      if (d.done) continue;
      const due = Reminders.dueMs(d);
      if (!Number.isFinite(due)) continue;
      const ms = due - now; // thời gian còn lại
      d.notified = d.notified || [];
      const label = `${d.title}${d.subject ? ' · ' + d.subject : ''}`;
      if (ms <= 0) {
        if (!d.notified.includes(0)) {
          if (ms > -86400e3) notifyUser('Deadline passed', label, 'deadlines');
          d.notified.push(0, ...leads);
          dirty = true;
        }
        continue;
      }
      const crossed = leads.filter((hr) => ms <= hr * 3600e3);
      const fresh = crossed.filter((hr) => !d.notified.includes(hr));
      if (fresh.length) {
        notifyUser(`Due in ${countdown(ms).replace(' left', '')}`, label, 'deadlines');
        d.notified.push(...fresh);
        dirty = true;
      }
    }
  }
  if (n.classReminder) {
    const ws = startOfWeek(new Date());
    const today = dayCodeOf(new Date());
    Timetable.weekEntries(ws).filter((c) => c.day === today).forEach((c) => {
      const start = occurrenceStart(c, ws);
      if (!start) return;
      const diff = start.getTime() - now;
      const key = c.id + isoDate(start);
      if (diff <= n.classLead * 60e3 && diff > -5 * 60e3 && !Shell.classNotified.has(key)) {
        Shell.classNotified.add(key);
        notifyUser(`${c.kind === 'exam' ? 'Exam' : 'Class'} starts soon`, `${c.subject}${c.room ? ' · ' + c.room : ''} at ${fmtTime(start)}`, 'timetable');
      }
    });
  }
  if (dirty) save();
}

// ---------------------------------------------------------------------
// Hộp thoại khi bấm nút đóng cửa sổ
// ---------------------------------------------------------------------
function openCloseDialog() {
  closeAllModals();
  const remember = h('input', { type: 'checkbox' });
  const choose = (action) => {
    if (remember.checked) { App.data.settings.closeAction = action; save(true); }
    window.api.closeChoice({ action });
  };
  const m = modal({
    title: 'Close Potato Note?', width: 460,
    body: h('div', {},
      h('p', { class: 'modal-text', text: 'Keep Potato Note running in the background so your reminders keep working, or exit completely.' }),
      h('label', { class: 'chk' }, remember, h('span', { text: 'Remember my choice (change it later in Settings)' }))),
  });
  const foot = h('div', { class: 'modal-foot' },
    h('button', { class: 'btn', text: 'Cancel', onclick: () => m.close() }),
    h('button', { class: 'btn danger', text: 'Exit', onclick: () => { choose('exit'); m.close(); } }),
    h('button', { class: 'btn primary', text: 'Keep running in background', onclick: () => { choose('tray'); m.close(); } }));
  m.el.append(foot);
}

// ---------------------------------------------------------------------
// Phím tắt
// ---------------------------------------------------------------------
function onKey(e) {
  if (e.key === 'Escape') {
    if (modalStack.length) { modalStack[modalStack.length - 1].close(); return; }
    if ($('#layer-menu').children.length) { closeMenu(); return; }
    if (App.page === 'timetable') Timetable.handleKey(e);
    return;
  }
  if ((e.key === 'Delete' || e.key === 'Backspace') && App.page === 'timetable' && Timetable.handleKey(e)) return;
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  if (App.page === 'timetable' && Timetable.handleKey(e)) return; // Ctrl+C / Ctrl+V trong chế độ Edit
  const key = e.key.toLowerCase();
  const nav = { 1: 'home', 2: 'timetable', 3: 'notes', 4: 'deadlines', 5: 'resources', 6: 'exam', ',': 'settings' };
  if (nav[key]) { e.preventDefault(); App.go(nav[key]); return; }
  if (key === 'k') { e.preventDefault(); App.go('home'); setTimeout(() => { const s = $('#home-search'); if (s) s.focus(); }, 40); }
  else if (key === 'n') { e.preventDefault(); App.go('notes'); Notes.create(); }
  else if (key === 'd') { e.preventDefault(); App.go('deadlines'); Deadlines.openForm(); }
  else if (key === 't') { e.preventDefault(); App.go('timetable'); Timetable.openForm({}); }
}

// ---------------------------------------------------------------------
// Cửa sổ chính
// ---------------------------------------------------------------------
function updateBadges() {
  const el = $('#badge-deadlines');
  if (!el) return;
  const list = Reminders.active();
  const overdue = list.some((d) => Reminders.dueMs(d) < Date.now());
  el.textContent = list.length ? String(list.length) : '';
  el.classList.toggle('on', list.length > 0);
  el.classList.toggle('over', overdue);
}

function applySidebar() {
  const app = $('.app');
  if (!app) return;
  app.classList.toggle('collapsed', !!App.data.settings.sidebarCollapsed || window.innerWidth < 1100);
}

function sbItem(page, label, ic, num) {
  return h('button', { class: 'sb-item', dataset: { page }, title: num ? `${label} (Ctrl+${num})` : label, onclick: () => App.go(page) },
    h('span', { class: 'sb-ic' }, icon(ic)),
    h('span', { class: 'sb-text', text: label }),
    page === 'deadlines' ? h('span', { class: 'sb-badge', id: 'badge-deadlines' }) : null);
}

function startMain() {
  const user = h('button', { class: 'sb-user', title: 'Your profile', onclick: () => Shell.openProfile() });
  const drawUser = () => {
    const p = App.data.profile;
    user.replaceChildren(
      h('span', { class: 'sb-user-av' }, avatarNode(38)),
      h('span', { class: 'sb-text sb-user-text' },
        h('b', { 'data-user': '', class: p.name ? '' : 'muted', text: p.name || 'Your profile' }),
        h('span', { 'data-user': '', text: p.school || p.major || '' })),
      h('span', { class: 'sb-text sb-user-go' }, icon('right')));
  };
  drawUser();
  App.on('data', (what) => { if (['profile', 'import', 'external'].includes(what)) drawUser(); updateBadges(); });

  const collapse = h('button', { class: 'ic-btn sb-collapse', title: 'Collapse or expand the menu', onclick: () => {
    App.data.settings.sidebarCollapsed = !App.data.settings.sidebarCollapsed;
    save();
    applySidebar();
  } }, icon('sidebar'));
  const sidebar = h('nav', { class: 'sidebar' },
    h('div', { class: 'sb-brand' },
      h('img', { class: 'sb-logo', src: 'logo.png', alt: '' }),
      h('div', { class: 'sb-name sb-text' }, h('b', { text: 'Potato Note' }), h('span', { text: 'Study planner' })),
      collapse),
    h('button', { class: 'sb-new', title: 'Quick add', onclick: (e) => Shell.quickAdd(e.currentTarget) }, icon('plus'), h('span', { class: 'sb-text', text: 'New' })),
    h('div', { class: 'sb-label sb-text', text: 'Workspace' }),
    NAV.map(([id, label, ic], i) => sbItem(id, label, ic, i + 1)),
    h('div', { class: 'sb-spacer' }),
    h('div', { class: 'sb-label sb-text', text: 'Tools' }),
    h('button', { class: 'sb-item', title: 'Scan a QR code', onclick: () => QRUI.scan() }, h('span', { class: 'sb-ic' }, icon('scan')), h('span', { class: 'sb-text', text: 'Scan QR' })),
    sbItem('settings', 'Settings', 'gear', ','),
    user);
  Shell.pageRoot = h('main', { class: 'page-host' });
  $('#root').replaceChildren(h('div', { class: 'app' }, sidebar, Shell.pageRoot));
  applySidebar();
  window.addEventListener('resize', applySidebar);

  App.on('data', (what) => {
    if (what === 'theme') return;
    if (App.page === 'settings' && (what === 'settings' || what === 'archives')) return;
    Shell.renderPage();
  });
  Shell.updateNav = () => { $$('.sb-item[data-page]').forEach((b) => b.classList.toggle('active', b.dataset.page === App.page)); };

  App.go('home');
  updateBadges();
  Notes.purge();
  checkReminders();

  let n = 0;
  setInterval(() => {
    n++;
    const page = App.pages[App.page];
    if (page && page.tick && Shell.pageRoot) page.tick(Shell.pageRoot);
    if (n % 30 === 0) {
      checkReminders();
      updateBadges();
      if (App.page === 'home' && !$('.tile:hover') && document.activeElement !== $('#home-search')) Shell.renderPage();
    }
  }, 1000);
}

// ---------------------------------------------------------------------
// Cửa sổ nổi (luôn ở trên cùng)
// ---------------------------------------------------------------------
function startPopout(key) {
  Shell.popout = true;
  document.body.classList.add('is-popout');
  const sep = key.indexOf(':');
  const view = sep < 0 ? key : key.slice(0, sep);
  const id = sep < 0 ? null : key.slice(sep + 1);
  const dock = { note: 'notes', deadlines: 'deadlines', timetable: 'timetable', exam: 'exam', resources: 'resources' }[view] || 'home';
  const pageName = view === 'note' ? 'notes' : view;
  const page = App.pages[pageName];
  const titles = { note: 'Note', deadlines: 'Deadlines', timetable: 'Timetable', exam: 'Exam Prep', resources: 'Resources' };

  let pinned = true;
  const pin = h('button', { class: 'btn small on', title: 'Keep this window on top of other windows', onclick: async () => {
    pinned = !pinned;
    await window.api.setPinned(pinned);
    pin.classList.toggle('on', pinned);
    pin.querySelector('span').textContent = pinned ? 'On top' : 'Not pinned';
  } }, icon('pin'), h('span', { text: 'On top' }));
  const dockBtn = h('button', { class: 'btn small', title: 'Close this window and go back to the main window', onclick: async () => { await window.api.focusMain(dock); await window.api.popoutClose(); } }, icon('back'), 'Dock');
  Shell.pageRoot = h('main', { class: 'page-host' });
  $('#root').replaceChildren(h('div', { class: 'popout' },
    h('div', { class: 'po-bar' }, h('b', { text: titles[view] || 'Note' }), h('div', { class: 'po-actions' }, pin, dockBtn)),
    Shell.pageRoot));
  document.title = 'Potato Note · ' + (titles[view] || '');

  const draw = () => { if (page) page.render(Shell.pageRoot, { popout: true, noteId: view === 'note' ? id : null }); };
  App.page = pageName;
  App.on('data', (what) => { if (what !== 'theme') draw(); });
  draw();
  setInterval(() => { if (page && page.tick) page.tick(Shell.pageRoot); }, 1000);
}

// ---------------------------------------------------------------------
// Khởi động
// ---------------------------------------------------------------------
async function main() {
  const boot = await window.api.boot();
  App.boot = boot;
  App.popouts = boot.popouts || [];
  const hash = location.hash || '';
  const popoutKey = hash.startsWith('#popout=') ? decodeURIComponent(hash.slice(8)) : null;

  App.data = defaultData();
  I18n.lang = I18n.detect();
  I18n.start();
  Themes.apply();
  Themes.watchSystem();

  if (boot.needsSetup) {
    const res = await Wizard.run(boot);
    App.data = normalizeData(res.data);
    App.boot.dataDir = res.dir;
  } else {
    App.data = normalizeData(boot.data);
    I18n.lang = App.data.settings.language || I18n.detect();
    I18n.apply(document.body);
    if (!boot.termsAccepted) await Wizard.termsOnly();
  }
  I18n.lang = App.data.settings.language || I18n.lang;
  document.documentElement.lang = I18n.lang;
  Themes.apply();

  window.api.on('data:changed', (d) => {
    const next = normalizeData(d);
    const lang = next.settings.language || I18n.detect();
    if (lang !== I18n.lang) { App.data = next; location.reload(); return; }
    App.data = next; Themes.apply(); App.emit('data', 'external');
  });
  window.api.on('close:ask', openCloseDialog);
  window.api.on('nav', (p) => { if (p && p.page) App.go(p.page); });
  window.api.on('popout:state', (list) => {
    App.popouts = list;
    if (!Shell.popout && App.page === 'notes') Shell.renderPage();
  });
  window.addEventListener('beforeunload', flushSave);
  document.addEventListener('keydown', onKey);

  if (popoutKey) startPopout(popoutKey);
  else startMain();
}

main();
