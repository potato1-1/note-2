'use strict';

// =====================================================================
// Màn hình chính (Dashboard)
// =====================================================================
const Home = {
  search(q) {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    const out = [];
    App.data.notes.filter((n) => !n.trashed).forEach((n) => {
      if ((n.title || '').toLowerCase().includes(s) || textOfHtml(n.html).toLowerCase().includes(s)) out.push({ ic: 'pencil', kind: 'Note', title: n.title || 'Untitled', sub: textOfHtml(n.html).slice(0, 60), go: () => { NS.view = 'all'; NS.q = ''; NS.selected = n.id; App.go('notes'); } });
    });
    App.data.deadlines.forEach((d) => {
      if (d.title.toLowerCase().includes(s) || (d.subject || '').toLowerCase().includes(s)) out.push({ ic: 'flag', kind: 'Deadline', title: d.title, sub: fmtDateTime(new Date(d.due)), go: () => App.go('deadlines') });
    });
    subjectList().forEach((sub) => {
      if (sub.toLowerCase().includes(s)) out.push({ ic: 'calendar', kind: 'Timetable', title: sub, sub: 'Subject', go: () => App.go('timetable') });
    });
    App.data.resources.forEach((r) => {
      if (r.title.toLowerCase().includes(s) || r.target.toLowerCase().includes(s)) out.push({ ic: r.kind === 'link' ? 'link' : 'file', kind: 'Resource', title: r.title, sub: r.subject || 'General', go: () => { RS.subject = '__all'; App.go('resources'); } });
    });
    Object.entries(App.data.prep).forEach(([examId, p]) => {
      const exam = App.data.classes.find((c) => c.id === examId);
      if (!exam) return;
      p.topics.forEach((t) => {
        if (t.text.toLowerCase().includes(s)) out.push({ ic: 'cap', kind: 'Exam topic', title: t.text, sub: exam.subject, go: () => { EP.selected = examId; App.go('exam'); } });
      });
    });
    return out.slice(0, 12);
  },

  todayItems() {
    const now = new Date();
    const ws = startOfWeek(now);
    const items = Timetable.weekEntries(ws).filter((c) => c.day === dayCodeOf(now))
      .map((c) => ({ time: Rules.startOf(c), end: Rules.endOf(c), title: c.subject, sub: c.room, kind: c.kind }))
      .sort((a, b) => a.time.localeCompare(b.time));
    const due = App.data.deadlines.filter((d) => !d.done && d.due.startsWith(isoDate(now)));
    return { items, due };
  },

  render(root, ctx) {
    const name = App.data.profile.name;
    const now = new Date();

    // ----- tìm kiếm -----
    const results = h('div', { class: 'search-results' });
    const input = h('input', {
      class: 'search-in', placeholder: 'Search notes, deadlines, subjects, resources…', autocomplete: 'off', id: 'home-search',
      oninput: (e) => {
        const list = this.search(e.target.value);
        results.replaceChildren();
        if (e.target.value.trim()) {
          if (!list.length) results.append(h('div', { class: 'sr-none', text: 'Nothing found' }));
          list.forEach((r) => results.append(h('button', { class: 'sr-item', onclick: r.go }, icon(r.ic), h('div', {}, h('b', { text: r.title }), h('span', { text: r.sub })), h('em', { text: r.kind }))));
        }
        results.classList.toggle('open', !!e.target.value.trim());
      },
      onkeydown: (e) => { if (e.key === 'Escape') { e.target.value = ''; results.classList.remove('open'); e.target.blur(); } if (e.key === 'Enter') { const first = $('.sr-item', results); if (first) first.click(); } },
    });
    const search = h('div', { class: 'search' }, icon('search'), input, results);

    // ----- các ô lớn -----
    const week = Timetable.countThisWeek();
    const activeDl = App.data.deadlines.filter((d) => !d.done).length;
    const soon = Reminders.active().length;
    const nextExam = ExamPrep.exams().find((e) => ExamPrep.when(e).days >= 0);
    const tiles = [
      { id: 'timetable', ic: 'calendar', title: 'Timetable', desc: 'Weekly classes and exams', stat: `${week.classes} ${week.classes === 1 ? 'class' : 'classes'} this week` },
      { id: 'notes', ic: 'pencil', title: 'Notes', desc: 'Write, check off and organize', stat: ((c) => `${c} ${c === 1 ? 'note' : 'notes'}`)(App.data.notes.filter((n) => !n.trashed && !n.archived).length) },
      { id: 'deadlines', ic: 'flag', title: 'Deadlines', desc: 'Assignments, labs and essays', stat: activeDl ? `${activeDl} to do${soon ? ` · ${soon} due soon` : ''}` : 'All caught up' },
      { id: 'resources', ic: 'book', title: 'Resources', desc: 'Links and files by subject', stat: `${App.data.resources.length} saved ${App.data.resources.length === 1 ? 'item' : 'items'}` },
      { id: 'exam', ic: 'cap', title: 'Exam Prep', desc: 'Outlines and countdowns', stat: nextExam ? `${nextExam.subject}: ${ExamPrep.when(nextExam).text.toLowerCase()}` : 'No exams yet' },
      { id: 'settings', ic: 'gear', title: 'Settings', desc: 'Themes, backup, reminders', stat: 'Make it yours' },
    ];
    const grid = h('div', { class: 'tiles' });
    const HOT = '1.35fr';
    let cols = 3;
    const setTracks = (c, r) => {
      const rows = Math.ceil(tiles.length / cols);
      grid.style.gridTemplateColumns = Array.from({ length: cols }, (_, i) => (i === c ? HOT : '1fr')).join(' ');
      grid.style.gridTemplateRows = Array.from({ length: rows }, (_, i) => (i === r ? HOT : '1fr')).join(' ');
      grid.style.minHeight = rows >= 3 ? '480px' : '360px';
    };
    tiles.forEach((t, i) => {
      grid.append(h('button', { class: 'tile', onmouseenter: () => setTracks(i % cols, Math.floor(i / cols)), onclick: () => App.go(t.id) },
        h('div', { class: 'tile-ic' }, icon(t.ic)),
        h('h2', { text: t.title }), h('p', { text: t.desc }),
        h('div', { class: 'tile-stat', text: t.stat }),
        icon(t.ic, 'deco')));
    });
    grid.addEventListener('mouseleave', () => setTracks(-1, -1));
    setTracks(-1, -1);
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => {
        const next = grid.clientWidth < 620 ? 2 : 3;
        if (next !== cols) { cols = next; setTracks(-1, -1); }
      }).observe(grid);
    }

    // ----- cột phải -----
    const active = Reminders.active();
    const nextDl = active[0];
    const remCard = h('div', { class: 'stat', style: { '--c': 'var(--violet)' } },
      h('span', { class: 'st', text: 'New reminders' }),
      h('strong', { id: 'n-rem', text: active.length }),
      nextDl
        ? h('div', { class: 'rem-next' },
          h('div', { class: 'rem-title', text: nextDl.title + (nextDl.subject ? ` · ${nextDl.subject}` : '') }),
          h('div', { class: 'rem-clock' + (Reminders.dueMs(nextDl) < Date.now() ? ' over' : ''), id: 'rem-clock', 'data-due': Reminders.dueMs(nextDl), text: (Reminders.dueMs(nextDl) < Date.now() ? 'Overdue ' : '') + countdownClock(Reminders.dueMs(nextDl) - Date.now()) }),
          active.length > 1 ? h('div', { class: 'rem-more' }, active.slice(1, 3).map((d) => h('div', { class: 'rem-line' }, h('span', { text: d.title }), h('em', { 'data-due': Reminders.dueMs(d), text: countdown(Reminders.dueMs(d) - Date.now()) })))) : null)
        : h('div', { class: 'rem-none', text: 'Nothing due in the next 72 hours.' }),
      h('button', { class: 'link', onclick: () => App.go('deadlines') }, 'View details  →'));
    const statCard = (title, n, color, go) => h('div', { class: 'stat', style: { '--c': color } }, h('span', { class: 'st', text: title }), h('strong', { text: n }), h('button', { class: 'link', onclick: go }, 'View details  →'));

    const today = this.todayItems();
    const todayCard = h('div', { class: 'today' },
      h('div', { class: 'today-head' }, h('b', { text: 'Today' }), h('span', { text: fmtDay(now) })),
      today.items.length || today.due.length
        ? [today.items.map((c) => h('div', { class: 'today-row k-' + c.kind }, h('span', { class: 'today-time', text: c.time }), h('div', {}, h('b', { text: c.title }), c.sub ? h('span', { text: c.sub }) : null))),
          today.due.map((d) => h('div', { class: 'today-row due' }, h('span', { class: 'today-time', text: d.due.slice(11) }), h('div', {}, h('b', { text: d.title }), h('span', { text: 'Deadline' }))))]
        : h('div', { class: 'rem-none', text: 'Nothing scheduled today.' }));

    root.replaceChildren(h('div', { class: 'home' },
      h('div', { class: 'home-left' },
        h('div', { class: 'greet' }, h('h1', { text: `${greeting()}${name ? ', ' + name.split(' ').slice(-1)[0] : ''}` }), h('span', { text: fmtDayYear(now) })),
        search, grid),
      h('aside', { class: 'stats' },
        remCard,
        statCard('Classes this week', week.classes, 'var(--blue)', () => App.go('timetable')),
        statCard('Exams this week', week.exams, 'var(--amber)', () => App.go('exam')),
        todayCard)));
  },

  // Đồng hồ đếm ngược trên thẻ nhắc nhở chạy mỗi giây
  tick(root) {
    const clock = $('#rem-clock', root);
    if (clock) {
      const ms = Number(clock.dataset.due) - Date.now();
      clock.textContent = (ms < 0 ? 'Overdue ' : '') + countdownClock(ms);
      clock.classList.toggle('over', ms < 0);
    }
  },
  tickSlow(root) {
    $$('.rem-line em[data-due]', root).forEach((el) => { el.textContent = countdown(Number(el.dataset.due) - Date.now()); });
  },
};

App.pages.home = { title: 'Home', icon: 'home', render: (root, ctx) => Home.render(root, ctx), tick: (root) => Home.tick(root) };
