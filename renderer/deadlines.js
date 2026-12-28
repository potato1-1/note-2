'use strict';

// =====================================================================
// Trang Deadlines (bài tập lớn, báo cáo thí nghiệm, tiểu luận...)
// =====================================================================
const DL_TYPES = [
  { value: 'assignment', label: 'Assignment' },
  { value: 'lab', label: 'Lab report' },
  { value: 'essay', label: 'Essay' },
  { value: 'project', label: 'Project' },
  { value: 'other', label: 'Other' },
];
const DL_STATE = { filter: 'todo', subject: '' };
const dlTypeLabel = (v) => (DL_TYPES.find((t) => t.value === v) || DL_TYPES[4]).label;

// Mỗi môn học một màu cố định để dễ nhận ra
function subjectColor(name) {
  let hash = 0;
  for (const ch of String(name)) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${hash} 65% ${Themes.effectiveMode() === 'dark' ? 68 : 38}%)`;
}

function subjectChip(name) {
  if (!name) return null;
  return h('span', { class: 'chip-s', style: { '--c': subjectColor(name) } }, h('i'), name);
}

const Deadlines = {
  state(d, now) {
    if (d.done) return 'done';
    const ms = Reminders.dueMs(d) - now;
    if (ms < 0) return 'overdue';
    if (ms < 24 * 3600e3) return 'urgent';
    if (ms < REMIND_HOURS * 3600e3) return 'soon';
    return 'later';
  },

  share(d) {
    QRUI.show('Share deadline', { t: 'deadline', title: d.title, type: d.type, subject: d.subject, due: d.due, notes: d.notes }, `“${d.title}”`);
  },

  remove(d) {
    const index = App.data.deadlines.indexOf(d);
    if (index < 0) return;
    App.data.deadlines.splice(index, 1);
    changed('deadlines');
    toast(`Deleted “${d.title}”`, {
      action: 'Undo',
      onAction: () => { App.data.deadlines.splice(Math.min(index, App.data.deadlines.length), 0, d); changed('deadlines'); },
    });
  },

  toggle(d) {
    d.done = !d.done;
    d.doneAt = d.done ? Date.now() : null;
    changed('deadlines');
  },

  row(d, now) {
    const st = this.state(d, now);
    const due = new Date(d.due);
    const ms = Reminders.dueMs(d) - now;
    const badge = st === 'done'
      ? h('span', { class: 'cd done', text: 'Done' })
      : h('span', { class: 'cd ' + st, 'data-due': Reminders.dueMs(d), text: countdown(ms) });
    return h('div', { class: 'dl-row ' + st },
      h('button', { class: 'dl-check' + (d.done ? ' on' : ''), title: d.done ? 'Mark as not done' : 'Mark as done', onclick: () => this.toggle(d) }, icon('check')),
      h('div', { class: 'dl-main' },
        h('div', { class: 'dl-title', text: d.title }),
        h('div', { class: 'dl-meta' },
          h('span', { class: 'chip-t', text: dlTypeLabel(d.type) }),
          subjectChip(d.subject),
          h('span', { class: 'dl-due' }, icon('clock'), fmtDateTime(due)),
          d.notes ? h('span', { class: 'dl-notes', text: d.notes }) : null)),
      badge,
      h('div', { class: 'row-actions' },
        h('button', { class: 'ic-btn', title: 'Edit', onclick: () => this.openForm(d) }, icon('pencil')),
        h('button', { class: 'ic-btn', title: 'Share by QR code', onclick: () => this.share(d) }, icon('qr')),
        h('button', { class: 'ic-btn danger', title: 'Delete', onclick: () => this.remove(d) }, icon('trash'))));
  },

  render(root, ctx) {
    const now = Date.now();
    const all = App.data.deadlines.filter((d) => !DL_STATE.subject || d.subject === DL_STATE.subject);
    const sorted = (list) => list.slice().sort((a, b) => Reminders.dueMs(a) - Reminders.dueMs(b));
    const todo = all.filter((d) => !d.done);
    const overdue = todo.filter((d) => Reminders.dueMs(d) < now);
    const groups = { todo, done: all.filter((d) => d.done), all };
    const tabs = [['todo', 'To do'], ['done', 'Done'], ['all', 'All']];

    const subjects = Array.from(new Set([...subjectList(), ...App.data.deadlines.map((d) => d.subject).filter(Boolean)])).sort();
    const subjectFilter = h('select', {
      class: 'input small', title: 'Filter by subject', style: { width: '170px' },
      onchange: (e) => { DL_STATE.subject = e.target.value; this.render(root, ctx); },
    }, h('option', { value: '', text: 'All subjects' }), subjects.map((s) => h('option', { value: s, text: s, selected: s === DL_STATE.subject })));

    const head = h('div', { class: 'page-head' },
      h('h1', { text: 'Deadlines' }),
      h('div', { class: 'tabs' }, tabs.map(([k, label]) => h('button', {
        class: 'tab' + (DL_STATE.filter === k ? ' on' : ''),
        onclick: () => { DL_STATE.filter = k; this.render(root, ctx); },
      }, label, h('span', { class: 'tab-n' + (k === 'todo' && overdue.length ? ' alert' : ''), text: groups[k].length })))),
      subjects.length ? subjectFilter : null,
      h('div', { class: 'head-actions' },
        ctx && ctx.popout ? null : h('button', { class: 'round small surface', title: 'Open in a separate window', onclick: () => window.api.popout('deadlines') }, icon('popout')),
        h('button', { class: 'btn primary', onclick: () => this.openForm() }, icon('plus'), 'Add deadline')));

    const list = sorted(groups[DL_STATE.filter]);
    if (DL_STATE.filter === 'done') list.reverse();
    const body = h('div', { class: 'dl-list' });
    if (!list.length) {
      const msgs = {
        todo: ['You are all caught up', 'Nothing to do right now. Add assignments, lab reports or essays and Potato Note will remind you.'],
        done: ['Nothing completed yet', 'Tick the circle on a deadline when you finish it.'],
        all: ['No deadlines yet', 'Add your first assignment, lab report or essay.'],
      }[DL_STATE.filter];
      body.append(emptyState('flag', msgs[0], msgs[1], h('button', { class: 'btn primary', onclick: () => this.openForm() }, icon('plus'), 'Add deadline')));
    } else if (DL_STATE.filter === 'todo') {
      const late = list.filter((d) => Reminders.dueMs(d) < now);
      const soon = list.filter((d) => Reminders.dueMs(d) >= now && Reminders.dueMs(d) - now < REMIND_HOURS * 3600e3);
      const later = list.filter((d) => Reminders.dueMs(d) - now >= REMIND_HOURS * 3600e3);
      if (late.length) body.append(h('div', { class: 'group-title danger' }, icon('warn'), 'Overdue'), ...late.map((d) => this.row(d, now)));
      if (soon.length) body.append(h('div', { class: 'group-title warn' }, icon('bell'), `Due within ${REMIND_HOURS} hours`), ...soon.map((d) => this.row(d, now)));
      if (later.length) body.append(h('div', { class: 'group-title' }, 'Later'), ...later.map((d) => this.row(d, now)));
    } else {
      body.append(...list.map((d) => this.row(d, now)));
    }

    root.replaceChildren(h('div', { class: 'dl' }, head, body));
  },

  // Cập nhật đồng hồ đếm ngược mỗi phút mà không vẽ lại cả trang
  tick(root) {
    const now = Date.now();
    $$('.cd[data-due]', root).forEach((el) => { el.textContent = countdown(Number(el.dataset.due) - now); });
  },

  openForm(item) {
    const editing = !!item;
    const tomorrow = addDays(new Date(), 1);
    const dueDate = item ? new Date(item.due) : tomorrow;
    const state = { type: item ? item.type : 'assignment' };

    const title = h('input', { class: 'input', value: item ? item.title : '', placeholder: 'e.g. Lab 3 report', autofocus: true });
    const typeChips = chipGroup(DL_TYPES, state.type, (v) => { state.type = v; });

    const subjects = subjectList();
    const current = item && item.subject && !subjects.includes(item.subject) ? [item.subject] : [];
    const subjectSel = h('select', { class: 'input' },
      h('option', { value: '', text: '— No subject —' }),
      [...subjects, ...current].map((s) => h('option', { value: s, text: s, selected: item && item.subject === s })));
    const subjectHint = subjects.length ? null : h('div', { class: 'fld-hint' },
      'No subjects yet. ', h('a', { href: '#', text: 'Add classes in Timetable', onclick: (e) => { e.preventDefault(); closeAllModals(); App.go('timetable'); } }), ' to link deadlines to a subject.');

    const date = h('input', { class: 'input', type: 'date', value: isoDate(dueDate) });
    const time = h('input', { class: 'input', type: 'time', value: item ? fmtTime(dueDate) : '23:59' });
    const quick = h('div', { class: 'quick' }, [['Today', 0], ['Tomorrow', 1], ['In 1 week', 7]].map(([label, n]) => h('button', {
      type: 'button', class: 'btn small', text: label, onclick: () => { date.value = isoDate(addDays(new Date(), n)); },
    })));
    const notes = h('textarea', { class: 'input', rows: 3, placeholder: 'Optional notes', value: item ? item.notes || '' : '' });
    const msg = h('div', { class: 'msg' });
    const say = (t, k) => { msg.textContent = t; msg.className = 'msg' + (k ? ' ' + k : ''); };

    const read = () => {
      if (!title.value.trim()) { say('Please enter a title.', 'err'); return null; }
      if (!date.value || !time.value) { say('Please choose the due date and time.', 'err'); return null; }
      return { title: title.value.trim(), type: state.type, subject: subjectSel.value, due: `${date.value}T${time.value}`, notes: notes.value.trim() };
    };

    const actions = editing
      ? [
        { text: 'Delete', kind: 'danger', onClick: () => this.remove(item) },
        { text: 'Cancel' },
        { text: 'Save', kind: 'primary', onClick: () => { const v = read(); if (!v) return false; if (v.due !== item.due) item.notified = []; Object.assign(item, v); changed('deadlines'); } },
      ]
      : [
        { text: 'Close' },
        {
          text: 'Add', kind: 'primary',
          onClick: () => {
            const v = read();
            if (!v) return false;
            App.data.deadlines.push(Object.assign({ id: uid(), done: false, notified: [] }, v));
            changed('deadlines');
            say(`Added: ${v.title}`, 'ok');
            title.value = ''; notes.value = '';
            title.focus();
            return false;
          },
        },
      ];

    const body = h('div', { class: 'form' },
      field('Title', title),
      field('Type', typeChips),
      field('Subject', subjectSel, null), subjectHint,
      h('div', { class: 'row2' }, field('Due date', date), field('Time', time)),
      quick,
      field('Notes', notes),
      msg);
    title.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); $('.btn.primary', body.closest('.modal')).click(); }
    });
    modal({ title: editing ? 'Edit deadline' : 'New deadline', body, actions, width: 480 });
  },
};

App.pages.deadlines = {
  title: 'Deadlines', icon: 'flag',
  render: (root, ctx) => Deadlines.render(root, ctx),
  tick: (root) => Deadlines.tick(root),
};
