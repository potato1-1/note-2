'use strict';

// =====================================================================
// Điều khoản sử dụng (bản ngắn) - mẫu tham khảo, nên được người phát hành xem lại
// =====================================================================
const TERMS_TEXT = [
  'Potato Note – Terms of Use (version 1.0)',
  '1. Your data stays with you. Potato Note keeps everything in a folder on your own computer. There is no account, and the app does not send your notes, timetable or any personal information to any server.',
  '2. You are responsible for your data. Please keep your own backups (Settings > Backup & Restore). Potato Note is provided “as is”, without warranty of any kind. The authors are not liable for lost data, missed deadlines or missed classes.',
  '3. Reminders are a helper, not a guarantee. Notifications depend on your computer being on and on your Windows settings. Always double-check important dates.',
  '4. Use it fairly. Use Potato Note for personal and study purposes, and do not use it to break the law or to harm others. QR codes and backup files can contain your information, so share them carefully.',
  '5. Camera. The camera is used only while the Scan QR window is open. Nothing is recorded or uploaded.',
  '6. Changes. These terms may change in a future version. If they do, you will be asked to accept the new version. By ticking the box you confirm that you have read and agree to these terms.',
];

const Wizard = {
  termsBox() {
    return h('div', { class: 'terms-box' }, TERMS_TEXT.map((t, i) => h(i === 0 ? 'h4' : 'p', { text: t })));
  },

  // Màn hình chỉ cần chấp nhận lại điều khoản (khi bản điều khoản thay đổi)
  termsOnly() {
    return new Promise((resolve) => {
      const root = $('#root');
      const box = h('input', { type: 'checkbox' });
      const go = h('button', { class: 'btn primary', text: 'Accept and continue', disabled: true, onclick: async () => { await window.api.acceptTerms(); root.replaceChildren(); resolve(); } });
      box.addEventListener('change', () => { go.disabled = !box.checked; });
      root.replaceChildren(h('div', { class: 'wiz' }, h('div', { class: 'wiz-card' },
        h('h1', { text: 'Updated terms of use' }), h('p', { class: 'wiz-sub', text: 'Please review and accept the terms to keep using Potato Note.' }),
        this.termsBox(), h('label', { class: 'chk' }, box, h('span', { text: 'I have read and accept the Terms of Use' })),
        h('div', { class: 'wiz-foot' }, go))));
    });
  },

  // Trả về { dir, data }
  run(boot) {
    return new Promise((resolve) => {
      const root = $('#root');
      const st = {
        step: boot.termsAccepted ? 'folder' : 'terms',
        accepted: boot.termsAccepted,
        dir: boot.dataDir || boot.defaultDataDir,
        custom: false,
        name: '',
        mode: 'system',
      };
      st.lang = I18n.lang;
      const draftData = () => {
        const d = defaultData();
        d.profile.name = st.name.trim();
        d.settings.theme.mode = st.mode;
        d.settings.language = st.lang;
        if (st.lang === 'vi') {
          const names = { morning: 'Buổi sáng', afternoon: 'Buổi chiều', evening: 'Buổi tối' };
          d.settings.rules.sessions.forEach((x) => { if (names[x.id]) x.name = names[x.id]; });
        }
        return d;
      };
      const langSwitch = () => h('div', { class: 'seg wiz-lang' }, [['en', 'English'], ['vi', 'Tiếng Việt']].map(([v, label]) => h('button', {
        class: 'seg-btn' + (st.lang === v ? ' on' : ''), 'data-user': '', text: label,
        onclick: () => { st.lang = v; I18n.lang = v; App.data = draftData(); draw(); },
      })));
      const dots = (n) => h('div', { class: 'wiz-dots' }, [0, 1, 2].map((i) => h('i', { class: i === n ? 'on' : i < n ? 'past' : '' })));

      const draw = () => {
        let card;
        if (st.step === 'terms') {
          const box = h('input', { type: 'checkbox', checked: st.accepted });
          const next = h('button', { class: 'btn primary', text: 'Continue', disabled: !st.accepted, onclick: () => { st.step = 'folder'; draw(); } });
          box.addEventListener('change', () => { st.accepted = box.checked; next.disabled = !st.accepted; });
          card = h('div', { class: 'wiz-card' }, dots(0),
            h('div', { class: 'wiz-logo' }, icon('pencil')),
            h('h1', { text: 'Welcome to Potato Note' }),
            h('p', { class: 'wiz-sub', text: 'Your timetable, deadlines and notes in one calm place. First, please read the terms of use.' }),
            boot.problem ? h('div', { class: 'notice warn' }, icon('warn'), boot.problem === 'corrupt' ? 'Your previous data file could not be read. A copy of it was kept next to it.' : 'We could not find your previous data folder.') : null,
            this.termsBox(),
            h('label', { class: 'chk' }, box, h('span', { text: 'I have read and accept the Terms of Use' })),
            h('div', { class: 'wiz-foot' }, next));
        } else if (st.step === 'folder') {
          const pathBox = h('div', { class: 'path-box', text: st.dir, title: st.dir });
          const recommended = boot.dataDir || boot.defaultDataDir;
          const opt = (isCustom, title, sub, path) => h('button', { class: 'wiz-opt' + (st.custom === isCustom ? ' on' : ''), onclick: async () => {
            if (isCustom) {
              const picked = await window.api.chooseFolder();
              if (!picked) return;
              st.dir = picked; st.custom = true;
            } else { st.dir = recommended; st.custom = false; }
            draw();
          } }, h('span', { class: 'radio' }), h('div', {}, h('b', { text: title }), h('div', { class: 'set-sub', text: sub }), path ? h('div', { class: 'wiz-path', text: path }) : null));
          card = h('div', { class: 'wiz-card' }, dots(1),
            h('h1', { text: 'Where should Potato Note keep your data?' }),
            h('p', { class: 'wiz-sub', text: 'Pick a folder for your notes and timetable. A folder inside OneDrive or Google Drive also gives you automatic cloud backup.' }),
            opt(false, 'Recommended folder', 'Created for you if it does not exist.', recommended),
            opt(true, 'Choose another folder…', 'Browse to any folder on this PC.', st.custom ? st.dir : null),
            h('p', { class: 'set-sub', text: 'You can change this later in Settings > Data & Storage.' }),
            h('div', { class: 'wiz-foot' },
              boot.termsAccepted ? null : h('button', { class: 'btn', text: 'Back', onclick: () => { st.step = 'terms'; draw(); } }),
              h('button', { class: 'btn primary', text: 'Continue', onclick: () => { st.step = 'profile'; draw(); } })));
        } else {
          const name = h('input', { class: 'input', value: st.name, placeholder: 'Your name (optional)', autofocus: true, oninput: (e) => { st.name = e.target.value; } });
          const modes = h('div', { class: 'seg' }, [['system', 'System', 'monitor'], ['light', 'Light', 'sun'], ['dark', 'Dark', 'moon']].map(([v, l, ic]) => h('button', {
            class: 'seg-btn' + (st.mode === v ? ' on' : ''),
            onclick: () => { st.mode = v; App.data = draftData(); Themes.apply(); draw(); },
          }, icon(ic), h('span', { text: l }))));
          card = h('div', { class: 'wiz-card' }, dots(2),
            h('h1', { text: 'Almost done' }),
            h('p', { class: 'wiz-sub', text: 'What should we call you? You can change this any time from your profile.' }),
            field('Name', name),
            h('div', { class: 'fld' }, h('span', { class: 'fld-label', text: 'Appearance' }), modes),
            h('div', { class: 'wiz-foot' },
              h('button', { class: 'btn', text: 'Back', onclick: () => { st.step = 'folder'; draw(); } }),
              h('button', { class: 'btn primary', text: 'Start using Potato Note', onclick: async (e) => {
                e.target.disabled = true;
                const res = await window.api.completeSetup({ dir: st.dir, data: draftData() });
                root.replaceChildren();
                resolve({ dir: st.dir, data: res.data });
              } })));
          setTimeout(() => name.focus(), 30);
        }
        card.prepend(langSwitch());
        root.replaceChildren(h('div', { class: 'wiz' }, card));
      };
      App.data = draftData();
      Themes.apply();
      draw();
    });
  },
};
