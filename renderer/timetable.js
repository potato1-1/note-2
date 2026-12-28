'use strict';

// =====================================================================
// Trang Timetable
// =====================================================================
const KIND_LABEL = { theory: 'Theory', practice: 'Practice', exam: 'Exam' };
const TT = { weekStart: startOfWeek(new Date()), edit: false, sel: null, clip: null, drag: null, root: null, ctx: null };

const Timetable = {
  overlaps(a, b) { return a.from <= b.to && b.from <= a.to; },

  // Có trùng giờ với mục khác không? (lớp thường trùng lớp thường cùng thứ; bài thi trùng bài thi cùng ngày)
  conflict(c, ignoreId) {
    return App.data.classes.find((o) => {
      if (o.id === ignoreId || o.session !== c.session || !this.overlaps(o, c)) return false;
      if (c.kind === 'exam' || o.kind === 'exam') return c.kind === 'exam' && o.kind === 'exam' && o.date === c.date;
      return o.day === c.day;
    }) || null;
  },

  // Các mục hiển thị trong tuần bắt đầu từ ws
  weekEntries(ws) {
    const we = addDays(ws, 6);
    const sem = App.data.settings.semester;
    const inSem = (!sem.start || isoDate(we) >= sem.start) && (!sem.end || isoDate(ws) <= sem.end);
    const days = Rules.days();
    const exams = App.data.classes.filter((c) => c.kind === 'exam' && c.date >= isoDate(ws) && c.date <= isoDate(we) && Rules.fits(c));
    let regular = inSem ? App.data.classes.filter((c) => c.kind !== 'exam' && Rules.fits(c)) : [];
    // lớp bị bài thi chiếm chỗ thì ẩn trong tuần đó
    regular = regular.filter((c) => !exams.some((x) => x.session === c.session && dayCodeOf(parseDate(x.date)) === c.day && this.overlaps(x, c)));
    return [...regular, ...exams]
      .map((c) => Object.assign({}, c, { day: c.kind === 'exam' ? dayCodeOf(parseDate(c.date)) : c.day }))
      .filter((c) => days.includes(c.day));
  },

  countThisWeek() {
    const list = this.weekEntries(startOfWeek(new Date()));
    const exams = list.filter((c) => c.kind === 'exam').length;
    return { classes: list.length - exams, exams };
  },

  shareAll() {
    const items = App.data.classes.map((c) => {
      const o = { subject: c.subject, room: c.room, day: c.day, session: c.session, from: c.from, to: c.to, kind: c.kind, date: c.date || undefined };
      if (c.kind === 'exam' && App.data.prep[c.id]) o.topics = App.data.prep[c.id].topics.map((t) => t.text);
      return o;
    });
    QRUI.show('Share timetable', { t: 'classes', items }, `${items.length} entries (classes and exams). The other person can add them to their own timetable.`);
  },

  leave() { TT.edit = false; TT.sel = null; TT.drag = null; },

  byId(id) { return App.data.classes.find((c) => c.id === id) || null; },
  cellInfo(el) { return { day: Number(el.dataset.day), session: el.dataset.session, p: Number(el.dataset.p), date: el.dataset.date }; },
  cellUnder(x, y) {
    const el = document.elementsFromPoint(x, y).find((n) => n.classList && n.classList.contains('empty'));
    return el ? this.cellInfo(el) : null;
  },
  rerender() { if (TT.root) this.render(TT.root, TT.ctx); },

  // ----- thao tác trên dữ liệu -----
  // Di chuyển hoặc sao chép lớp c tới ô target {day, session, p, date}
  place(c, target, copy) {
    const len = c.to - c.from + 1;
    const s = Rules.byId(target.session);
    if (!s || target.p < 1 || target.p + len - 1 > s.periods.length) { toast('Not enough periods left in that session', { kind: 'error' }); return false; }
    const n = Object.assign({}, c, { id: copy ? uid() : c.id, session: target.session, from: target.p, to: target.p + len - 1, day: target.day });
    if (c.kind === 'exam') { n.date = target.date; n.day = dayCodeOf(parseDate(n.date)); }
    const clash = this.conflict(n, copy ? null : c.id);
    if (clash) { toast(`That time is already used by ${clash.subject}`, { kind: 'error' }); return false; }
    if (copy) {
      App.data.classes.push(n);
      if (c.kind === 'exam' && App.data.prep[c.id]) App.data.prep[n.id] = JSON.parse(JSON.stringify(App.data.prep[c.id]));
      TT.sel = { kind: 'block', id: n.id };
    } else Object.assign(c, n);
    changed('classes');
    return true;
  },

  remove(c) {
    if (!c) return;
    const index = App.data.classes.indexOf(c);
    if (index < 0) return;
    App.data.classes.splice(index, 1);
    if (TT.sel && TT.sel.id === c.id) TT.sel = null;
    changed('classes');
    toast(`Removed “${c.subject}”`, {
      action: 'Undo',
      onAction: () => { App.data.classes.splice(Math.min(index, App.data.classes.length), 0, c); changed('classes'); },
    });
  },

  copySelected() {
    const c = TT.sel && TT.sel.kind === 'block' ? this.byId(TT.sel.id) : null;
    if (!c) { toast('Click a class first, then press Ctrl+C', { kind: 'error' }); return; }
    TT.clip = JSON.parse(JSON.stringify(c));
    toast(`Copied “${c.subject}”. Click an empty slot and press Ctrl+V.`);
    this.rerender();
  },

  pasteAt(cell) {
    if (!TT.clip) { toast('Nothing copied yet. Select a class and press Ctrl+C.', { kind: 'error' }); return; }
    if (!cell) { toast('Click an empty slot first, then press Ctrl+V', { kind: 'error' }); return; }
    this.place(TT.clip, cell, true);
  },

  duplicateNextDay(c) {
    const days = Rules.days();
    const cur = c.kind === 'exam' ? dayCodeOf(parseDate(c.date)) : c.day;
    const next = days[days.indexOf(cur) + 1];
    if (!next) { toast('There is no next day in this week', { kind: 'error' }); return; }
    this.place(c, { day: next, session: c.session, p: c.from, date: isoDate(addDays(TT.weekStart, next - 2)) }, true);
  },

  // Phím tắt khi đang ở chế độ Edit; trả về true nếu đã xử lý
  handleKey(e) {
    if (!TT.edit || modalStack.length || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || '')) return false;
    const ctrl = e.ctrlKey || e.metaKey;
    if (e.key === 'Escape') {
      if (TT.sel) TT.sel = null; else TT.edit = false;
      this.rerender();
      return true;
    }
    if (ctrl && e.key.toLowerCase() === 'c') { e.preventDefault(); this.copySelected(); return true; }
    if (ctrl && e.key.toLowerCase() === 'v') { e.preventDefault(); this.pasteAt(TT.sel && TT.sel.kind === 'cell' ? TT.sel : null); return true; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && TT.sel && TT.sel.kind === 'block') { e.preventDefault(); this.remove(this.byId(TT.sel.id)); return true; }
    return false;
  },

  // ----- giao diện -----
  render(root, ctx) {
    TT.root = root;
    TT.ctx = ctx;
    const sessions = Rules.enabled();
    const days = Rules.days();
    const ws = TT.weekStart;
    const today = new Date();
    const inCurrentWeek = isoDate(startOfWeek(today)) === isoDate(ws);
    const goWeek = (n) => { TT.weekStart = addDays(TT.weekStart, 7 * n); this.render(root, ctx); };
    const oldWrap = $('.sched-wrap', root);
    const keepScroll = oldWrap ? oldWrap.scrollTop : 0;

    const head = h('div', { class: 'page-head' },
      h('h1', { text: 'Timetable' }),
      h('div', { class: 'week-nav' },
        h('button', { class: 'round small surface', title: 'Previous week', onclick: () => goWeek(-1) }, icon('left')),
        h('button', { class: 'btn small' + (inCurrentWeek ? ' on' : ''), text: 'Today', onclick: () => { TT.weekStart = startOfWeek(new Date()); this.render(root, ctx); } }),
        h('button', { class: 'round small surface', title: 'Next week', onclick: () => goWeek(1) }, icon('right')),
        h('span', { class: 'week-label', text: `${fmtDay(ws)} – ${fmtDayYear(addDays(ws, 6))}` })),
      h('div', { class: 'head-actions' },
        h('button', { class: 'round small surface', title: 'Share by QR code', onclick: () => this.shareAll() }, icon('qr')),
        ctx && ctx.popout ? null : h('button', { class: 'round small surface', title: 'Open in a separate window', onclick: () => window.api.popout('timetable') }, icon('popout'))));

    const tips = TT.edit ? h('div', { class: 'edit-tips' }, icon('edit'),
      ['Double-click an empty slot to add', 'Drag across slots to add several periods', 'Double-click a class to edit', 'Shift + double-click to delete', 'Drag a class to move it (hold Ctrl to copy)', 'Drag the bottom edge to resize', 'Ctrl+C / Ctrl+V to copy and paste', 'Right-click for more']
        .map((t) => h('span', { class: 'tip', text: t }))) : null;

    // ----- lưới -----
    const grid = h('div', { class: 'sched' + (TT.edit ? ' editing' : '') });
    if (!sessions.length) {
      grid.className = 'sched-empty';
      grid.append(emptyState('clock', 'No class sessions are turned on', 'Turn on Morning, Afternoon or Evening in Settings > Timetable Rules.',
        h('button', { class: 'btn primary', text: 'Open Timetable Rules', onclick: () => App.go('settings', 'rules') })));
    } else {
      grid.style.gridTemplateColumns = `66px repeat(${days.length}, minmax(0, 1fr))`;
      const rowDefs = ['46px'];
      const rowOf = {};
      let r = 1;
      sessions.forEach((s) => {
        r++; rowDefs.push('26px');
        rowOf[s.id] = r + 1;
        s.periods.forEach(() => { r++; rowDefs.push('minmax(30px, 1fr)'); });
      });
      grid.style.gridTemplateRows = rowDefs.join(' ');

      const put = (el, row, col, spanR, spanC) => {
        el.style.gridRow = spanR ? `${row} / span ${spanR}` : String(row);
        el.style.gridColumn = spanC ? `${col} / span ${spanC}` : String(col);
        grid.append(el);
        return el;
      };

      put(h('div', { class: 'hcell' }, h('b', { text: 'Period' })), 1, 1);
      days.forEach((d, i) => {
        const date = addDays(ws, d - 2);
        put(h('div', { class: 'hcell' + (sameDay(date, today) ? ' today' : '') },
          h('b', { text: DAY_NAMES[d - 2] }), h('span', { text: `${pad(date.getDate())}/${pad(date.getMonth() + 1)}` })), 1, i + 2);
      });

      let row = 2;
      sessions.forEach((s) => {
        const first = s.periods[0][0];
        const last = s.periods[s.periods.length - 1][1];
        put(h('div', { class: 'section', text: `${s.name} · periods ${s.first}–${s.last} · ${first}–${last}` }), row, 1, 0, days.length + 1);
        s.periods.forEach((p, i) => {
          put(h('div', { class: 'plabel' }, h('b', { text: s.first + i }), h('span', { text: p[0] })), row + 1 + i, 1);
          days.forEach((d, k) => {
            const date = isoDate(addDays(ws, d - 2));
            const sel = TT.sel && TT.sel.kind === 'cell' && TT.sel.day === d && TT.sel.session === s.id && TT.sel.p === i + 1;
            put(h('div', { class: 'empty' + (sel ? ' sel' : ''), dataset: { day: d, session: s.id, p: i + 1, date } }), row + 1 + i, k + 2);
          });
        });
        row += s.periods.length + 1;
      });

      this.weekEntries(ws).forEach((c) => {
        const orig = this.byId(c.id);
        const col = days.indexOf(c.day) + 2;
        const rowStart = rowOf[c.session] + c.from - 1;
        const selected = TT.sel && TT.sel.kind === 'block' && TT.sel.id === c.id;
        const block = h('div', {
          class: 'block k-' + c.kind + (selected ? ' sel' : ''),
          dataset: { id: c.id },
          draggable: TT.edit,
          title: `${c.subject}${c.room ? ' · ' + c.room : ''} · ${Rules.timeRange(c)}`,
        },
        c.kind === 'exam' ? h('span', { class: 'badge', text: 'EXAM' }) : null,
        h('div', { class: 'bname', 'data-user': '', text: c.subject }),
        c.room ? h('div', { class: 'broom', 'data-user': '', text: c.room }) : null,
        TT.edit ? h('div', { class: 'rs', title: 'Drag to change the length' }) : null);
        if (!TT.edit) block.addEventListener('click', () => this.openForm({ item: orig }));
        put(block, rowStart, col, c.to - c.from + 1);
      });
      if (TT.edit) this.wire(grid);
    }

    // ----- chân trang -----
    const legend = h('div', { class: 'legend' }, ['theory', 'practice', 'exam'].map((k) => h('span', { class: 'k-' + k }, h('i'), KIND_LABEL[k])));
    const editBtn = h('button', {
      class: 'fab-edit ' + (TT.edit ? 'on' : ''), title: TT.edit ? 'Done editing' : 'Edit the timetable',
      onclick: () => { TT.edit = !TT.edit; TT.sel = null; this.render(root, ctx); },
    }, icon(TT.edit ? 'check' : 'edit'), h('span', { text: TT.edit ? 'Done' : 'Edit' }));
    const foot = h('div', { class: 'page-foot' }, legend,
      TT.clip && TT.edit ? h('span', { class: 'clip-chip' }, icon('copy'), 'Copied: ', h('b', { 'data-user': '', text: TT.clip.subject })) : null,
      h('div', { class: 'fabs' }, editBtn));

    root.replaceChildren(h('div', { class: 'tt' }, head, tips, h('div', { class: 'sched-wrap' }, grid), foot));
    const wrap = $('.sched-wrap', root);
    if (wrap) wrap.scrollTop = keepScroll;
  },

  // Gắn các thao tác chuột / kéo thả cho chế độ Edit (ủy quyền sự kiện ở mức lưới)
  wire(grid) {
    const markRange = (a, b) => {
      const lo = Math.min(a.p, b.p); const hi = Math.max(a.p, b.p);
      $$('.empty', grid).forEach((el) => {
        const i = this.cellInfo(el);
        el.classList.toggle('range', i.day === a.day && i.session === a.session && i.p >= lo && i.p <= hi);
      });
    };
    const clearMarks = () => $$('.empty.range, .empty.drop-ok, .empty.drop-bad', grid).forEach((el) => el.classList.remove('range', 'drop-ok', 'drop-bad'));

    // chọn ô / lớp
    grid.addEventListener('click', (e) => {
      const b = e.target.closest('.block');
      const c = e.target.closest('.empty');
      if (b) TT.sel = { kind: 'block', id: b.dataset.id };
      else if (c) TT.sel = Object.assign({ kind: 'cell' }, this.cellInfo(c));
      else return;
      $$('.block.sel, .empty.sel', grid).forEach((x) => x.classList.remove('sel'));
      (b || c).classList.add('sel');
    });

    // nhấp đúp: ô trống = thêm, lớp = sửa, Shift = xóa
    grid.addEventListener('dblclick', (e) => {
      const b = e.target.closest('.block');
      if (b) {
        const c = this.byId(b.dataset.id);
        if (!c) return;
        if (e.shiftKey) this.remove(c); else this.openForm({ item: c });
        return;
      }
      const cell = e.target.closest('.empty');
      if (cell) { const i = this.cellInfo(cell); this.openForm({ preset: { day: i.day, session: i.session, from: i.p, to: i.p, date: i.date } }); }
    });

    // kéo chuột qua nhiều ô trống để thêm nhiều tiết một lúc
    grid.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || e.target.closest('.block')) return;
      const cell = e.target.closest('.empty');
      if (!cell) return;
      const start = this.cellInfo(cell);
      let end = start;
      const move = (ev) => {
        const i = this.cellUnder(ev.clientX, ev.clientY);
        if (i && i.day === start.day && i.session === start.session) { end = i; markRange(start, end); }
      };
      const up = () => {
        document.removeEventListener('mousemove', move);
        document.removeEventListener('mouseup', up);
        clearMarks();
        if (end.p !== start.p) {
          this.openForm({ preset: { day: start.day, session: start.session, from: Math.min(start.p, end.p), to: Math.max(start.p, end.p), date: start.date } });
        }
      };
      document.addEventListener('mousemove', move);
      document.addEventListener('mouseup', up);
    });

    // kéo giãn thời lượng bằng cạnh dưới của lớp
    grid.addEventListener('mousedown', (e) => {
      const handle = e.target.closest('.rs');
      if (!handle || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      const block = handle.closest('.block');
      const c = this.byId(block.dataset.id);
      if (!c) return;
      block.draggable = false;
      const s = Rules.byId(c.session);
      const baseRow = Number(block.style.gridRow.split('/')[0]);
      let newTo = c.to;
      const move = (ev) => {
        const i = this.cellUnder(ev.clientX, ev.clientY);
        if (!i || i.session !== c.session) return;
        newTo = clamp(i.p, c.from, s.periods.length);
        block.style.gridRow = `${baseRow} / span ${newTo - c.from + 1}`;
      };
      const up = () => {
        document.removeEventListener('mousemove', move);
        document.removeEventListener('mouseup', up);
        if (newTo !== c.to) {
          const clash = this.conflict(Object.assign({}, c, { to: newTo }), c.id);
          if (clash) { toast(`That time is already used by ${clash.subject}`, { kind: 'error' }); this.rerender(); return; }
          c.to = newTo;
          changed('classes');
        }
      };
      document.addEventListener('mousemove', move);
      document.addEventListener('mouseup', up);
    }, true);

    // kéo thả để di chuyển (giữ Ctrl hoặc Alt để sao chép)
    grid.addEventListener('dragstart', (e) => {
      const b = e.target.closest && e.target.closest('.block');
      if (!b) return;
      const c = this.byId(b.dataset.id);
      const under = this.cellUnder(e.clientX, e.clientY);
      TT.drag = { id: c.id, grab: under && under.session === c.session ? Math.max(0, under.p - c.from) : 0 };
      e.dataTransfer.effectAllowed = 'copyMove';
      e.dataTransfer.setData('text/plain', c.id);
      TT.sel = { kind: 'block', id: c.id };
      setTimeout(() => b.classList.add('dragging'), 0);
    });
    const target = (e) => {
      const i = this.cellUnder(e.clientX, e.clientY);
      const c = TT.drag ? this.byId(TT.drag.id) : null;
      if (!i || !c) return null;
      return { c, cell: Object.assign({}, i, { p: i.session === c.session ? Math.max(1, i.p - TT.drag.grab) : i.p }) };
    };
    grid.addEventListener('dragover', (e) => {
      const t = target(e);
      if (!t) return;
      e.preventDefault();
      const copy = e.ctrlKey || e.altKey;
      e.dataTransfer.dropEffect = copy ? 'copy' : 'move';
      const len = t.c.to - t.c.from + 1;
      const s = Rules.byId(t.cell.session);
      const n = Object.assign({}, t.c, { session: t.cell.session, from: t.cell.p, to: t.cell.p + len - 1, day: t.cell.day, date: t.c.kind === 'exam' ? t.cell.date : null });
      const ok = !!s && n.to <= s.periods.length && !this.conflict(n, copy ? null : t.c.id);
      $$('.empty', grid).forEach((el) => {
        const i = this.cellInfo(el);
        const inside = i.day === t.cell.day && i.session === t.cell.session && i.p >= t.cell.p && i.p <= t.cell.p + len - 1;
        el.classList.toggle('drop-ok', inside && ok);
        el.classList.toggle('drop-bad', inside && !ok);
      });
    });
    grid.addEventListener('drop', (e) => {
      const t = target(e);
      clearMarks();
      if (!t) return;
      e.preventDefault();
      const copy = e.ctrlKey || e.altKey;
      const same = t.c.session === t.cell.session && t.c.from === t.cell.p && (t.c.kind === 'exam' ? t.c.date === t.cell.date : t.c.day === t.cell.day);
      TT.drag = null;
      if (same && !copy) { this.rerender(); return; }
      if (!this.place(t.c, t.cell, copy)) this.rerender();
    });
    grid.addEventListener('dragend', () => { TT.drag = null; clearMarks(); $$('.block.dragging', grid).forEach((b) => b.classList.remove('dragging')); });
    grid.addEventListener('dragleave', (e) => { if (!grid.contains(e.relatedTarget)) clearMarks(); });

    // menu chuột phải
    grid.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const at = { getBoundingClientRect: () => ({ left: e.clientX, top: e.clientY, right: e.clientX, bottom: e.clientY, width: 0, height: 0 }) };
      const b = e.target.closest('.block');
      if (b) {
        const c = this.byId(b.dataset.id);
        TT.sel = { kind: 'block', id: c.id };
        openMenu(at, [
          { icon: 'edit', text: 'Edit…', onClick: () => this.openForm({ item: c }) },
          { icon: 'copy', text: 'Copy', onClick: () => this.copySelected() },
          { icon: 'copy', text: 'Duplicate to next day', onClick: () => this.duplicateNextDay(c) },
          { divider: true },
          { icon: 'trash', text: 'Delete', danger: true, onClick: () => this.remove(c) },
        ]);
        return;
      }
      const cell = e.target.closest('.empty');
      if (!cell) return;
      const i = this.cellInfo(cell);
      TT.sel = Object.assign({ kind: 'cell' }, i);
      const items = [{ icon: 'plus', text: 'Add a class here…', onClick: () => this.openForm({ preset: { day: i.day, session: i.session, from: i.p, to: i.p, date: i.date } }) }];
      if (TT.clip) items.push({ icon: 'copy', text: `Paste “${TT.clip.subject}”`, onClick: () => this.pasteAt(i) });
      openMenu(at, items);
    });
  },

  // Hộp thoại thêm / sửa. opts: { item } để sửa, { preset: {day, session, from, to, date} } khi tạo từ một ô, { kind }
  openForm(opts) {
    const o = opts || {};
    const item = o.item || null;
    const preset = o.preset || null;
    const src = item || preset;
    const editing = !!item;
    const state = { kind: item ? item.kind : (o.kind || 'theory') };

    const dl = h('datalist', { id: 'subject-options' }, subjectList().map((s) => h('option', { value: s })));
    const subject = h('input', { class: 'input', list: 'subject-options', value: item ? item.subject : '', placeholder: 'e.g. Circuit Theory', autofocus: true });
    const room = h('input', { class: 'input', value: item ? item.room : '', placeholder: 'e.g. B3.05' });
    const daySel = h('select', { class: 'input' }, DAY_NAMES.filter((_, i) => Rules.days().includes(i + 2)).map((n) => h('option', { value: String(DAY_NAMES.indexOf(n) + 2), text: n })));
    const dateIn = h('input', { class: 'input', type: 'date', value: (item && item.date) || (preset && preset.date) || isoDate(new Date()) });

    const sessions = Rules.enabled();
    const sessionSel = h('select', { class: 'input' }, sessions.map((s) => h('option', { value: s.id, text: s.name })));
    const fromSel = h('select', { class: 'input' });
    const toSel = h('select', { class: 'input' });
    const timeText = h('div', { class: 'time-text' });
    const msg = h('div', { class: 'msg' });

    const fillPeriods = (keepFrom, keepTo) => {
      const s = Rules.byId(sessionSel.value);
      [fromSel, toSel].forEach((sel) => {
        sel.replaceChildren(...(s ? s.periods.map((p, i) => h('option', { value: String(i + 1), text: `${s.first + i} · ${p[0]}` })) : []));
      });
      if (keepFrom) fromSel.value = String(keepFrom);
      if (keepTo) toSel.value = String(keepTo);
      else if (s) toSel.value = String(Math.min(3, s.periods.length));
      showTime();
    };
    const showTime = () => {
      const s = Rules.byId(sessionSel.value);
      const a = Number(fromSel.value); const b = Number(toSel.value);
      timeText.textContent = !s ? '' : a > b ? 'Check the periods' : `${s.periods[a - 1][0]} – ${s.periods[b - 1][1]}`;
    };

    const dayField = field('Day', daySel);
    const dateField = field('Date', dateIn);
    const syncKind = () => {
      const isExam = state.kind === 'exam';
      dayField.style.display = isExam ? 'none' : '';
      dateField.style.display = isExam ? '' : 'none';
    };
    const kindChips = chipGroup([{ value: 'theory', label: 'Theory' }, { value: 'practice', label: 'Practice' }, { value: 'exam', label: 'Exam' }], state.kind, (v) => { state.kind = v; syncKind(); });

    if (src) {
      if (Rules.byId(src.session)) sessionSel.value = src.session;
      if (src.day && [...daySel.options].some((x) => x.value === String(src.day))) daySel.value = String(src.day);
    }
    sessionSel.addEventListener('change', () => fillPeriods());
    fromSel.addEventListener('change', showTime);
    toSel.addEventListener('change', showTime);
    fillPeriods(src && src.from, src && src.to);
    syncKind();

    const say = (text, kind) => { msg.textContent = text; msg.className = 'msg' + (kind ? ' ' + kind : ''); };

    const build = () => {
      const c = {
        id: item ? item.id : uid(),
        subject: subject.value.trim(),
        room: room.value.trim(),
        kind: state.kind,
        session: sessionSel.value,
        from: Number(fromSel.value),
        to: Number(toSel.value),
        day: Number(daySel.value),
        date: null,
      };
      if (!c.subject) { say('Please enter a subject name.', 'err'); return null; }
      if (!sessions.length || !c.session) { say('Turn on at least one session in Timetable Rules.', 'err'); return null; }
      if (c.from > c.to) { say("'From' period must not be after 'To' period.", 'err'); return null; }
      if (c.kind === 'exam') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIn.value)) { say('Please choose the exam date.', 'err'); return null; }
        c.date = dateIn.value;
        c.day = dayCodeOf(parseDate(c.date));
      }
      const clash = this.conflict(c, item ? item.id : null);
      if (clash) { say(`That time is already used by ${clash.subject}.`, 'err'); return null; }
      return c;
    };

    const actions = editing
      ? [
        { text: 'Delete', kind: 'danger', onClick: () => { this.remove(item); } },
        { text: 'Cancel' },
        {
          text: 'Save', kind: 'primary',
          onClick: () => {
            const c = build();
            if (!c) return false;
            Object.assign(item, c);
            changed('classes');
            return undefined;
          },
        },
      ]
      : [
        { text: preset ? 'Cancel' : 'Close' },
        {
          text: 'Add', kind: 'primary',
          onClick: () => {
            const c = build();
            if (!c) return false;
            App.data.classes.push(c);
            changed('classes');
            if (preset) return undefined; // tạo từ một ô: thêm xong thì đóng
            say(`Added: ${c.subject}`, 'ok');
            subject.value = '';
            room.value = '';
            subject.focus();
            return false; // giữ hộp thoại để thêm tiếp
          },
        },
      ];

    const body = h('div', { class: 'form' },
      dl,
      field('Type', kindChips),
      field('Subject', subject),
      field('Room', room),
      dayField, dateField,
      field('Session', sessionSel),
      h('div', { class: 'row2' }, field('From period', fromSel), field('To period', toSel)),
      timeText, msg);
    [subject, room].forEach((i) => i.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); $('.btn.primary', body.closest('.modal')).click(); }
    }));
    modal({ title: editing ? (state.kind === 'exam' ? 'Edit exam' : 'Edit class') : 'Add to timetable', body, actions, width: 460 });
  },
};

App.pages.timetable = {
  title: 'Timetable', icon: 'calendar',
  render: (root, ctx) => Timetable.render(root, ctx),
  leave: () => Timetable.leave(),
};
