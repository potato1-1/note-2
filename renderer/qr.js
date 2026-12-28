'use strict';

// =====================================================================
// Bộ tạo mã QR (chế độ byte, phiên bản 1-40, mức sửa lỗi L/M/Q/H)
// =====================================================================
const QR = (() => {
  const ECC_ORD = { L: 0, M: 1, Q: 2, H: 3 };
  const FORMAT_BITS = [1, 0, 3, 2];
  const ECC_PER_BLOCK = [
    [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  ];
  const NUM_BLOCKS = [
    [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
  ];

  const bit = (x, i) => (x >>> i) & 1;

  function numRawDataModules(ver) {
    let r = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      const na = Math.floor(ver / 7) + 2;
      r -= (25 * na - 10) * na - 55;
      if (ver >= 7) r -= 36;
    }
    return r;
  }

  function numDataCodewords(ver, ecc) {
    return Math.floor(numRawDataModules(ver) / 8) - ECC_PER_BLOCK[ecc][ver] * NUM_BLOCKS[ecc][ver];
  }

  function alignPositions(ver) {
    if (ver === 1) return [];
    const na = Math.floor(ver / 7) + 2;
    const step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (na * 2 - 2)) * 2;
    const res = [6];
    for (let pos = ver * 4 + 10; res.length < na; pos -= step) res.splice(1, 0, pos);
    return res;
  }

  function rsMul(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11D);
      z ^= ((y >>> i) & 1) * x;
    }
    return z;
  }

  function rsDivisor(degree) {
    const res = new Array(degree).fill(0);
    res[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < res.length; j++) {
        res[j] = rsMul(res[j], root);
        if (j + 1 < res.length) res[j] ^= res[j + 1];
      }
      root = rsMul(root, 0x02);
    }
    return res;
  }

  function rsRemainder(data, divisor) {
    const res = divisor.map(() => 0);
    for (const b of data) {
      const factor = b ^ res.shift();
      res.push(0);
      divisor.forEach((coef, i) => { res[i] ^= rsMul(coef, factor); });
    }
    return res;
  }

  function addEccAndInterleave(data, ver, ecc) {
    const nb = NUM_BLOCKS[ecc][ver];
    const eccLen = ECC_PER_BLOCK[ecc][ver];
    const raw = Math.floor(numRawDataModules(ver) / 8);
    const numShort = nb - (raw % nb);
    const shortLen = Math.floor(raw / nb);
    const blocks = [];
    const div = rsDivisor(eccLen);
    for (let i = 0, k = 0; i < nb; i++) {
      const dat = data.slice(k, k + shortLen - eccLen + (i < numShort ? 0 : 1));
      k += dat.length;
      const e = rsRemainder(dat, div);
      if (i < numShort) dat.push(0);
      blocks.push(dat.concat(e));
    }
    const out = [];
    for (let i = 0; i < blocks[0].length; i++) {
      blocks.forEach((blk, j) => {
        if (i !== shortLen - eccLen || j >= numShort) out.push(blk[i]);
      });
    }
    return out;
  }

  function utf8(text) {
    if (typeof TextEncoder !== 'undefined') return Array.from(new TextEncoder().encode(text));
    return Array.from(Buffer.from(text, 'utf8'));
  }

  function encode(text, eccName) {
    const ecc = ECC_ORD[eccName || 'M'];
    const bytes = utf8(text);
    let ver = 1;
    for (; ver <= 40; ver++) {
      const ccBits = ver <= 9 ? 8 : 16;
      if (4 + ccBits + bytes.length * 8 <= numDataCodewords(ver, ecc) * 8) break;
    }
    if (ver > 40) throw new Error('too-long');

    // bit buffer
    const bits = [];
    const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(0x4, 4);
    put(bytes.length, ver <= 9 ? 8 : 16);
    bytes.forEach((b) => put(b, 8));
    const cap = numDataCodewords(ver, ecc) * 8;
    put(0, Math.min(4, cap - bits.length));
    put(0, (8 - (bits.length % 8)) % 8);
    for (let pad = 0xEC; bits.length < cap; pad ^= 0xEC ^ 0x11) put(pad, 8);
    const dataCw = [];
    for (let i = 0; i < bits.length; i += 8) {
      let v = 0;
      for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
      dataCw.push(v);
    }
    const all = addEccAndInterleave(dataCw, ver, ecc);

    const size = ver * 4 + 17;
    const modules = Array.from({ length: size }, () => new Array(size).fill(false));
    const isFn = Array.from({ length: size }, () => new Array(size).fill(false));
    const setFn = (x, y, dark) => { modules[y][x] = dark; isFn[y][x] = true; };

    for (let i = 0; i < size; i++) { setFn(6, i, i % 2 === 0); setFn(i, 6, i % 2 === 0); }
    const finder = (x, y) => {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const dist = Math.max(Math.abs(dx), Math.abs(dy));
          const xx = x + dx; const yy = y + dy;
          if (xx >= 0 && xx < size && yy >= 0 && yy < size) setFn(xx, yy, dist !== 2 && dist !== 4);
        }
      }
    };
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    const ap = alignPositions(ver);
    const n = ap.length;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) setFn(ap[i] + dx, ap[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }
    const drawFormat = (mask) => {
      const d = (FORMAT_BITS[ecc] << 3) | mask;
      let rem = d;
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      const b = ((d << 10) | rem) ^ 0x5412;
      for (let i = 0; i <= 5; i++) setFn(8, i, bit(b, i) === 1);
      setFn(8, 7, bit(b, 6) === 1);
      setFn(8, 8, bit(b, 7) === 1);
      setFn(7, 8, bit(b, 8) === 1);
      for (let i = 9; i < 15; i++) setFn(14 - i, 8, bit(b, i) === 1);
      for (let i = 0; i < 8; i++) setFn(size - 1 - i, 8, bit(b, i) === 1);
      for (let i = 8; i < 15; i++) setFn(8, size - 15 + i, bit(b, i) === 1);
      setFn(8, size - 8, true);
    };
    drawFormat(0);
    if (ver >= 7) {
      let rem = ver;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
      const b = (ver << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const a = size - 11 + (i % 3);
        const c = Math.floor(i / 3);
        setFn(a, c, bit(b, i) === 1);
        setFn(c, a, bit(b, i) === 1);
      }
    }

    // đặt dữ liệu theo đường zigzag
    let k = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? size - 1 - vert : vert;
          if (!isFn[y][x] && k < all.length * 8) {
            modules[y][x] = bit(all[k >>> 3], 7 - (k & 7)) === 1;
            k++;
          }
        }
      }
    }

    const applyMask = (mask) => {
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          let inv;
          switch (mask) {
            case 0: inv = (x + y) % 2 === 0; break;
            case 1: inv = y % 2 === 0; break;
            case 2: inv = x % 3 === 0; break;
            case 3: inv = (x + y) % 3 === 0; break;
            case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
            case 5: inv = ((x * y) % 2) + ((x * y) % 3) === 0; break;
            case 6: inv = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0; break;
            default: inv = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0; break;
          }
          if (!isFn[y][x] && inv) modules[y][x] = !modules[y][x];
        }
      }
    };

    // Chọn mặt nạ có điểm phạt (đơn giản hóa) thấp nhất
    const penalty = () => {
      let score = 0;
      for (let y = 0; y < size; y++) {
        for (let pass = 0; pass < 2; pass++) {
          let run = 1;
          for (let x = 1; x < size; x++) {
            const a = pass ? modules[x][y] : modules[y][x];
            const b = pass ? modules[x - 1][y] : modules[y][x - 1];
            if (a === b) { run++; if (run === 5) score += 3; else if (run > 5) score++; } else run = 1;
          }
        }
      }
      let dark = 0;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (modules[y][x]) dark++;
          if (x > 0 && y > 0 && modules[y][x] === modules[y][x - 1] && modules[y][x] === modules[y - 1][x] && modules[y][x] === modules[y - 1][x - 1]) score += 3;
        }
      }
      const total = size * size;
      score += Math.floor(Math.abs(dark * 20 - total * 10) / total) * 10;
      return score;
    };

    let best = 0;
    let bestScore = Infinity;
    for (let m = 0; m < 8; m++) {
      applyMask(m);
      drawFormat(m);
      const p = penalty();
      if (p < bestScore) { bestScore = p; best = m; }
      applyMask(m); // bỏ mặt nạ (áp lại lần nữa là hoàn tác)
    }
    applyMask(best);
    drawFormat(best);
    return { size, modules, version: ver, ecc: eccName || 'M', mask: best };
  }

  // Vẽ ra canvas: luôn chữ đen nền trắng để máy quét đọc tốt, bất kể giao diện sáng/tối
  function draw(canvas, qr, px) {
    const margin = 4;
    const scale = px || 6;
    const total = (qr.size + margin * 2) * scale;
    canvas.width = total;
    canvas.height = total;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, total, total);
    ctx.fillStyle = '#000000';
    for (let y = 0; y < qr.size; y++) {
      for (let x = 0; x < qr.size; x++) {
        if (qr.modules[y][x]) ctx.fillRect((x + margin) * scale, (y + margin) * scale, scale, scale);
      }
    }
    return canvas;
  }

  return { encode, draw, numDataCodewords, ECC_ORD };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = { QR };

// =====================================================================
// Đóng gói dữ liệu chia sẻ: "NOTE1:" + base64url(deflate(JSON))
// =====================================================================
const SHARE_PREFIX = 'NOTE1:';

function bytesToB64url(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlToBytes(str) {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function streamBytes(input, stream) {
  const res = new Response(new Blob([input]).stream().pipeThrough(stream));
  return new Uint8Array(await res.arrayBuffer());
}
async function packShare(obj) {
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  const zipped = await streamBytes(raw, new CompressionStream('deflate-raw'));
  return SHARE_PREFIX + bytesToB64url(zipped);
}
async function unpackShare(text) {
  const t = String(text || '').trim();
  if (!t.startsWith(SHARE_PREFIX)) throw new Error('not-note');
  const raw = await streamBytes(b64urlToBytes(t.slice(SHARE_PREFIX.length)), new DecompressionStream('deflate-raw'));
  return JSON.parse(new TextDecoder().decode(raw));
}
if (typeof module !== 'undefined' && module.exports) Object.assign(module.exports, { packShare, unpackShare });

// =====================================================================
// Nhập dữ liệu nhận được từ mã QR
// =====================================================================
const QRImport = {
  // Trả về { title, detail, apply() } để người dùng xem trước rồi xác nhận
  describe(obj) {
    if (!obj || typeof obj !== 'object') throw new Error('bad');
    switch (obj.t) {
      case 'note': return { title: 'Note', detail: `“${obj.title || 'Untitled'}”`, apply: () => this.applyNote(obj) };
      case 'deadline': return { title: 'Deadline', detail: `“${obj.title}” · ${obj.due ? obj.due.replace('T', ' ') : ''}`, apply: () => this.applyDeadline(obj) };
      case 'link': return { title: 'Link', detail: `${obj.title || obj.url}`, apply: () => this.applyLink(obj) };
      case 'classes': return { title: 'Timetable entries', detail: `${(obj.items || []).length} entries`, apply: () => this.applyClasses(obj) };
      default: throw new Error('bad');
    }
  },

  textToHtml(text) {
    return String(text || '').split('\n').map((line) => {
      const m = line.match(/^\s*\[( |x|X)?\]\s?(.*)$/);
      if (m) {
        const done = m[1] && m[1].toLowerCase() === 'x';
        return `<div class="todo${done ? ' done' : ''}"><span class="cb" contenteditable="false"></span>${esc(m[2]) || '<br>'}</div>`;
      }
      return `<div>${line ? esc(line) : '<br>'}</div>`;
    }).join('');
  },

  applyNote(o) {
    const now = Date.now();
    const note = { id: uid(), title: String(o.title || 'Shared note').slice(0, 200), html: this.textToHtml(o.text), folder: null, tags: ['shared'], starred: false, archived: false, trashed: false, created: now, updated: now };
    App.data.notes.unshift(note);
    changed('notes');
    return { text: 'Note added', page: 'notes', id: note.id };
  },

  applyDeadline(o) {
    if (!o.title || !o.due) throw new Error('bad');
    App.data.deadlines.push({ id: uid(), title: String(o.title).slice(0, 200), type: o.type || 'assignment', subject: o.subject || '', due: o.due, done: false, notes: o.notes || '', notified: [] });
    changed('deadlines');
    return { text: 'Deadline added', page: 'deadlines' };
  },

  applyLink(o) {
    if (!/^(https?:|mailto:)/i.test(o.url || '')) throw new Error('bad');
    App.data.resources.push({ id: uid(), subject: o.subject || '', kind: 'link', title: o.title || o.url, target: o.url });
    changed('resources');
    return { text: 'Link added', page: 'resources' };
  },

  applyClasses(o) {
    let added = 0;
    let skipped = 0;
    for (const it of o.items || []) {
      const c = { id: uid(), subject: String(it.subject || '').slice(0, 120), room: String(it.room || '').slice(0, 60), day: it.day, session: it.session, from: it.from, to: it.to, kind: it.kind, date: it.date || null };
      if (!c.subject || !['theory', 'practice', 'exam'].includes(c.kind) || !Rules.fits(c) || c.from > c.to) { skipped++; continue; }
      if (c.kind === 'exam' && !/^\d{4}-\d{2}-\d{2}$/.test(c.date || '')) { skipped++; continue; }
      if (c.kind === 'exam') c.day = dayCodeOf(parseDate(c.date));
      if (Timetable.conflict(c)) { skipped++; continue; }
      App.data.classes.push(c);
      if (c.kind === 'exam' && Array.isArray(it.topics) && it.topics.length) {
        App.data.prep[c.id] = { topics: it.topics.slice(0, 100).map((t) => ({ id: uid(), text: String(t).slice(0, 200), done: false })) };
      }
      added++;
    }
    changed('classes');
    return { text: `Added ${added} ${added === 1 ? 'entry' : 'entries'}${skipped ? `, skipped ${skipped} (conflict or invalid)` : ''}`, page: 'timetable' };
  },
};

// =====================================================================
// Giao diện: hiện mã QR / quét mã QR
// =====================================================================
const QRUI = {
  async show(title, obj, subtitle) {
    const canvas = h('canvas', { class: 'qr-canvas' });
    const info = h('p', { class: 'qr-info', text: 'Preparing code…' });
    const copyBtn = h('button', { class: 'btn', disabled: true }, icon('copy'), 'Copy code');
    const saveBtn = h('button', { class: 'btn', disabled: true }, icon('download'), 'Save image');
    const body = h('div', { class: 'qr-box' },
      subtitle ? h('p', { class: 'modal-text', text: subtitle }) : null,
      h('div', { class: 'qr-frame' }, canvas),
      info,
      h('div', { class: 'qr-actions' }, copyBtn, saveBtn));
    modal({ title, body, width: 420 });
    try {
      const code = await packShare(obj);
      const qr = QR.encode(code, code.length > 700 ? 'L' : 'M');
      QR.draw(canvas, qr, Math.max(3, Math.min(8, Math.floor(340 / (qr.size + 8)))));
      canvas.style.width = canvas.width + 'px';
      canvas.style.height = canvas.height + 'px';
      info.textContent = 'Scan this with Potato Note on another PC (Scan QR), or copy the code and paste it there.';
      copyBtn.disabled = false;
      saveBtn.disabled = false;
      copyBtn.onclick = async () => { await window.api.copyText(code); toast('Code copied'); };
      saveBtn.onclick = async () => {
        const big = document.createElement('canvas');
        QR.draw(big, qr, 10);
        const res = await window.api.savePng({ dataUrl: big.toDataURL('image/png'), name: 'note-share' });
        if (res && res.ok) toast('Image saved');
      };
    } catch (e) {
      canvas.remove();
      info.textContent = e.message === 'too-long'
        ? 'This is too large for one QR code. Use Export backup, or share a smaller item.'
        : 'Could not create the QR code.';
    }
  },

  scan() {
    let stream = null;
    let raf = 0;
    let stopped = false;
    const result = h('div', { class: 'qr-result' });
    const video = h('video', { class: 'qr-video', autoplay: true, muted: true, playsInline: true });
    const cam = h('div', { class: 'qr-cam' }, video, h('div', { class: 'qr-aim' }));
    const status = h('p', { class: 'qr-info', text: 'Starting camera…' });
    const fileInput = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
    const paste = h('textarea', { class: 'input', rows: 3, placeholder: 'Or paste a share code here (starts with NOTE1:)' });

    const stop = () => {
      stopped = true;
      cancelAnimationFrame(raf);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };

    const handleText = async (text) => {
      try {
        const obj = await unpackShare(text);
        const d = QRImport.describe(obj);
        stop();
        result.replaceChildren(
          h('div', { class: 'qr-found' }, icon('check'), h('div', {}, h('b', { text: d.title }), h('div', { text: d.detail }))),
          h('button', {
            class: 'btn primary',
            text: 'Add to my data',
            onclick: () => {
              try {
                const r = d.apply();
                toast(r.text);
                m.close();
                if (r.page) App.go(r.page);
              } catch (e) { toast('This code could not be imported', { kind: 'error' }); }
            },
          }));
        cam.style.display = 'none';
        return true;
      } catch (e) {
        return false;
      }
    };

    const loop = () => {
      if (stopped) return;
      if (video.readyState >= 2 && window.jsQR) {
        const cv = document.createElement('canvas');
        cv.width = video.videoWidth;
        cv.height = video.videoHeight;
        const ctx = cv.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(video, 0, 0);
        const img = ctx.getImageData(0, 0, cv.width, cv.height);
        const code = window.jsQR(img.data, img.width, img.height);
        if (code && code.data) {
          handleText(code.data).then((ok) => { if (!ok) status.textContent = 'That QR code is not from Potato Note. Keep scanning…'; });
        }
      }
      raf = requestAnimationFrame(() => setTimeout(loop, 120));
    };

    const loadScanner = () => new Promise((resolve, reject) => {
      if (window.jsQR) return resolve();
      const s = document.createElement('script');
      s.src = '../node_modules/jsqr/dist/jsQR.js';
      s.onload = resolve;
      s.onerror = () => reject(new Error('lib'));
      document.head.append(s);
    });

    const startCamera = async () => {
      try {
        await loadScanner();
      } catch (e) {
        status.textContent = 'The scanner component is missing. Run “npm install” once, or paste a share code below.';
        cam.style.display = 'none';
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        video.srcObject = stream;
        status.textContent = 'Hold a Potato Note QR code in front of the camera.';
        loop();
      } catch (e) {
        status.textContent = 'Camera not available. Check Windows camera privacy settings, or choose an image / paste a code.';
        cam.style.display = 'none';
      }
    };

    const fromImage = async (file) => {
      try {
        await loadScanner();
        const url = await readFileAsDataUrl(file);
        const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
        const cv = document.createElement('canvas');
        cv.width = img.width; cv.height = img.height;
        const ctx = cv.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        const d = ctx.getImageData(0, 0, cv.width, cv.height);
        const code = window.jsQR(d.data, d.width, d.height);
        if (!code || !(await handleText(code.data))) status.textContent = 'No Potato Note QR code found in that image.';
      } catch (e) {
        status.textContent = 'That image could not be read.';
      }
    };

    fileInput.addEventListener('change', () => { if (fileInput.files[0]) fromImage(fileInput.files[0]); });
    paste.addEventListener('input', async () => {
      if (paste.value.trim().startsWith(SHARE_PREFIX)) {
        if (!(await handleText(paste.value))) status.textContent = 'That code could not be read.';
      }
    });

    const body = h('div', { class: 'qr-scan' },
      cam, status, result,
      h('div', { class: 'qr-actions' }, h('button', { class: 'btn', onclick: () => fileInput.click() }, icon('image'), 'Choose image…'), fileInput),
      paste);
    const m = modal({ title: 'Scan QR code', body, width: 460, onClose: stop, autofocus: false });
    startCamera();
    return m;
  },
};
