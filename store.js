// Lưu trữ dữ liệu trên đĩa. Không phụ thuộc Electron nên kiểm tra riêng được.
const fs = require('fs');
const path = require('path');

const DATA_FILE = 'note-data.json';
const CONFIG_FILE = 'config.json';

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

// ---------- cấu hình khởi động (nằm cố định trong %APPDATA%\NoteApp) ----------
function readConfig(bootDir) {
  try {
    const file = path.join(bootDir, CONFIG_FILE);
    if (fs.existsSync(file)) {
      const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (cfg && typeof cfg === 'object') return cfg;
    }
  } catch (e) {
    // bỏ qua, coi như chưa có cấu hình
  }
  return null;
}

function writeConfig(bootDir, cfg) {
  ensureDir(bootDir);
  fs.writeFileSync(path.join(bootDir, CONFIG_FILE), JSON.stringify(cfg, null, 2), 'utf8');
}

// ---------- dữ liệu người dùng (nằm trong thư mục do người dùng chọn) ----------
function dataFile(dir) {
  return path.join(dir, DATA_FILE);
}

// Trả về { data } nếu đọc được, { missing: true } nếu chưa có file, { corrupt: true } nếu file hỏng
function loadData(dir) {
  const file = dataFile(dir);
  if (!fs.existsSync(file)) return { missing: true };
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (data && typeof data === 'object' && !Array.isArray(data)) return { data };
    throw new Error('bad shape');
  } catch (e) {
    try {
      fs.copyFileSync(file, file + '.corrupt-' + Date.now());
    } catch (e2) {
      // bỏ qua
    }
    return { corrupt: true };
  }
}

// Ghi an toàn: ghi file tạm rồi đổi tên, tránh hỏng file khi mất điện giữa chừng
function saveData(dir, data) {
  ensureDir(dir);
  const file = dataFile(dir);
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
  fs.renameSync(tmp, file);
}

function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Mỗi ngày giữ một bản sao tự động, chỉ giữ 7 bản mới nhất
function dailyBackup(dir, keep = 7) {
  try {
    const file = dataFile(dir);
    if (!fs.existsSync(file)) return;
    const bdir = path.join(dir, 'backups');
    ensureDir(bdir);
    const target = path.join(bdir, `note-data-${today()}.json`);
    if (!fs.existsSync(target)) fs.copyFileSync(file, target);
    const all = fs.readdirSync(bdir).filter((f) => /^note-data-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
    while (all.length > keep) {
      fs.unlinkSync(path.join(bdir, all.shift()));
    }
  } catch (e) {
    // sao lưu tự động lỗi thì bỏ qua, không làm hỏng app
  }
}

// Chuyển dữ liệu sang thư mục mới (sao chép, kiểm tra rồi mới coi là xong)
function moveData(oldDir, newDir) {
  if (path.resolve(oldDir) === path.resolve(newDir)) return { ok: true };
  ensureDir(newDir);
  const src = dataFile(oldDir);
  const dst = dataFile(newDir);
  if (fs.existsSync(dst)) return { ok: false, error: 'The selected folder already contains note data.' };
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dst);
    if (fs.statSync(src).size !== fs.statSync(dst).size) return { ok: false, error: 'Copy verification failed.' };
  }
  const oldBackups = path.join(oldDir, 'backups');
  if (fs.existsSync(oldBackups)) {
    const nb = path.join(newDir, 'backups');
    ensureDir(nb);
    for (const f of fs.readdirSync(oldBackups)) {
      try {
        fs.copyFileSync(path.join(oldBackups, f), path.join(nb, f));
      } catch (e) {
        // bỏ qua từng file lỗi
      }
    }
  }
  return { ok: true };
}

// Kiểm tra một file sao lưu có đúng định dạng của Note không
function validateBackup(obj) {
  if (!obj || typeof obj !== 'object') return { ok: false, error: 'This is not a Potato Note backup file.' };
  if (!['Potato Note', 'Note'].includes(obj.app) || !obj.data || typeof obj.data !== 'object') {
    return { ok: false, error: 'This is not a Potato Note backup file.' };
  }
  return { ok: true };
}

module.exports = {
  DATA_FILE,
  ensureDir,
  readConfig,
  writeConfig,
  loadData,
  saveData,
  dailyBackup,
  moveData,
  validateBackup,
  dataFile,
};
