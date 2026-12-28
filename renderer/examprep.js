'use strict';

// =====================================================================
// Trang Exam Prep: đề cương, tiến độ ôn thi, đếm ngược
// =====================================================================
const EP = { selected: null };

const ExamPrep = {
  exams() {
    return App.data.classes.filter((c) => c.kind === 'exam' && c.date && Rules.fits(c))
      .sort((a, b) => (a.date + (Rules.startOf(a) || '')).localeCompare(b.date + (Rules.startOf(b) || '')));
  },

  startDate(c) { return withTime(parseDate(c.date), Rules.startOf(c) || '00:00'); },

  when(c) {
    const start = this.startDate(c);
    const today = parseDate(isoDate(new Date()));
    const days = Math.round((parseDate(c.date) - today) / 86400e3);
    if (days === 0) return { text: Date.now() > this.startDate(c).getTime() + 3 * 3600e3 ? 'Today (finished)' : `Today at ${fmtTime(start)}`, cls: 'urgent', days };
    if (days === 1) return { text: `Tomorrow at ${fmtTime(start)}`, cls: 'urgent', days };
    if (days > 1) return { text: `In ${days} days`, cls: days <= 7 ? 'soon' : 'later', days };
    return { text: `${-days} ${-days === 1 ? 'day' : 'days'} ago`, cls: 'done', days };
  },

  prep(c) {
    if (!App.data.prep[c.id]) App.data.prep[c.id] = { topics: [] };
    return App.data.prep[c.id];
  },

  progress(c) {
    const p = App.data.prep[c.id];
    const total = p ? p.topics.length : 0;
    const done = p ? p.topics.filter((t) => t.done).length : 0;
    return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
  },

  addTopics(c, text) {
    const lines = String(text).split(/\r?\n/).map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)]|\[[ xX]?\])\s*/, '').trim()).filter(Boolean);
    if (!lines.length) return;
    const p = this.prep(c);
    lines.forEach((t) => p.topics.push({ id: uid(), text: t.slice(0, 200), done: false }));
    changed('prep');
  },

  newStudyNote(c) {
    let folder = App.data.folders.find((f) => f.name === 'Exam Prep');
    if (!folder) { folder = { id: uid(), name: 'Exam Prep' }; App.data.folders.push(folder); }
    const topics = (App.data.prep[c.id] ? App.data.prep[c.id].topics : []).map((t) => `<div class="todo"><span class="cb" contenteditable="false"></span>${esc(t.text)}</div>`).join('');
    NS.view = 'all';
    const note = Notes.create({ title: `${c.subject} – study notes`, html: topics || '<div><br></div>', folder: folder.id, tags: [c.subject.toLowerCase()] });
    NS.selected = note.id;
    App.go('notes');
  },

  render(root, ctx) {
    const exams = this.exams();
    if (!EP.selected || !exams.some((e) => e.id === EP.selected)) {
      const nextUp = exams.find((e) => this.when(e).days >= 0) || exams[exams.length - 1];
      EP.selected = nextUp ? nextUp.id : null;
    }
    const todayStr = isoDate(new Date());
    const upcoming = exams.filter((e) => e.date >= todayStr);
    const past = exams.filter((e) => e.date < todayStr).reverse();

    const card = (e) => {
      const w = this.when(e);
      const pr = this.progress(e);
      return h('button', { class: 'ep-item' + (e.id === EP.selected ? ' on' : ''), onclick: () => { EP.selected = e.id; this.render(root, ctx); } },
        h('div', { class: 'ep-item-top' }, h('b', { text: e.subject }), h('span', { class: 'cd ' + w.cls, text: w.text })),
        h('div', { class: 'ep-item-sub', text: `${fmtDay(parseDate(e.date))} · ${Rules.timeRange(e)}${e.room ? ' · ' + e.room : ''}` }),
        h('div', { class: 'bar' }, h('i', { style: { width: pr.pct + '%' } })),
        h('div', { class: 'ep-item-sub', text: pr.total ? `${pr.done}/${pr.total} topics` : 'No outline yet' }));
    };

    const list = h('div', { class: 'ep-list' },
      h('button', { class: 'btn primary wide', onclick: () => Timetable.openForm({ kind: 'exam' }) }, icon('plus'), 'New exam'),
      upcoming.length ? [h('div', { class: 'n-group-title' }, h('span', { text: 'Upcoming' })), upcoming.map(card)] : null,
      past.length ? [h('div', { class: 'n-group-title' }, h('span', { text: 'Past' })), past.map(card)] : null,
      exams.length ? null : h('div', { class: 'n-hint', text: 'No exams yet.' }));

    const sel = exams.find((e) => e.id === EP.selected);
    let detail;
    if (!sel) {
      detail = h('div', { class: 'ep-detail' }, emptyState('cap', 'Plan your exam prep', 'Add an exam, then build an outline of topics and tick them off as you revise. Your countdown is shown here.',
        h('button', { class: 'btn primary', onclick: () => Timetable.openForm({ kind: 'exam' }) }, icon('plus'), 'Add an exam')));
    } else {
      const w = this.when(sel);
      const pr = this.progress(sel);
      const p = this.prep(sel);
      const topicInput = h('input', {
        class: 'input', placeholder: 'Add a topic and press Enter (paste a list to add many)',
        onkeydown: (e) => { if (e.key === 'Enter' && e.target.value.trim()) { this.addTopics(sel, e.target.value); } },
        onpaste: (e) => {
          const t = e.clipboardData.getData('text/plain');
          if (t.includes('\n')) { e.preventDefault(); this.addTopics(sel, t); }
        },
      });
      const topics = h('div', { class: 'topics' }, p.topics.map((t) => h('div', { class: 'topic' + (t.done ? ' done' : '') },
        h('button', { class: 'dl-check' + (t.done ? ' on' : ''), onclick: () => { t.done = !t.done; changed('prep'); } }, icon('check')),
        h('span', { class: 'topic-text', text: t.text }),
        h('button', { class: 'ic-btn small', title: 'Edit', onclick: async () => {
          const v = await promptDialog({ title: 'Edit topic', value: t.text, okText: 'Save' });
          if (v) { t.text = v; changed('prep'); }
        } }, icon('pencil')),
        h('button', { class: 'ic-btn small danger', title: 'Remove', onclick: () => { p.topics = p.topics.filter((x) => x.id !== t.id); changed('prep'); } }, icon('x')))));

      const res = App.data.resources.filter((r) => r.subject === sel.subject);
      const notes = App.data.notes.filter((n) => !n.trashed && n.tags.includes(sel.subject.toLowerCase()));

      detail = h('div', { class: 'ep-detail' },
        h('div', { class: 'ep-head' },
          h('div', {},
            h('h2', { text: sel.subject }),
            h('div', { class: 'ep-when' }, h('span', { class: 'cd big ' + w.cls, text: w.text }),
              h('span', { class: 'ep-sub', text: `${fmtDayYear(parseDate(sel.date))} · ${Rules.timeRange(sel)}${sel.room ? ' · Room ' + sel.room : ''}` }))),
          h('div', { class: 'head-actions' },
            ctx && ctx.popout ? null : h('button', { class: 'round small surface', title: 'Open in a separate window', onclick: () => window.api.popout('exam') }, icon('popout')),
            h('button', { class: 'btn small', onclick: () => Timetable.openForm({ item: sel }) }, icon('pencil'), 'Edit exam'))),
        h('div', { class: 'ep-card' },
          h('div', { class: 'ep-card-head' }, h('h3', { text: 'Outline & topics' }),
            h('span', { class: 'ep-pct', text: pr.total ? `${pr.pct}% · ${pr.done} of ${pr.total}` : '' }),
            p.topics.length ? h('button', { class: 'btn small', text: pr.done === pr.total ? 'Reset all' : 'Mark all done', onclick: () => { const to = pr.done !== pr.total; p.topics.forEach((t) => { t.done = to; }); changed('prep'); } }) : null),
          p.topics.length ? h('div', { class: 'bar big' }, h('i', { style: { width: pr.pct + '%' } })) : null,
          topics, topicInput),
        h('div', { class: 'ep-two' },
          h('div', { class: 'ep-card' },
            h('div', { class: 'ep-card-head' }, h('h3', { text: 'Study notes' }),
              h('button', { class: 'btn small', onclick: () => this.newStudyNote(sel) }, icon('plus'), 'New study note')),
            notes.length ? notes.map((n) => h('button', { class: 'ep-link', onclick: () => { NS.view = 'all'; NS.selected = n.id; App.go('notes'); } }, icon('pencil'), h('span', { text: n.title || 'Untitled' })))
              : h('div', { class: 'n-hint', text: `Notes tagged #${sel.subject.toLowerCase()} appear here.` })),
          h('div', { class: 'ep-card' },
            h('div', { class: 'ep-card-head' }, h('h3', { text: 'Resources' }),
              h('button', { class: 'btn small', onclick: () => { RS.subject = sel.subject; App.go('resources'); } }, 'Open all')),
            res.length ? res.slice(0, 6).map((r) => h('button', { class: 'ep-link', onclick: () => Resources.open(r) }, icon(r.kind === 'link' ? 'link' : r.kind === 'folder' ? 'folder' : 'file'), h('span', { text: r.title })))
              : h('div', { class: 'n-hint', text: 'No resources saved for this subject.' }))));
      // giữ ô nhập đề cương ở trạng thái sẵn sàng sau khi vẽ lại
      setTimeout(() => { const el = $('.ep-card input.input', root); if (el && EP.focusTopic) { el.focus(); EP.focusTopic = false; } }, 0);
      topicInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') EP.focusTopic = true; });
    }
    root.replaceChildren(h('div', { class: 'ep' }, list, detail));
  },
};

App.pages.exam = { title: 'Exam Prep', icon: 'cap', render: (root, ctx) => ExamPrep.render(root, ctx) };
