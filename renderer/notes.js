'use strict';

// =====================================================================
// Trang Notes
// =====================================================================
const NS = { view: 'all', q: '', selected: null, ed: null, root: null, ctx: null, sort: 'updated', tbMore: false };
const BLOCK_TAGS = /^(DIV|P|UL|OL|H1|H2|H3|BLOCKQUOTE|PRE|TABLE)$/;
const HILITES = ['#ffe066', '#9be37a', '#7fd4ff', '#ff9ec7', '#ffb454', '#c8a2ff', 'transparent'];
const FONT_SIZES = [['Small', '2'], ['Normal', '3'], ['Large', '5'], ['Huge', '6']];
const TEXT_COLORS = ['#ef5350', '#fb8c00', '#43a047', '#1e88e5', '#8e24aa', '#6d4c41'];

// ---------- Hàm làm việc với trình soạn thảo ----------
function blockOf(node, ed) {
  while (node && node.parentNode !== ed) node = node.parentNode;
  return node && node.nodeType === 1 ? node : null;
}

// Dòng (khối) chứa con trỏ: phần tử khối gần nhất, kể cả khi nằm lồng bên trong
function currentBlock(ed) {
  const sel = window.getSelection();
  if (!sel.rangeCount || !sel.anchorNode || !ed.contains(sel.anchorNode)) return null;
  let n = sel.anchorNode;
  while (n && n !== ed) {
    if (n.nodeType === 1 && /^(DIV|P|LI|H1|H2|H3|BLOCKQUOTE|PRE)$/.test(n.tagName)) return n;
    n = n.parentNode;
  }
  return null;
}

function setCaret(node, offset) {
  const r = document.createRange();
  r.setStart(node, offset);
  r.collapse(true);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(r);
}

function caretAtEnd(el) {
  const r = document.createRange();
  r.selectNodeContents(el);
  r.collapse(false);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(r);
}

function makeCb() {
  const cb = document.createElement('span');
  cb.className = 'cb';
  cb.contentEditable = 'false';
  return cb;
}

function blockText(block) {
  const c = block.cloneNode(true);
  c.querySelectorAll('.cb').forEach((x) => x.remove());
  return c.textContent.replace(/\u200b/g, '');
}

function makeTodo(block) {
  if (block.classList.contains('todo')) return block;
  if (!/^(DIV|P)$/.test(block.tagName)) {
    const div = document.createElement('div');
    div.innerHTML = block.innerHTML;
    block.replaceWith(div);
    block = div;
  }
  block.classList.add('todo');
  block.insertBefore(makeCb(), block.firstChild);
  if (!blockText(block).trim() && !block.querySelector('br')) block.append(document.createElement('br'));
  return block;
}

function unmakeTodo(block) {
  block.classList.remove('todo', 'done');
  block.querySelectorAll('.cb').forEach((x) => x.remove());
  if (!block.textContent && !block.querySelector('br')) block.append(document.createElement('br'));
}

function toggleTodoAtCaret(ed) {
  let block = currentBlock(ed);
  if (!block) { ed.focus(); block = ed.lastElementChild; if (!block) return; caretAtEnd(block); }
  if (block.tagName === 'LI') {
    document.execCommand(block.parentNode.tagName === 'OL' ? 'insertOrderedList' : 'insertUnorderedList');
    document.execCommand('formatBlock', false, 'div'); // dòng vừa ra khỏi danh sách phải có khối riêng
    block = currentBlock(ed);
    if (!block) return;
  }
  // nếu khối tìm được là "hộp chứa" (có danh sách / khối khác bên trong), bọc riêng dòng đang đứng
  if (Array.from(block.children).some((c) => BLOCK_RE.test(c.tagName))) {
    document.execCommand('formatBlock', false, 'div');
    block = currentBlock(ed);
    if (!block || Array.from(block.children).some((c) => BLOCK_RE.test(c.tagName))) return;
  }
  if (block.classList.contains('todo')) {
    unmakeTodo(block);
    caretAtEnd(block);
  } else {
    block = makeTodo(block);
    caretAtEnd(block);
  }
}

function fixTodos(ed) {
  ed.querySelectorAll('.todo').forEach((t) => {
    const cbs = t.querySelectorAll('.cb');
    if (!cbs.length) t.insertBefore(makeCb(), t.firstChild);
    cbs.forEach((c, i) => { c.contentEditable = 'false'; if (i > 0) c.remove(); });
    if (t.firstChild && !t.firstChild.classList?.contains('cb')) {
      const first = t.querySelector('.cb');
      if (first && first !== t.firstChild) t.insertBefore(first, t.firstChild);
    }
  });
}

function ensureBlocks(ed) {
  const stray = Array.from(ed.childNodes).filter((n) => !(n.nodeType === 1 && BLOCK_TAGS.test(n.tagName)));
  if (!stray.length) return;
  const sel = window.getSelection();
  const keep = sel.rangeCount && ed.contains(sel.anchorNode) ? { node: sel.anchorNode, offset: sel.anchorOffset } : null;
  const wrap = document.createElement('div');
  ed.insertBefore(wrap, stray[0]);
  stray.forEach((n) => wrap.append(n));
  if (!wrap.childNodes.length) wrap.append(document.createElement('br'));
  if (keep && ed.contains(keep.node)) { try { setCaret(keep.node, Math.min(keep.offset, keep.node.nodeType === 3 ? keep.node.length : keep.node.childNodes.length)); } catch (e) { /* bỏ qua */ } }
}

// Gõ tắt ở đầu dòng: "[] " thành checkbox, "- " thành danh sách, "1. " danh sách số, "# " tiêu đề, "> " trích dẫn
function markdownShortcuts(ed) {
  const block = currentBlock(ed);
  if (!block || block.classList.contains('todo') || !/^(DIV|P)$/.test(block.tagName)) return false;
  const first = block.firstChild;
  if (!first || first.nodeType !== 3) return false;
  const v = first.nodeValue;
  let m = v.match(/^\s*\[( |x|X)?\]\s/);
  if (m) {
    first.nodeValue = v.slice(m[0].length);
    const t = makeTodo(block);
    if (m[1] && m[1].toLowerCase() === 'x') t.classList.add('done');
    caretAtEnd(t);
    return true;
  }
  const strip = (len) => {
    const rest = v.slice(len);
    if (rest) { first.nodeValue = rest; caretAtEnd(block); return; }
    block.replaceChildren(document.createElement('br')); // dòng trống cần có <br> thì con trỏ mới ở đúng dòng này
    setCaret(block, 0);
  };
  if ((m = v.match(/^[-*•]\s/))) { strip(m[0].length); document.execCommand('insertUnorderedList'); return true; }
  if ((m = v.match(/^1[.)]\s/))) { strip(m[0].length); document.execCommand('insertOrderedList'); return true; }
  if ((m = v.match(/^(#{1,3})\s/))) { strip(m[0].length); document.execCommand('formatBlock', false, 'h' + m[1].length); return true; }
  if ((m = v.match(/^>\s/))) { strip(m[0].length); document.execCommand('formatBlock', false, 'blockquote'); return true; }
  return false;
}

// Làm phẳng các khối lồng nhau (ví dụ danh sách nằm trong thẻ div) thành danh sách các dòng
const BLOCK_RE = /^(UL|OL|H1|H2|H3|BLOCKQUOTE|PRE|HR|DIV|P)$/;
const LEAF_RE = /^(UL|OL|H1|H2|H3|BLOCKQUOTE|PRE|HR)$/;
const BLOCK_SEL = 'ul,ol,h1,h2,h3,blockquote,pre,hr,div,p';
function flatBlocks(root) {
  const out = [];
  Array.from(root.children).forEach((b) => {
    // hộp chứa: có khối khác nằm bên trong (kể cả khi bị bọc bởi thẻ span do trình duyệt sinh ra)
    const nested = !b.classList.contains('todo') && !LEAF_RE.test(b.tagName) && !!b.querySelector(BLOCK_SEL);
    if (!nested) { out.push(b); return; }
    let buf = [];
    const flush = () => {
      if (!buf.length) return;
      const d = document.createElement('div');
      buf.forEach((n) => d.append(n.cloneNode(true)));
      if (d.textContent.trim()) out.push(d);
      buf = [];
    };
    Array.from(b.childNodes).forEach((n) => {
      if (n.nodeType === 1 && (BLOCK_RE.test(n.tagName) || n.querySelector(BLOCK_SEL))) { flush(); out.push(...flatBlocks({ children: [n] })); } else buf.push(n);
    });
    flush();
  });
  return out;
}

function htmlToPlain(html) {
  const d = document.createElement('div');
  d.innerHTML = html;
  const lines = [];
  flatBlocks(d).forEach((b) => {
    if (b.classList.contains('todo')) lines.push(`[${b.classList.contains('done') ? 'x' : ' '}] ${blockText(b).trim()}`);
    else if (/^(UL|OL)$/.test(b.tagName)) Array.from(b.children).forEach((li, i) => lines.push(`${b.tagName === 'OL' ? i + 1 + '.' : '-'} ${li.textContent.trim()}`));
    else lines.push(b.textContent.trim());
  });
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function htmlToMarkdown(html) {
  const d = document.createElement('div');
  d.innerHTML = html;
  const inline = (node) => Array.from(node.childNodes).map((n) => {
    if (n.nodeType === 3) return n.nodeValue;
    if (n.nodeType !== 1 || n.classList.contains('cb')) return '';
    const inner = inline(n);
    if (/^(B|STRONG)$/.test(n.tagName)) return `**${inner}**`;
    if (/^(I|EM)$/.test(n.tagName)) return `*${inner}*`;
    if (/^(S|STRIKE|DEL)$/.test(n.tagName)) return `~~${inner}~~`;
    if (n.tagName === 'A') return `[${inner}](${n.getAttribute('href')})`;
    if (n.tagName === 'BR') return '\n';
    if (n.tagName === 'IMG') return '(image)';
    return inner;
  }).join('');
  const lines = [];
  flatBlocks(d).forEach((b) => {
    const t = b.tagName;
    if (b.classList.contains('todo')) lines.push(`- [${b.classList.contains('done') ? 'x' : ' '}] ${inline(b).trim()}`);
    else if (t === 'UL') Array.from(b.children).forEach((li) => lines.push(`- ${inline(li).trim()}`));
    else if (t === 'OL') Array.from(b.children).forEach((li, i) => lines.push(`${i + 1}. ${inline(li).trim()}`));
    else if (/^H[1-3]$/.test(t)) lines.push(`${'#'.repeat(Number(t[1]))} ${inline(b).trim()}`);
    else if (t === 'BLOCKQUOTE') lines.push(`> ${inline(b).trim()}`);
    else if (t === 'PRE') lines.push('```\n' + b.textContent + '\n```');
    else if (t === 'HR') lines.push('---');
    else lines.push(inline(b).trim());
  });
  const isItem = (l) => /^(- |\d+\. )/.test(l);
  let out = '';
  lines.forEach((l, i) => { out += (i ? (isItem(l) && isItem(lines[i - 1]) ? '\n' : '\n\n') : '') + l; });
  return out.replace(/\n{3,}/g, '\n\n').trim();
}

const wordCount = (text) => (text.trim() ? text.trim().split(/\s+/).length : 0);

// ---------- Truy xuất dữ liệu ----------
const Notes = {
  byId(id) { return App.data.notes.find((n) => n.id === id) || null; },

  inView(n, view) {
    if (view === 'trash') return n.trashed;
    if (n.trashed) return false;
    if (view === 'all') return !n.archived;
    if (view === 'starred') return n.starred;
    if (view === 'archived') return n.archived;
    if (view.startsWith('folder:')) return !n.archived && n.folder === view.slice(7);
    if (view.startsWith('tag:')) return n.tags.includes(view.slice(4));
    return false;
  },

  list() {
    const q = NS.q.trim().toLowerCase();
    return App.data.notes
      .filter((n) => this.inView(n, NS.view))
      .filter((n) => !q || (n.title || '').toLowerCase().includes(q) || textOfHtml(n.html).toLowerCase().includes(q) || n.tags.some((t) => t.includes(q)))
      .sort((a, b) => {
        if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
        if (NS.sort === 'title') return (a.title || 'Untitled').localeCompare(b.title || 'Untitled');
        if (NS.sort === 'created') return b.created - a.created;
        if (NS.sort === 'oldest') return a.updated - b.updated;
        return b.updated - a.updated;
      });
  },

  allTags() {
    const map = new Map();
    App.data.notes.filter((n) => !n.trashed).forEach((n) => n.tags.forEach((t) => map.set(t, (map.get(t) || 0) + 1)));
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  },

  create(opts) {
    const o = opts || {};
    const now = Date.now();
    const note = {
      id: uid(), title: o.title || '', html: o.html || '<div><br></div>',
      folder: o.folder || (NS.view.startsWith('folder:') ? NS.view.slice(7) : null),
      tags: o.tags || (NS.view.startsWith('tag:') ? [NS.view.slice(4)] : []),
      starred: false, archived: false, trashed: false, created: now, updated: now,
    };
    App.data.notes.unshift(note);
    if (NS.view === 'trash' || NS.view === 'archived') NS.view = 'all';
    NS.selected = note.id;
    NS.q = '';
    changed('notes');
    return note;
  },

  purge() {
    const limit = Date.now() - 30 * 86400e3;
    const before = App.data.notes.length;
    App.data.notes = App.data.notes.filter((n) => !(n.trashed && (n.trashedAt || 0) < limit));
    if (App.data.notes.length !== before) save();
  },

  trash(n) {
    n.trashed = true; n.trashedAt = Date.now();
    changed('notes');
    toast('Moved to Trash', { action: 'Undo', onAction: () => { n.trashed = false; changed('notes'); } });
  },

  share(n) {
    const text = htmlToPlain(n.html);
    QRUI.show('Share note', { t: 'note', title: n.title || 'Untitled', text }, 'Only the text and checklist are shared (not images or colors).');
  },

  // ---------- Vẽ ----------
  render(root, ctx) {
    NS.root = root;
    NS.ctx = ctx || {};
    // Cửa sổ nổi: chỉ có trình soạn thảo của một ghi chú
    if (ctx && ctx.noteId) {
      const n = this.byId(ctx.noteId);
      if (NS.ed && document.activeElement === NS.ed && root.contains(NS.ed)) return;
      root.replaceChildren(h('div', { class: 'notes compact' }, n ? this.editorPane(n, true) : emptyState('pencil', 'This note was deleted', 'Close this window.')));
      return;
    }
    // Đang gõ trong trình soạn thảo: chỉ cập nhật cột trái và danh sách, không đụng vào ô gõ
    const typing = NS.ed && root.contains(NS.ed) && document.activeElement === NS.ed;
    const items = this.list();
    if (!NS.selected || !items.some((n) => n.id === NS.selected)) NS.selected = items.length ? items[0].id : null;

    const side = this.side();
    const list = this.listPane(items);
    if (typing && $('.notes .n-side', root)) {
      $('.n-side', root).replaceWith(side);
      $('.n-list', root).replaceWith(list);
      return;
    }
    const sel = NS.selected ? this.byId(NS.selected) : null;
    let editor;
    if (!sel) editor = h('div', { class: 'n-editor' }, emptyState('pencil', NS.view === 'trash' ? 'Trash is empty' : 'No note selected', NS.view === 'trash' ? 'Deleted notes stay here for 30 days.' : 'Create a note to get started.', NS.view === 'trash' ? null : h('button', { class: 'btn primary', onclick: () => this.create() }, icon('plus'), 'New note')));
    else if (App.popouts.includes('note:' + sel.id)) editor = h('div', { class: 'n-editor' }, emptyState('popout', 'Open in a separate window', 'This note is being edited in its own window. Close that window to edit it here.'));
    else editor = this.editorPane(sel, false);
    root.replaceChildren(h('div', { class: 'notes' }, side, list, editor));
  },

  side() {
    const counts = (v) => App.data.notes.filter((n) => this.inView(n, v)).length;
    const view = (id, ic, label) => h('button', {
      class: 'n-view' + (NS.view === id ? ' on' : ''),
      onclick: () => { NS.view = id; NS.selected = null; this.render(NS.root, NS.ctx); },
    }, icon(ic), h('span', { text: label }), h('em', { text: counts(id) }));

    const folders = h('div', { class: 'n-group' },
      h('div', { class: 'n-group-title' }, h('span', { text: 'Folders' }),
        h('button', { class: 'ic-btn small', title: 'New folder', onclick: async () => {
          const name = await promptDialog({ title: 'New folder', label: 'Folder name', okText: 'Create' });
          if (name) { App.data.folders.push({ id: uid(), name }); changed('notes'); }
        } }, icon('plus'))),
      App.data.folders.map((f) => h('div', { class: 'n-view' + (NS.view === 'folder:' + f.id ? ' on' : ''), onclick: () => { NS.view = 'folder:' + f.id; NS.selected = null; this.render(NS.root, NS.ctx); } },
        icon('folder'), h('span', { text: f.name }), h('em', { text: counts('folder:' + f.id) }),
        h('button', { class: 'ic-btn small', title: 'Rename', onclick: async (e) => {
          e.stopPropagation();
          const name = await promptDialog({ title: 'Rename folder', label: 'Folder name', value: f.name, okText: 'Rename' });
          if (name) { f.name = name; changed('notes'); }
        } }, icon('pencil')),
        h('button', { class: 'ic-btn small danger', title: 'Delete folder', onclick: async (e) => {
          e.stopPropagation();
          if (await confirmDialog(`Delete the folder “${f.name}”? Its notes will move to All notes.`, { okText: 'Delete', danger: true })) {
            App.data.notes.forEach((n) => { if (n.folder === f.id) n.folder = null; });
            App.data.folders = App.data.folders.filter((x) => x.id !== f.id);
            if (NS.view === 'folder:' + f.id) NS.view = 'all';
            changed('notes');
          }
        } }, icon('trash'))))
      , App.data.folders.length ? null : h('div', { class: 'n-hint', text: 'No folders yet' }));

    const tags = this.allTags();
    return h('div', { class: 'n-side' },
      h('button', { class: 'btn primary wide', onclick: () => this.create() }, icon('plus'), 'New note'),
      h('div', { class: 'n-group' },
        h('div', { class: 'n-group-title' }, h('span', { text: 'Views' })),
        view('all', 'pencil', 'All notes'), view('starred', 'star', 'Starred'), view('archived', 'archive', 'Archived'), view('trash', 'trash', 'Trash')),
      folders,
      tags.length ? h('div', { class: 'n-group' },
        h('div', { class: 'n-group-title' }, h('span', { text: 'Tags' })),
        tags.map(([t, n]) => h('button', { class: 'n-view' + (NS.view === 'tag:' + t ? ' on' : ''), onclick: () => { NS.view = 'tag:' + t; NS.selected = null; this.render(NS.root, NS.ctx); } }, icon('tag'), h('span', { text: t }), h('em', { text: n })))) : null);
  },

  listPane(items) {
    const search = h('div', { class: 'n-search' }, icon('search'),
      h('input', {
        class: 'n-search-in', placeholder: 'Search notes…', value: NS.q,
        oninput: (e) => { NS.q = e.target.value; this.refreshList(); },
      }));
    const body = h('div', { class: 'n-items' });
    this.fillItems(body, items);
    const sortBtn = h('button', { class: 'ic-btn', title: 'Sort notes', onclick: (e) => openMenu(e.currentTarget, [
      ['updated', 'Last edited (newest)'], ['oldest', 'Last edited (oldest)'], ['created', 'Date created'], ['title', 'Title A–Z'],
    ].map(([k, label]) => ({ icon: NS.sort === k ? 'check' : 'sort', text: label, onClick: () => { NS.sort = k; this.render(NS.root, NS.ctx); } }))) }, icon('sort'));
    const head = h('div', { class: 'n-list-head' }, search, sortBtn,
      NS.view === 'trash' && items.length ? h('button', { class: 'btn small danger', text: 'Empty', title: 'Delete all notes in Trash', onclick: async () => {
        if (await confirmDialog('Permanently delete all notes in Trash? This cannot be undone.', { okText: 'Empty Trash', danger: true })) {
          App.data.notes = App.data.notes.filter((n) => !n.trashed);
          changed('notes');
        }
      } }) : null);
    return h('div', { class: 'n-list' }, head, body);
  },

  fillItems(body, items) {
    body.replaceChildren();
    if (!items.length) {
      body.append(h('div', { class: 'n-none', text: NS.q ? 'No notes match your search.' : 'Nothing here yet.' }));
      return;
    }
    items.forEach((n) => {
      const folder = App.data.folders.find((f) => f.id === n.folder);
      body.append(h('div', {
        class: 'n-item' + (n.id === NS.selected ? ' on' : ''), dataset: { id: n.id },
        onclick: () => { NS.selected = n.id; this.render(NS.root, NS.ctx); },
      },
      h('div', { class: 'n-item-top' }, h('b', { text: n.title || 'Untitled', 'data-user': '' }), n.pinned ? icon('pin', 'filled mini') : null, n.starred ? icon('star', 'filled') : null),
      h('div', { class: 'n-item-prev', 'data-user': '', text: textOfHtml(n.html).slice(0, 90) || 'No additional text' }),
      h('div', { class: 'n-item-meta' }, h('span', { text: fmtAgo(n.updated) }), this.todoChip(n), folder ? h('span', { class: 'chip-t', 'data-user': '', text: folder.name }) : null, n.tags.slice(0, 2).map((t) => h('span', { class: 'chip-t', 'data-user': '', text: '#' + t })))));
    });
  },

  todoChip(n) {
    const total = (n.html.match(/class="todo/g) || []).length;
    if (!total) return null;
    const done = (n.html.match(/class="todo[^"]*\bdone\b/g) || []).length;
    return h('span', { class: 'chip-t todo-chip' + (done === total ? ' all' : '') }, icon('check'), `${done}/${total}`);
  },

  refreshList() {
    const body = $('.n-items', NS.root);
    if (body) this.fillItems(body, this.list());
  },

  // ---------- Khung soạn thảo ----------
  editorPane(note, compact) {
    const inTrash = note.trashed;
    const status = h('span', { class: 'n-saved' });
    const stats = h('span', { class: 'n-count' });
    let savedTimer = null;
    const refreshCount = () => {
      const t = ed.innerText || '';
      stats.textContent = `${wordCount(t)} words · ${t.replace(/\s/g, '').length} characters`;
    };
    const touch = () => {
      note.updated = Date.now();
      save();
      status.textContent = 'Saving…';
      clearTimeout(savedTimer);
      savedTimer = setTimeout(() => { status.textContent = 'All changes saved'; }, 700);
    };

    const title = h('input', {
      class: 'n-title', value: note.title, placeholder: 'Title', disabled: inTrash,
      oninput: (e) => { note.title = e.target.value; touch(); this.refreshList(); },
      onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); ed.focus(); } },
    });

    const ed = h('div', { class: 'editor', contentEditable: inTrash ? 'false' : 'true', spellcheck: true, 'data-placeholder': 'Start typing, or press “To-do” to add a checklist…' });
    ed.innerHTML = note.html || '<div><br></div>';
    fixTodos(ed);
    const updateEmpty = () => { ed.toggleAttribute('data-empty', !ed.textContent.trim() && !ed.querySelector('img,.todo,ul,ol,hr')); };
    updateEmpty();
    NS.ed = ed;

    const onInput = () => {
      markdownShortcuts(ed);
      ensureBlocks(ed);
      fixTodos(ed);
      updateEmpty();
      note.html = ed.innerHTML;
      touch();
      refreshCount();
      this.refreshList();
    };
    ed.addEventListener('input', onInput);
    ed.addEventListener('mousedown', (e) => { if (e.target.closest && e.target.closest('.cb')) e.preventDefault(); });
    ed.addEventListener('click', (e) => {
      const cb = e.target.closest && e.target.closest('.cb');
      if (cb && !inTrash) { cb.parentElement.classList.toggle('done'); onInput(); return; }
      const a = e.target.closest && e.target.closest('a');
      if (a && ed.contains(a)) { e.preventDefault(); window.api.open(a.href); }
    });
    ed.addEventListener('keydown', (e) => {
      const block = currentBlock(ed);
      const sel = window.getSelection();
      // Enter trên một dòng trống trong khối trích dẫn / mã: thoát ra dòng thường
      if (e.key === 'Enter' && !e.shiftKey && block && /^(BLOCKQUOTE|PRE)$/.test(block.tagName) && sel.isCollapsed && !block.textContent.trim()) {
        e.preventDefault();
        document.execCommand('formatBlock', false, 'div');
        onInput();
        return;
      }
      if (!block || !block.classList.contains('todo') || !sel.isCollapsed) return;
      const before = document.createRange();
      before.setStart(block, 0);
      before.setEnd(sel.anchorNode, sel.anchorOffset);
      const atStart = before.toString().replace(/\u200b/g, '') === '';
      if (e.key === 'Backspace' && atStart) { e.preventDefault(); unmakeTodo(block); setCaret(block, 0); onInput(); return; }
      if (e.key === 'Enter' && !e.shiftKey) {
        const empty = !blockText(block).trim();
        const after = document.createRange();
        after.setStart(sel.anchorNode, sel.anchorOffset);
        after.setEndAfter(block.lastChild);
        const atEnd = after.toString().replace(/\u200b/g, '') === '';
        if (empty) { e.preventDefault(); unmakeTodo(block); caretAtEnd(block); onInput(); } else if (atEnd) {
          e.preventDefault();
          const nb = document.createElement('div');
          nb.className = 'todo';
          nb.append(makeCb(), document.createElement('br'));
          block.after(nb);
          setCaret(nb, 1);
          onInput();
        } else {
          setTimeout(() => { const nb = currentBlock(ed); if (nb && nb !== block) nb.classList.remove('done'); onInput(); }, 0);
        }
      }
    });
    // Dán: luôn dán chữ thuần; ảnh thì thu nhỏ rồi chèn
    const insertImage = async (file) => {
      const mime = file.type === 'image/png' && file.size < 400 * 1024 ? 'image/png' : 'image/jpeg';
      const url = await resizeImageFile(file, 1200, mime);
      ed.focus();
      document.execCommand('insertImage', false, url);
      onInput();
    };
    ed.addEventListener('paste', (e) => {
      const files = Array.from(e.clipboardData.files || []).filter((f) => f.type.startsWith('image/'));
      if (files.length) { e.preventDefault(); files.forEach(insertImage); return; }
      const text = e.clipboardData.getData('text/plain');
      if (text) { e.preventDefault(); document.execCommand('insertText', false, text); }
    });
    ed.addEventListener('drop', (e) => {
      const files = Array.from(e.dataTransfer.files || []).filter((f) => f.type.startsWith('image/'));
      if (files.length) { e.preventDefault(); files.forEach(insertImage); }
    });

    // ----- thanh công cụ -----
    const run = (name, val) => { ed.focus(); document.execCommand('styleWithCSS', false, true); document.execCommand(name, false, val); onInput(); };
    const noFocus = (e) => e.preventDefault();
    const btn = (content, label, fn, extra) => h('button', { class: 'tb' + (extra ? ' ' + extra : ''), title: label, onmousedown: noFocus, onclick: fn },
      typeof content === 'string' ? icon(content) : h('b', { text: content.t }));
    const sep = () => h('span', { class: 'tb-sep' });
    const swatches = (colors, cmdName) => h('div', { class: 'swatches' }, colors.map((c) => h('button', {
      class: 'sw' + (c === 'transparent' ? ' none' : ''), style: { background: c === 'transparent' ? '' : c }, title: c === 'transparent' ? 'No highlight' : '',
      onmousedown: noFocus,
      onclick: () => { closeMenu(); run(cmdName, c); },
    })));
    const fileIn = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' }, onchange: (e) => { if (e.target.files[0]) insertImage(e.target.files[0]); e.target.value = ''; } });
    const sel = (label, options, onPick) => h('select', { class: 'tb-sel', title: label, onmousedown: (e) => e.stopPropagation(), onchange: (e) => { onPick(e.target.value); e.target.value = ''; } },
      h('option', { value: '', text: label }), options.map(([text, value]) => h('option', { value, text })));

    let savedRange = null;
    const addLink = async () => {
      const s0 = window.getSelection();
      savedRange = s0.rangeCount && ed.contains(s0.anchorNode) ? s0.getRangeAt(0).cloneRange() : null;
      const url = await promptDialog({ title: 'Add a link', label: 'Web address', placeholder: 'https://…', okText: 'Add link' });
      if (!url) return;
      let u = url.trim();
      if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
      try { const p = new URL(u); if (!/^(https?:|mailto:)$/.test(p.protocol)) throw new Error('x'); } catch (e) { toast('That does not look like a web address', { kind: 'error' }); return; }
      ed.focus();
      if (savedRange) { const s1 = window.getSelection(); s1.removeAllRanges(); s1.addRange(savedRange); }
      if (window.getSelection().isCollapsed) document.execCommand('insertHTML', false, `<a href="${esc(u)}">${esc(u)}</a>`);
      else document.execCommand('createLink', false, u);
      onInput();
    };

    const todoBtn = h('button', { class: 'tb-todo', title: 'Add a checkbox to this line (or type [] and a space)', onmousedown: noFocus, onclick: () => { toggleTodoAtCaret(ed); onInput(); } }, icon('todo'), h('span', { text: 'To-do' }));
    const primary = [
      todoBtn, sep(),
      btn('undo', 'Undo (Ctrl+Z)', () => run('undo')), btn('redo', 'Redo (Ctrl+Y)', () => run('redo')), sep(),
      btn({ t: 'B' }, 'Bold (Ctrl+B)', () => run('bold'), 'b'), btn({ t: 'I' }, 'Italic (Ctrl+I)', () => run('italic'), 'i'), btn({ t: 'U' }, 'Underline (Ctrl+U)', () => run('underline'), 'u'), btn({ t: 'S' }, 'Strikethrough', () => run('strikeThrough'), 's'), sep(),
      sel('Style', [['Normal text', 'div'], ['Title', 'h1'], ['Heading', 'h2'], ['Subheading', 'h3'], ['Quote', 'blockquote'], ['Code block', 'pre']], (v) => run('formatBlock', v)),
      sel('Size', FONT_SIZES, (v) => run('fontSize', v)), sep(),
      btn('ul', 'Bulleted list', () => run('insertUnorderedList')), btn('ol', 'Numbered list', () => run('insertOrderedList')), sep(),
      h('button', { class: 'tb', title: 'Highlight', onmousedown: noFocus, onclick: (e) => openMenu(e.currentTarget, [{ node: swatches(HILITES, 'hiliteColor') }]) }, h('b', { class: 'hl', text: 'A' })),
      h('button', { class: 'tb', title: 'Text color', onmousedown: noFocus, onclick: (e) => openMenu(e.currentTarget, [{ node: swatches(TEXT_COLORS, 'foreColor') }]) }, h('b', { class: 'tc', text: 'A' })), sep(),
      btn('link', 'Add a link', addLink), btn('image', 'Insert image', () => fileIn.click()), fileIn,
    ];
    const extra = [
      btn({ t: 'x₂' }, 'Subscript', () => run('subscript')), btn({ t: 'x²' }, 'Superscript', () => run('superscript')), sep(),
      btn('outdent', 'Decrease indent', () => run('outdent')), btn('indent', 'Increase indent', () => run('indent')), sep(),
      btn('align-left', 'Align left', () => run('justifyLeft')), btn('align-center', 'Align center', () => run('justifyCenter')), btn('align-right', 'Align right', () => run('justifyRight')), sep(),
      btn('hr', 'Insert a divider line', () => run('insertHorizontalRule')), btn('refresh', 'Clear formatting', () => run('removeFormat')),
    ];
    const extraRow = h('div', { class: 'toolbar-extra' + (NS.tbMore ? ' open' : '') }, extra);
    const moreBtn = h('button', { class: 'tb tb-more' + (NS.tbMore ? ' on' : ''), title: 'More formatting', onmousedown: noFocus, onclick: () => {
      NS.tbMore = !NS.tbMore;
      extraRow.classList.toggle('open', NS.tbMore);
      moreBtn.classList.toggle('on', NS.tbMore);
    } }, icon('down'));
    const toolbar = inTrash ? null : h('div', { class: 'toolbar' }, h('div', { class: 'tb-row' }, primary, moreBtn), extraRow);

    // ----- thẻ -----
    const tagRow = h('div', { class: 'n-tags' }, icon('tag'),
      note.tags.map((t) => h('span', { class: 'tag', 'data-user': '' }, '#' + t, inTrash ? null : h('button', { class: 'tag-x', title: 'Remove tag', onclick: () => { note.tags = note.tags.filter((x) => x !== t); touch(); changed('notes'); } }, icon('x')))),
      inTrash ? null : h('input', {
        class: 'tag-in', placeholder: note.tags.length ? 'Add tag' : 'Add a tag and press Enter',
        onkeydown: (e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          const t = e.target.value.trim().replace(/^#/, '').toLowerCase().slice(0, 30);
          if (t && !note.tags.includes(t)) { note.tags.push(t); touch(); changed('notes'); }
          e.target.value = '';
        },
      }));

    // ----- thao tác trên ghi chú -----
    const exportAs = async (ext) => {
      const content = ext === 'md' ? `# ${note.title || 'Untitled'}\n\n${htmlToMarkdown(note.html)}\n` : `${note.title || 'Untitled'}\n\n${htmlToPlain(note.html)}\n`;
      const res = await window.api.saveText({ name: (note.title || 'note').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 60), ext, content });
      if (res && res.ok) toast('Exported');
    };
    const info = () => {
      const total = (note.html.match(/class="todo/g) || []).length;
      const done = (note.html.match(/class="todo[^"]*\bdone\b/g) || []).length;
      const t = textOfHtml(note.html);
      const row = (k, v) => h('div', { class: 'set-row' }, h('div', { class: 'set-title', text: k }), h('div', { class: 'set-sub', text: v }));
      modal({ title: 'Note info', width: 420, body: h('div', {},
        row('Created', new Date(note.created).toLocaleString(I18n.locale())), row('Last edited', new Date(note.updated).toLocaleString(I18n.locale())),
        row('Words', String(wordCount(t))), row('Characters', String(t.length)), row('Checklist', total ? `${done} of ${total} done` : 'No checklist')) });
    };
    const moreMenu = (e) => openMenu(e.currentTarget, [
      { icon: 'copy', text: 'Duplicate', onClick: () => {
        const copy = Object.assign({}, note, { id: uid(), title: (note.title || 'Untitled') + ' (copy)', tags: note.tags.slice(), pinned: false, starred: false, created: Date.now(), updated: Date.now() });
        App.data.notes.unshift(copy); NS.selected = copy.id; changed('notes'); toast('Note duplicated');
      } },
      { icon: 'copy', text: 'Copy as text', onClick: async () => { await window.api.copyText(htmlToPlain(note.html)); toast('Copied'); } },
      { divider: true },
      { icon: 'download', text: 'Export as text (.txt)', onClick: () => exportAs('txt') },
      { icon: 'download', text: 'Export as Markdown (.md)', onClick: () => exportAs('md') },
      { divider: true },
      { icon: 'info', text: 'Note info', onClick: info },
    ]);

    const folder = App.data.folders.find((f) => f.id === note.folder);
    const actions = h('div', { class: 'n-actions' },
      inTrash ? [
        h('button', { class: 'btn small', onclick: () => { note.trashed = false; changed('notes'); } }, icon('refresh'), 'Restore'),
        h('button', { class: 'btn small danger', onclick: async () => {
          if (await confirmDialog('Permanently delete this note?', { okText: 'Delete', danger: true })) { App.data.notes = App.data.notes.filter((n) => n.id !== note.id); changed('notes'); }
        } }, icon('trash'), 'Delete forever'),
      ] : [
        h('button', { class: 'ic-btn' + (note.pinned ? ' on' : ''), title: note.pinned ? 'Unpin' : 'Pin to top', onclick: () => { note.pinned = !note.pinned; changed('notes'); } }, icon('pin', note.pinned ? 'filled' : '')),
        h('button', { class: 'ic-btn' + (note.starred ? ' on' : ''), title: note.starred ? 'Remove star' : 'Star', onclick: () => { note.starred = !note.starred; changed('notes'); } }, icon('star', note.starred ? 'filled' : '')),
        h('button', { class: 'ic-btn', title: 'Move to folder', onclick: (e) => {
          const items = App.data.folders.map((f) => ({ icon: 'folder', text: f.name, onClick: () => { note.folder = f.id; changed('notes'); } }));
          if (items.length) items.push({ divider: true });
          items.push({ icon: 'inbox', text: 'No folder', onClick: () => { note.folder = null; changed('notes'); } });
          items.push({ icon: 'plus', text: 'New folder…', onClick: async () => {
            const name = await promptDialog({ title: 'New folder', label: 'Folder name', okText: 'Create' });
            if (name) { const f = { id: uid(), name }; App.data.folders.push(f); note.folder = f.id; changed('notes'); }
          } });
          openMenu(e.currentTarget, items);
        } }, icon('folder')),
        h('button', { class: 'ic-btn', title: 'Share by QR code', onclick: () => this.share(note) }, icon('qr')),
        compact ? null : h('button', { class: 'ic-btn', title: 'Open in a separate window (stays on top)', onclick: () => window.api.popout('note', note.id) }, icon('popout')),
        h('button', { class: 'ic-btn', title: note.archived ? 'Unarchive' : 'Archive', onclick: () => { note.archived = !note.archived; changed('notes'); toast(note.archived ? 'Archived' : 'Moved back to All notes'); } }, icon('archive')),
        h('button', { class: 'ic-btn danger', title: 'Move to Trash', onclick: () => this.trash(note) }, icon('trash')),
        h('button', { class: 'ic-btn', title: 'More', onclick: moreMenu }, icon('more')),
      ]);

    refreshCount();
    status.textContent = 'All changes saved';
    const pane = h('div', { class: 'n-editor' },
      h('div', { class: 'n-head' }, title),
      h('div', { class: 'n-sub' }, h('div', { class: 'n-meta', text: `Edited ${fmtAgo(note.updated)}${folder ? ' · in ' + folder.name : ''}${inTrash ? ' · in Trash' : ''}` }), actions),
      tagRow, toolbar, ed,
      h('div', { class: 'n-foot' }, stats, status));
    if (!note.title && !note.html.replace(/<[^>]*>/g, '').trim() && !inTrash && !compact) setTimeout(() => title.focus(), 40);
    return pane;
  },
};

App.pages.notes = {
  title: 'Notes', icon: 'pencil',
  render: (root, ctx) => Notes.render(root, ctx),
};
