'use strict';

// =====================================================================
// Đa ngôn ngữ (English / Tiếng Việt)
// Giao diện luôn được dựng bằng tiếng Anh rồi được dịch tại chỗ theo từ điển trong i18n-vi.js.
// Phần tử có thuộc tính data-user (nội dung do người dùng nhập) không bao giờ bị dịch.
// =====================================================================
const I18n = {
  lang: 'en',
  dict: {},
  patterns: [],
  obs: null,

  detect() {
    return (navigator.language || 'en').toLowerCase().startsWith('vi') ? 'vi' : 'en';
  },

  locale() { return this.lang === 'vi' ? 'vi-VN' : 'en-GB'; },

  tr(str) {
    if (this.lang === 'en' || !str) return str;
    const m = str.match(/^(\s*)([\s\S]*?)(\s*)$/);
    const core = m[2];
    if (!core) return str;
    let out = this.dict[core];
    if (out === undefined) {
      for (const [re, rep] of this.patterns) {
        if (re.test(core)) { out = core.replace(re, rep); break; }
      }
    }
    return out === undefined ? str : m[1] + out + m[3];
  },

  skipEl(el) { return !!(el.closest && el.closest('[data-user], .editor, script, style')); },

  attrs(el) {
    for (const a of ['title', 'placeholder', 'data-placeholder', 'aria-label']) {
      const v = el.getAttribute && el.getAttribute(a);
      if (v) { const t = this.tr(v); if (t !== v) el.setAttribute(a, t); }
    }
  },

  apply(root) {
    if (this.lang === 'en' || !root) return;
    if (root.nodeType === 3) {
      if (root.parentElement && !this.skipEl(root.parentElement)) { const t = this.tr(root.nodeValue); if (t !== root.nodeValue) root.nodeValue = t; }
      return;
    }
    if (root.nodeType !== 1 || this.skipEl(root)) return;
    this.attrs(root);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => {
        if (n.nodeType === 1) {
          if (n.hasAttribute('data-user') || n.classList.contains('editor') || /^(SCRIPT|STYLE)$/.test(n.tagName)) return NodeFilter.FILTER_REJECT;
          this.attrs(n);
          return NodeFilter.FILTER_SKIP;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const texts = [];
    while (walker.nextNode()) texts.push(walker.currentNode);
    texts.forEach((n) => { const t = this.tr(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; });
  },

  start() {
    document.documentElement.lang = this.lang;
    if (this.obs || typeof MutationObserver === 'undefined') return;
    const cfg = { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder', 'data-placeholder'] };
    this.obs = new MutationObserver((records) => {
      if (this.lang === 'en') return;
      this.obs.disconnect(); // tránh tự kích hoạt lại bởi chính thay đổi của mình
      try {
        for (const r of records) {
          if (r.type === 'childList') r.addedNodes.forEach((n) => this.apply(n));
          else if (r.type === 'characterData') this.apply(r.target);
          else if (r.type === 'attributes' && !this.skipEl(r.target)) this.attrs(r.target);
        }
      } finally { this.obs.observe(document.body, cfg); }
    });
    this.obs.observe(document.body, cfg);
    this.apply(document.body);
  },

  // Đổi ngôn ngữ: lưu rồi tải lại để mọi cửa sổ dựng lại giao diện bằng ngôn ngữ mới
  async setLang(lang) {
    this.lang = lang;
    App.data.settings.language = lang;
    try { await Promise.resolve(window.api.save(App.data)); } catch (e) { /* bỏ qua */ }
    location.reload();
  },
};
