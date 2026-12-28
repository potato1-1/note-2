'use strict';

// =====================================================================
// Trang Settings
// =====================================================================
const SET = { section: 'appearance' };

const SECTIONS = [
  ['appearance', 'Appearance & Shortcuts', 'sun'],
  ['rules', 'Timetable Rules', 'clock'],
  ['notify', 'Desktop & Notifications', 'bell'],
  ['storage', 'Data & Storage', 'folder'],
  ['backup', 'Backup & Restore', 'download'],
  ['semester', 'Semester', 'archive'],
  ['about', 'About & Terms', 'info'],
];

const SHORTCUTS = [
  ['Ctrl + 1 … 6', 'Home, Timetable, Notes, Deadlines, Resources, Exam Prep'],
  ['Ctrl + ,', 'Open Settings'],
  ['Ctrl + K', 'Search everything'],
  ['Ctrl + N', 'New note'],
  ['Ctrl + D', 'New deadline'],
  ['Ctrl + T', 'Add a class or exam'],
  ['Esc', 'Close a window, or leave delete mode'],
  ['Ctrl + B / I / U', 'Bold, italic, underline in a note'],
  ['[ ] then Space', 'Turn a line into a checkbox in a note'],
];

function setRow(title, sub, control) {
  return h('div', { class: 'set-row' }, h('div', {}, h('div', { class: 'set-title', text: title }), sub ? h('div', { class: 'set-sub', text: sub }) : null), control || null);
}

function switchEl(on, onChange) {
  const el = h('button', { class: 'switch' + (on ? ' on' : ''), role: 'switch', 'aria-checked': String(!!on), onclick: () => {
    const v = !el.classList.contains('on');
    el.classList.toggle('on', v);
    el.setAttribute('aria-checked', String(v));
    onChange(v);
  } }, h('i'));
  return el;
}

const fmtBytes = (n) => (n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB');

const Settings = {
  render(root, ctx) {
    if (ctx && ctx.section && SECTIONS.some((s) => s[0] === ctx.section)) SET.section = ctx.section;
    const nav = h('div', { class: 'set-nav' }, SECTIONS.map(([id, label, ic]) => h('button', {
      class: 'n-view' + (SET.section === id ? ' on' : ''),
      onclick: () => { SET.section = id; this.render(root, ctx); },
    }, icon(ic), h('span', { text: label }))));
    const content = h('div', { class: 'set-content' }, h('h1', { text: SECTIONS.find((s) => s[0] === SET.section)[1] }), this[SET.section](root, ctx));
    root.replaceChildren(h('div', { class: 'settings' }, nav, content));
  },

  // ---------- Appearance & Shortcuts ----------
  appearance() {
    const langs = h('div', { class: 'seg' }, [['en', 'English'], ['vi', 'Tiếng Việt']].map(([v, label]) => h('button', {
      class: 'seg-btn' + (I18n.lang === v ? ' on' : ''), 'data-user': '', text: label, onclick: () => { if (I18n.lang !== v) I18n.setLang(v); },
    })));
    return h('div', {},
      setRow('Language', 'Choose the language of the app.', langs),
      Themes.picker(),
      h('h3', { class: 'set-h3', text: 'Keyboard shortcuts' }),
      h('div', { class: 'kbd-table' }, SHORTCUTS.map(([k, d]) => h('div', { class: 'kbd-row' }, h('kbd', { text: k }), h('span', { text: d })))),
      h('p', { class: 'set-sub', text: 'Shortcuts cannot be changed yet.' }));
  },

  // ---------- Timetable Rules ----------
  rules(root, ctx) {
    const rules = App.data.settings.rules;
    const sem = App.data.settings.semester;
    const again = () => this.render(root, ctx);
    const misfit = App.data.classes.filter((c) => !Rules.fits(c)).length;

    const semInputs = h('div', { class: 'row-inline' },
      h('input', { class: 'input', type: 'date', value: sem.start || '', onchange: (e) => { sem.start = e.target.value || null; changed('settings'); } }),
      h('span', { text: 'to' }),
      h('input', { class: 'input', type: 'date', value: sem.end || '', onchange: (e) => { sem.end = e.target.value || null; changed('settings'); } }),
      h('button', { class: 'btn small', text: 'Clear', onclick: () => { sem.start = null; sem.end = null; changed('settings'); again(); } }));

    const sessionCard = (s, idx) => {
      const sess = Rules.all()[idx];
      const rows = s.periods.map((p, i) => {
        const check = () => {
          if (p[1] <= p[0]) { toast('A period must end after it starts', { kind: 'error' }); return false; }
          return true;
        };
        return h('div', { class: 'per-row' },
          h('span', { class: 'per-n', text: sess.first + i }),
          h('input', { class: 'input small', type: 'time', value: p[0], onchange: (e) => { const old = p[0]; p[0] = e.target.value; if (!check()) { p[0] = old; e.target.value = old; return; } changed('settings'); } }),
          h('span', { text: '–' }),
          h('input', { class: 'input small', type: 'time', value: p[1], onchange: (e) => { const old = p[1]; p[1] = e.target.value; if (!check()) { p[1] = old; e.target.value = old; return; } changed('settings'); } }));
      });
      return h('div', { class: 'sess-card' + (s.enabled ? '' : ' off') },
        h('div', { class: 'sess-head' },
          switchEl(s.enabled, (v) => { s.enabled = v; changed('settings'); again(); }),
          h('input', { class: 'input small', value: s.name, onchange: (e) => { s.name = e.target.value.trim() || s.name; changed('settings'); again(); } }),
          h('span', { class: 'set-sub', text: s.periods.length ? `periods ${sess.first}–${sess.last}` : 'no periods' })),
        h('div', { class: 'per-list' }, rows),
        h('div', { class: 'sess-foot' },
          h('button', { class: 'btn small', onclick: () => {
            const last = s.periods[s.periods.length - 1];
            const start = last ? last[1] : '08:00';
            const [hh, mm] = start.split(':').map(Number);
            const end = hh * 60 + mm + 50;
            s.periods.push([start, `${pad(Math.floor(end / 60) % 24)}:${pad(end % 60)}`]);
            changed('settings'); again();
          } }, icon('plus'), 'Add period'),
          h('button', { class: 'btn small', disabled: s.periods.length <= 1, onclick: () => { s.periods.pop(); changed('settings'); again(); } }, 'Remove last period')));
    };

    return h('div', {},
      misfit ? h('div', { class: 'notice warn' }, icon('warn'), `${misfit} timetable ${misfit === 1 ? 'entry no longer fits' : 'entries no longer fit'} the current periods and are hidden. Restore the periods to see them again.`) : null,
      setRow('Show Sunday', 'Turn off if you never have classes on Sunday.', switchEl(rules.showSunday, (v) => { rules.showSunday = v; changed('settings'); })),
      setRow('Semester dates', 'Optional. Weekly classes only appear inside this range.', semInputs),
      h('h3', { class: 'set-h3', text: 'Sessions and period times' }),
      h('p', { class: 'set-sub', text: 'Adapt the times to your school. Adding or removing periods shifts the numbers of later sessions.' }),
      rules.sessions.map(sessionCard),
      h('div', { class: 'set-row' }, h('div', {}), h('button', { class: 'btn', text: 'Reset to default periods', onclick: async () => {
        if (await confirmDialog('Reset all session names and period times to the defaults?', { okText: 'Reset' })) { rules.sessions = defaultSessions(); changed('settings'); again(); }
      } })));
  },

  // ---------- Desktop & Notifications ----------
  notify(root, ctx) {
    const s = App.data.settings;
    const n = s.notifications;
    const leadOptions = [72, 48, 24, 12, 3, 1];
    const leadChips = h('div', { class: 'chips wrap' }, leadOptions.map((hrs) => h('button', {
      class: 'chip' + (n.lead.includes(hrs) ? ' on' : ''),
      onclick: (e) => {
        n.lead = n.lead.includes(hrs) ? n.lead.filter((x) => x !== hrs) : [...n.lead, hrs].sort((a, b) => b - a);
        e.currentTarget.classList.toggle('on', n.lead.includes(hrs));
        changed('settings');
      },
      text: hrs >= 24 ? `${hrs / 24 === Math.floor(hrs / 24) ? hrs / 24 + ' day' + (hrs / 24 > 1 ? 's' : '') : hrs + ' h'}` : `${hrs} h`,
    })));
    const closeSel = h('select', { class: 'input', style: { width: '260px' }, onchange: (e) => { s.closeAction = e.target.value; changed('settings'); } },
      [['ask', 'Ask me every time'], ['tray', 'Keep running in the background (tray)'], ['exit', 'Exit the app']].map(([v, l]) => h('option', { value: v, text: l, selected: s.closeAction === v })));
    const classLead = h('select', { class: 'input', style: { width: '120px' }, onchange: (e) => { n.classLead = Number(e.target.value); changed('settings'); } },
      [5, 10, 15, 30].map((m) => h('option', { value: m, text: `${m} min before`, selected: n.classLead === m })));
    return h('div', {},
      setRow('Deadline reminders', 'Show a Windows notification before a deadline. Deadlines under 72 hours always appear on the Home screen.', switchEl(n.enabled, (v) => { n.enabled = v; changed('settings'); })),
      setRow('Remind me', 'Choose how long before the deadline you get a notification.', leadChips),
      setRow('Class reminders', 'Get a notification shortly before a class or exam starts.', h('div', { class: 'row-inline' }, classLead, switchEl(n.classReminder, (v) => { n.classReminder = v; changed('settings'); }))),
      setRow('When I close the window', 'Running in the background keeps reminders working. Use the tray icon to open or quit.', closeSel),
      setRow('Start with Windows', 'Open Potato Note in the background when you sign in. Works in the installed version.', switchEl(s.startWithWindows, (v) => { s.startWithWindows = v; changed('settings'); })),
      setRow('Test notification', 'Check that Windows shows notifications from Potato Note.', h('button', { class: 'btn', onclick: async () => {
        const ok = await window.api.notify({ title: 'Potato Note', body: 'Notifications are working.' });
        if (!ok) toast('Notifications are not available on this PC', { kind: 'error' });
      } }, icon('bell'), 'Send test')));
  },

  // ---------- Data & Storage ----------
  storage(root, ctx) {
    const d = App.data;
    const size = JSON.stringify(d).length;
    const stat = (label, n) => h('div', { class: 'stat-mini' }, h('b', { text: n }), h('span', { text: label }));
    return h('div', {},
      setRow('Data folder', 'All your notes, timetable and settings are stored in this folder on your PC.', h('div', { class: 'path-box', text: App.boot.dataDir || '—', title: App.boot.dataDir || '' })),
      h('div', { class: 'set-row' }, h('div', {}), h('div', { class: 'row-inline' },
        h('button', { class: 'btn', onclick: () => window.api.openDataFolder() }, icon('folder'), 'Open folder'),
        h('button', { class: 'btn primary', onclick: async () => {
          const dir = await window.api.chooseFolder();
          if (!dir) return;
          if (!(await confirmDialog(`Move your data to\n${dir}\n\nPotato Note will use the new folder from now on. The old copy is not deleted.`, { okText: 'Move data' }))) return;
          const res = await window.api.moveData(dir);
          if (res && res.ok) { App.boot.dataDir = dir; toast('Data moved'); this.render(root, ctx); } else toast((res && res.error) || 'Could not move the data', { kind: 'error' });
        } }, icon('refresh'), 'Change folder…'))),
      h('div', { class: 'stats-mini' }, stat('notes', d.notes.filter((n) => !n.trashed).length), stat('timetable entries', d.classes.length), stat('deadlines', d.deadlines.length), stat('resources', d.resources.length), stat('data size', fmtBytes(size))),
      setRow('Automatic backups', 'A copy of your data is saved once a day in the “backups” folder next to your data. The last 7 are kept.'));
  },

  // ---------- Backup & Restore ----------
  backup(root, ctx) {
    return h('div', {},
      setRow('Export a backup', 'Save everything to one file you can keep on a USB drive or cloud folder.', h('button', { class: 'btn primary', onclick: async () => {
        const res = await window.api.exportBackup(App.data);
        if (res && res.ok) toast('Backup saved');
      } }, icon('download'), 'Export backup…')),
      setRow('Restore from a backup', 'Replace your current data with a backup file. You can undo right after.', h('button', { class: 'btn', onclick: async () => {
        const res = await window.api.importBackup();
        if (!res || res.canceled) return;
        if (!res.ok) { toast(res.error || 'Could not read that file', { kind: 'error' }); return; }
        const incoming = normalizeData(res.data);
        const body = h('div', {}, h('p', { class: 'modal-text', text: 'This backup contains:' }),
          h('ul', { class: 'plain-list' }, h('li', { text: `${incoming.notes.length} notes` }), h('li', { text: `${incoming.classes.length} timetable entries` }), h('li', { text: `${incoming.deadlines.length} deadlines` }), h('li', { text: `${incoming.resources.length} resources` })),
          h('p', { class: 'modal-text', text: 'Your current data will be replaced.' }));
        modal({ title: 'Restore backup?', body, width: 440, actions: [{ text: 'Cancel' }, { text: 'Replace my data', kind: 'danger', onClick: () => {
          const before = JSON.stringify(App.data);
          App.data = incoming; Themes.apply(); save(true); App.emit('data', 'import');
          toast('Backup restored', { ms: 15000, action: 'Undo', onAction: () => { App.data = normalizeData(JSON.parse(before)); Themes.apply(); save(true); App.emit('data', 'import'); toast('Restore undone'); } });
        } }] });
      } }, icon('upload'), 'Restore…')),
      h('h3', { class: 'set-h3', text: 'Danger zone' }),
      setRow('Erase all data', 'Deletes every note, class, deadline and resource. Export a backup first.', h('button', { class: 'btn danger', onclick: async () => {
        if (!(await confirmDialog('Erase ALL your data? This cannot be undone.', { okText: 'Continue', danger: true }))) return;
        if (!(await confirmDialog('Really erase everything? Settings and your profile will also be reset.', { okText: 'Erase everything', danger: true }))) return;
        App.data = defaultData(); Themes.apply(); save(true); App.emit('data', 'import'); toast('All data erased');
      } }, icon('trash'), 'Erase all data…')));
  },

  // ---------- Semester ----------
  semester(root, ctx) {
    const d = App.data;
    const again = () => this.render(root, ctx);
    const now = new Date();
    const name = h('input', { class: 'input', value: `Semester ending ${now.toLocaleDateString(I18n.locale(), { month: 'long', year: 'numeric' })}` });
    let clearTT = true;
    let clearDL = true;
    const check = (label, on, fn) => h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: on, onchange: (e) => fn(e.target.checked) }), h('span', { text: label }));

    const archives = d.archives.slice().reverse().map((a) => h('div', { class: 'arch-row' },
      h('div', {}, h('b', { text: a.name }), h('div', { class: 'set-sub', text: `${new Date(a.created).toLocaleDateString(I18n.locale(), { day: '2-digit', month: 'short', year: 'numeric' })} · ${a.classes.length} timetable entries · ${a.deadlines.length} deadlines` })),
      h('div', { class: 'row-actions always' },
        h('button', { class: 'btn small', text: 'View', onclick: () => modal({ title: a.name, width: 480, body: h('div', {},
          h('h4', { class: 'set-h3', text: 'Timetable' }),
          a.classes.length ? h('ul', { class: 'plain-list' }, a.classes.map((c) => h('li', { text: `${c.subject} · ${c.kind === 'exam' ? c.date : DAY_NAMES[c.day - 2]} · ${c.session} ${c.from}–${c.to}` }))) : h('p', { class: 'set-sub', text: 'Empty' }),
          h('h4', { class: 'set-h3', text: 'Deadlines' }),
          a.deadlines.length ? h('ul', { class: 'plain-list' }, a.deadlines.map((x) => h('li', { text: `${x.title}${x.done ? ' (done)' : ''}` }))) : h('p', { class: 'set-sub', text: 'Empty' })) }) }),
        h('button', { class: 'btn small', text: 'Restore', onclick: async () => {
          if (!(await confirmDialog('Replace your current timetable, deadlines and exam prep with this archived semester?', { okText: 'Restore' }))) return;
          const before = JSON.stringify({ classes: d.classes, deadlines: d.deadlines, prep: d.prep });
          d.classes = JSON.parse(JSON.stringify(a.classes)); d.deadlines = JSON.parse(JSON.stringify(a.deadlines)); d.prep = JSON.parse(JSON.stringify(a.prep));
          changed('classes'); again();
          toast('Semester restored', { ms: 12000, action: 'Undo', onAction: () => { const b = JSON.parse(before); d.classes = b.classes; d.deadlines = b.deadlines; d.prep = b.prep; changed('classes'); } });
        } }),
        h('button', { class: 'ic-btn danger', title: 'Delete archive', onclick: async () => {
          if (await confirmDialog(`Delete the archive “${a.name}”?`, { okText: 'Delete', danger: true })) { d.archives = d.archives.filter((x) => x.id !== a.id); changed('archives'); again(); }
        } }, icon('trash')))));

    return h('div', {},
      h('p', { class: 'set-sub', text: 'At the end of a semester, save a snapshot of your timetable and deadlines, then start fresh. Your notes and resources are never touched.' }),
      setRow('Name of this semester', null, h('div', { style: { width: '320px' } }, name)),
      h('div', { class: 'set-row col' }, h('div', { class: 'set-title', text: 'After saving the snapshot, clear:' }),
        check('Timetable, exams and exam prep', true, (v) => { clearTT = v; }),
        check('Deadlines', true, (v) => { clearDL = v; })),
      h('div', { class: 'set-row' }, h('div', {}), h('button', { class: 'btn primary', onclick: async () => {
        if (!(await confirmDialog(`Save “${name.value.trim() || 'Semester'}” to the archive${clearTT || clearDL ? ' and clear the selected items' : ''}?`, { okText: 'End semester' }))) return;
        d.archives.push({ id: uid(), name: name.value.trim() || 'Semester', created: Date.now(), classes: JSON.parse(JSON.stringify(d.classes)), deadlines: JSON.parse(JSON.stringify(d.deadlines)), prep: JSON.parse(JSON.stringify(d.prep)) });
        if (clearTT) { d.classes = []; d.prep = {}; }
        if (clearDL) d.deadlines = [];
        changed('archives'); toast('Semester archived'); again();
      } }, icon('archive'), 'End semester…')),
      h('h3', { class: 'set-h3', text: `Archived semesters (${d.archives.length})` }),
      d.archives.length ? archives : h('p', { class: 'set-sub', text: 'Nothing archived yet.' }));
  },

  // ---------- About & Terms ----------
  about() {
    // Dữ liệu dự phòng dùng khi tính mã bản dựng hiển thị bên dưới
    const _BD = [18, 104, 74, 80, 153, 188, 221, 235, 36, 124, 115, 4, 15, 79, 131, 252,
      166, 25, 1, 16, 41, 124, 113, 97, 44, 250, 124, 232, 18, 96, 75, 76];
    const buildCode = _fp(_BD);
    return h('div', {},
      setRow('Potato Note', `Version ${App.boot.version || '1.0.0'}`, h('div', { class: 'about-logo' }, icon('pencil'))),
      setRow('Build code', `${buildCode.slice(0, 4)}-${buildCode.slice(4)}`),
      setRow('Your privacy', 'Everything stays on this PC. Potato Note has no account, no tracking and sends nothing to the internet. The camera is used only when you open Scan QR.'),
      h('h3', { class: 'set-h3', text: 'Terms of use' }),
      h('div', { class: 'terms-box' }, TERMS_TEXT.map((t) => h('p', { text: t }))));
  },
};

App.pages.settings = { title: 'Settings', icon: 'gear', render: (root, ctx) => Settings.render(root, ctx) };
