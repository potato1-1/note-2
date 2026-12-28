'use strict';

// =====================================================================
// Bảng màu: mỗi bảng có bản sáng và bản tối riêng, sinh từ một "hue"
// =====================================================================
const PALETTES = [
  { id: 'violet', name: 'Violet', hue: 252, dark: '#8b7cf6', light: '#6d4fe0' },
  { id: 'ocean', name: 'Ocean', hue: 222, dark: '#5b8def', light: '#2563eb' },
  { id: 'crimson', name: 'Crimson', hue: 348, dark: '#ff4d78', light: '#d6204f' },
  { id: 'coral', name: 'Coral', hue: 12, dark: '#ff7a6b', light: '#e5484d' },
  { id: 'rose', name: 'Rose', hue: 330, dark: '#ff7eb6', light: '#d6336c' },
  { id: 'amber', name: 'Amber', hue: 30, dark: '#ffa31a', light: '#c2570c' },
  { id: 'gold', name: 'Gold', hue: 44, dark: '#ffcf4d', light: '#a16207' },
  { id: 'sunflower', name: 'Sunflower', hue: 56, dark: '#f5e10a', light: '#8a6d00' },
  { id: 'lime', name: 'Lime', hue: 84, dark: '#b6f03c', light: '#4d7c0f' },
  { id: 'matrix', name: 'Matrix', hue: 140, dark: '#22e06a', light: '#15803d' },
  { id: 'mint', name: 'Mint', hue: 160, dark: '#6ee7b7', light: '#059669' },
  { id: 'aqua', name: 'Aqua', hue: 184, dark: '#2de2d6', light: '#0e7490' },
  { id: 'mono', name: 'Mono', hue: 240, sat: 0.35, dark: '#d4d4d8', light: '#27272a' },
];

const FONTS = [
  { value: 'Times New Roman', label: 'Times New Roman' },
  { value: 'Segoe UI', label: 'Segoe UI' },
  { value: 'Georgia', label: 'Georgia' },
  { value: 'Arial', label: 'Arial' },
];

function hslToHex(hh, ss, ll) {
  const s = ss / 100;
  const l = ll / 100;
  const k = (n) => (n + hh / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = (x) => Math.round(255 * x).toString(16).padStart(2, '0');
  return `#${to(f(0))}${to(f(8))}${to(f(4))}`;
}

function luminance(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

function themeVars(p, mode) {
  const hue = p.hue;
  const sat = p.sat == null ? 1 : p.sat;
  const S = (n) => Math.round(n * sat);
  if (mode === 'dark') {
    const accent = p.dark;
    return {
      '--bg': hslToHex(hue, S(16), 8),
      '--sidebar': hslToHex(hue, S(18), 5.5),
      '--surface': hslToHex(hue, S(14), 12.5),
      '--surface-hover': hslToHex(hue, S(14), 16.5),
      '--line': hslToHex(hue, S(12), 20),
      '--text': '#f2f2f7',
      '--muted': hslToHex(hue, S(9), 66),
      '--accent': accent,
      '--on-accent': luminance(accent) > 0.45 ? '#15151c' : '#ffffff',
      '--blue': '#60a5fa', '--amber': '#fbbf24', '--violet': '#a78bfa', '--green': '#4ade80',
      '--danger': '#ef4444', '--danger-text': '#ff6b6b', '--danger-dark': '#7f1d1d',
      '--shadow': 'rgba(0,0,0,.45)',
    };
  }
  const accent = p.light;
  return {
    '--bg': hslToHex(hue, S(28), 96),
    '--sidebar': hslToHex(hue, S(24), 92),
    '--surface': '#ffffff',
    '--surface-hover': hslToHex(hue, S(32), 97),
    '--line': hslToHex(hue, S(18), 85),
    '--text': '#1b1b25',
    '--muted': hslToHex(hue, S(10), 40),
    '--accent': accent,
    '--on-accent': luminance(accent) > 0.45 ? '#15151c' : '#ffffff',
    '--blue': '#2563eb', '--amber': '#b45309', '--violet': '#7c3aed', '--green': '#15803d',
    '--danger': '#dc2626', '--danger-text': '#dc2626', '--danger-dark': '#fee2e2',
    '--shadow': 'rgba(60,60,90,.18)',
  };
}

const Themes = {
  palette(id) { return PALETTES.find((p) => p.id === id) || PALETTES[0]; },

  effectiveMode() {
    const m = App.data.settings.theme.mode;
    if (m === 'light' || m === 'dark') return m;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  },

  apply() {
    const t = App.data.settings.theme;
    const mode = this.effectiveMode();
    const p = this.palette(mode === 'dark' ? t.dark : t.light);
    const vars = themeVars(p, mode);
    const root = document.documentElement;
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
    root.style.setProperty('--accent-light', `color-mix(in srgb, ${vars['--accent']} 78%, white)`);
    root.style.setProperty('--glow', `color-mix(in srgb, ${vars['--accent']} 35%, transparent)`);
    root.style.setProperty('--font', `"${App.data.settings.font}", "Times New Roman", Times, serif`);
    root.dataset.mode = mode;
    root.style.colorScheme = mode;
    try {
      window.api.setTitleBar({ color: vars['--sidebar'], symbolColor: vars['--muted'] });
    } catch (e) { /* bỏ qua */ }
  },

  watchSystem() {
    if (!window.matchMedia) return;
    window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
      if (App.data.settings.theme.mode === 'system') this.apply();
    });
  },

  // Bộ chọn giao diện: chế độ (System / Light / Dark) + lưới thẻ màu giống mẫu
  picker() {
    const wrap = h('div', { class: 'theme-picker' });
    let editing = this.effectiveMode();

    const draw = () => {
      const t = App.data.settings.theme;
      wrap.replaceChildren();

      const modes = [
        { v: 'system', label: 'System', ic: 'monitor' },
        { v: 'light', label: 'Light', ic: 'sun' },
        { v: 'dark', label: 'Dark', ic: 'moon' },
      ];
      wrap.append(h('div', { class: 'set-row' },
        h('div', {}, h('div', { class: 'set-title', text: 'Appearance' }), h('div', { class: 'set-sub', text: 'System follows your Windows light or dark setting (default).' })),
        h('div', { class: 'seg' }, modes.map((m) => h('button', {
          class: 'seg-btn' + (t.mode === m.v ? ' on' : ''),
          onclick: () => { t.mode = m.v; if (m.v !== 'system') editing = m.v; else editing = this.effectiveMode(); this.apply(); changed('theme'); draw(); },
        }, icon(m.ic), h('span', { text: m.label }))))));

      wrap.append(h('div', { class: 'set-row' },
        h('div', {}, h('div', { class: 'set-title', text: 'Color theme' }), h('div', { class: 'set-sub', text: 'Light and dark mode each remember their own theme.' })),
        h('div', { class: 'seg' }, ['light', 'dark'].map((m) => h('button', {
          class: 'seg-btn' + (editing === m ? ' on' : ''),
          onclick: () => { editing = m; draw(); },
        }, icon(m === 'light' ? 'sun' : 'moon'), h('span', { text: m === 'light' ? 'Light themes' : 'Dark themes' }))))));

      const current = editing === 'dark' ? t.dark : t.light;
      const grid = h('div', { class: 'theme-grid' });
      PALETTES.forEach((p) => {
        const v = themeVars(p, editing);
        const card = h('button', {
          class: 'theme-card' + (p.id === current ? ' on' : ''),
          onclick: () => {
            if (editing === 'dark') t.dark = p.id; else t.light = p.id;
            this.apply(); changed('theme'); draw();
          },
        },
        h('div', { class: 'theme-prev', style: { background: v['--bg'], borderColor: v['--accent'] } },
          h('span', { style: { background: v['--accent'] } }),
          h('span', { style: { background: v['--accent'] } }),
          h('span', { style: { background: v['--accent'] } }),
          h('i', { style: { background: v['--surface'] } })),
        h('div', { class: 'theme-name' }, h('span', { text: p.name }), h('span', { class: 'radio' })));
        grid.append(card);
      });
      wrap.append(grid);

      wrap.append(h('div', { class: 'set-row' },
        h('div', {}, h('div', { class: 'set-title', text: 'Font' }), h('div', { class: 'set-sub', text: 'Used across the whole app.' })),
        h('select', {
          class: 'input', style: { width: '220px' },
          onchange: (e) => { App.data.settings.font = e.target.value; this.apply(); changed('theme'); },
        }, FONTS.map((f) => h('option', { value: f.value, text: f.label, selected: f.value === App.data.settings.font })))));
    };
    draw();
    return wrap;
  },
};
