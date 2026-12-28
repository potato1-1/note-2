'use strict';

// =====================================================================
// Trang Resources: tài liệu và liên kết theo môn học
// =====================================================================
const RS = { subject: '__all' };

const Resources = {
  subjects() {
    return Array.from(new Set([...subjectList(), ...App.data.resources.map((r) => r.subject).filter(Boolean)])).sort((a, b) => a.localeCompare(b));
  },

  visible() {
    return App.data.resources.filter((r) => RS.subject === '__all' || (RS.subject === '__general' ? !r.subject : r.subject === RS.subject));
  },

  baseName(p) { return String(p).split(/[\\/]/).filter(Boolean).pop() || p; },

  async open(r) {
    const err = await window.api.open(r.target);
    if (err) toast(`Could not open it: ${err}`, { kind: 'error' });
  },

  remove(r) {
    const i = App.data.resources.indexOf(r);
    if (i < 0) return;
    App.data.resources.splice(i, 1);
    changed('resources');
    toast(`Removed “${r.title}”`, { action: 'Undo', onAction: () => { App.data.resources.splice(Math.min(i, App.data.resources.length), 0, r); changed('resources'); } });
  },

  defaultSubject() { return RS.subject === '__all' || RS.subject === '__general' ? '' : RS.subject; },

  async addFiles(directory) {
    const paths = await window.api.pickFiles({ directory });
    if (!paths.length) return;
    paths.forEach((p) => App.data.resources.push({ id: uid(), subject: this.defaultSubject(), kind: directory ? 'folder' : 'file', title: this.baseName(p), target: p }));
    changed('resources');
    toast(`Added ${paths.length} ${directory ? 'folder' : paths.length === 1 ? 'file' : 'files'}`);
  },

  subjectSelect(value) {
    return h('select', { class: 'input' }, h('option', { value: '', text: 'General (no subject)' }),
      this.subjects().map((s) => h('option', { value: s, text: s, selected: s === value })));
  },

  openLinkForm(item) {
    const editing = !!item;
    const url = h('input', { class: 'input', value: item ? item.target : '', placeholder: 'https://…', autofocus: true });
    const title = h('input', { class: 'input', value: item ? item.title : '', placeholder: 'Optional name' });
    const subject = this.subjectSelect(item ? item.subject : this.defaultSubject());
    const msg = h('div', { class: 'msg' });
    const read = () => {
      let u = url.value.trim();
      if (u && !/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
      let valid = false;
      try {
        const parsed = new URL(u);
        valid = parsed.protocol === 'mailto:' || (/^https?:$/.test(parsed.protocol) && (parsed.hostname.includes('.') || parsed.hostname === 'localhost'));
      } catch (e) { valid = false; }
      if (!valid) { msg.textContent = 'Please enter a valid web address, for example https://example.com'; msg.className = 'msg err'; return null; }
      let name = title.value.trim();
      if (!name) { try { name = new URL(u).hostname.replace(/^www\./, ''); } catch (e) { name = u; } }
      return { target: u, title: name, subject: subject.value };
    };
    const actions = editing
      ? [{ text: 'Cancel' }, { text: 'Save', kind: 'primary', onClick: () => { const v = read(); if (!v) return false; Object.assign(item, v); changed('resources'); } }]
      : [{ text: 'Cancel' }, { text: 'Add link', kind: 'primary', onClick: () => { const v = read(); if (!v) return false; App.data.resources.push(Object.assign({ id: uid(), kind: 'link' }, v)); changed('resources'); } }];
    const body = h('div', { class: 'form' }, field('Web address', url), field('Name', title), field('Subject', subject), msg);
    url.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('.btn.primary', body.closest('.modal')).click(); } });
    modal({ title: editing ? 'Edit link' : 'Add link', body, actions, width: 460 });
  },

  openEditLocal(item) {
    const title = h('input', { class: 'input', value: item.title, autofocus: true });
    const subject = this.subjectSelect(item.subject);
    modal({
      title: 'Edit', width: 440,
      body: h('div', { class: 'form' }, field('Name', title), field('Subject', subject), h('div', { class: 'fld-hint', text: item.target })),
      actions: [{ text: 'Cancel' }, { text: 'Save', kind: 'primary', onClick: () => { item.title = title.value.trim() || item.title; item.subject = subject.value; changed('resources'); } }],
    });
  },

  card(r, showSubject) {
    const ic = r.kind === 'link' ? 'link' : r.kind === 'folder' ? 'folder' : 'file';
    return h('div', { class: 'res-card' },
      h('div', { class: 'res-ic ' + r.kind }, icon(ic)),
      h('div', { class: 'res-main' },
        h('div', { class: 'res-title', text: r.title }),
        h('div', { class: 'res-target', text: r.target, title: r.target }),
        showSubject && r.subject ? subjectChip(r.subject) : null),
      h('div', { class: 'row-actions always' },
        h('button', { class: 'btn small primary', onclick: () => this.open(r) }, icon('popout'), 'Open'),
        h('button', { class: 'ic-btn', title: r.kind === 'link' ? 'Copy link' : 'Copy path', onclick: async () => { await window.api.copyText(r.target); toast('Copied'); } }, icon('copy')),
        r.kind === 'link' ? h('button', { class: 'ic-btn', title: 'Share by QR code', onclick: () => QRUI.show('Share link', { t: 'link', title: r.title, url: r.target, subject: r.subject }, r.title) }, icon('qr')) : null,
        h('button', { class: 'ic-btn', title: 'Edit', onclick: () => (r.kind === 'link' ? this.openLinkForm(r) : this.openEditLocal(r)) }, icon('pencil')),
        h('button', { class: 'ic-btn danger', title: 'Remove', onclick: () => this.remove(r) }, icon('trash'))));
  },

  render(root, ctx) {
    const subjects = this.subjects();
    if (RS.subject !== '__all' && RS.subject !== '__general' && !subjects.includes(RS.subject)) RS.subject = '__all';
    const count = (fn) => App.data.resources.filter(fn).length;
    const item = (key, label, n, color) => h('button', { class: 'n-view' + (RS.subject === key ? ' on' : ''), onclick: () => { RS.subject = key; this.render(root, ctx); } },
      color ? h('i', { class: 'dot', style: { background: color } }) : icon(key === '__all' ? 'grid' : 'inbox'), h('span', { text: label }), h('em', { text: n }));
    const side = h('div', { class: 'res-side' },
      h('div', { class: 'n-group-title' }, h('span', { text: 'Subjects' })),
      item('__all', 'All resources', App.data.resources.length),
      item('__general', 'General', count((r) => !r.subject)),
      subjects.map((s) => item(s, s, count((r) => r.subject === s), subjectColor(s))),
      subjects.length ? null : h('div', { class: 'n-hint', text: 'Subjects come from your Timetable.' }));

    const items = this.visible();
    const title = RS.subject === '__all' ? 'All resources' : RS.subject === '__general' ? 'General' : RS.subject;
    const head = h('div', { class: 'page-head' },
      h('h1', { text: title }),
      h('div', { class: 'head-actions' },
        ctx && ctx.popout ? null : h('button', { class: 'round small surface', title: 'Open in a separate window', onclick: () => window.api.popout('resources') }, icon('popout')),
        h('button', { class: 'btn primary', onclick: () => this.openLinkForm() }, icon('link'), 'Add link'),
        h('button', { class: 'btn', onclick: () => this.addFiles(false) }, icon('file'), 'Add files'),
        h('button', { class: 'btn', onclick: () => this.addFiles(true) }, icon('folder'), 'Add folder')));
    const body = h('div', { class: 'res-list' });
    if (!items.length) body.append(emptyState('book', 'No resources here yet', 'Save links to lecture slides, videos or websites, and files or folders from this PC, grouped by subject.',
      h('button', { class: 'btn primary', onclick: () => this.openLinkForm() }, icon('link'), 'Add your first link')));
    else body.append(...items.map((r) => this.card(r, RS.subject === '__all')));
    root.replaceChildren(h('div', { class: 'res' }, side, h('div', { class: 'res-main-pane' }, head, body)));
  },
};

App.pages.resources = { title: 'Resources', icon: 'book', render: (root, ctx) => Resources.render(root, ctx) };
