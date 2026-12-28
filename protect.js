// Chạy tự động sau khi đóng gói: làm rối code trong app.asar. Mã nguồn gốc không bị sửa.
const fs = require('fs');
const os = require('os');
const path = require('path');
const asar = require('@electron/asar');
const Obfuscator = require('javascript-obfuscator');

exports.default = async (context) => {
  const file = path.join(context.appOutDir, 'resources', 'app.asar');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'potato-'));
  asar.extractAll(file, dir);
  const list = (d) => fs.readdirSync(path.join(dir, d)).filter((f) => f.endsWith('.js')).map((f) => path.join(d, f));
  [...list('.'), ...list('renderer')].forEach((name, i) => {
    const p = path.join(dir, name);
    const out = Obfuscator.obfuscate(fs.readFileSync(p, 'utf8'), {
      compact: true,
      target: name.startsWith('renderer') ? 'browser' : 'node',
      identifierNamesGenerator: 'hexadecimal',
      identifiersPrefix: 'p' + i, // tránh trùng tên giữa các file giao diện
      renameGlobals: false, // các file giao diện dùng chung biến toàn cục
      stringArray: true,
      stringArrayEncoding: ['base64'],
      stringArrayThreshold: 0.75,
    });
    fs.writeFileSync(p, out.getObfuscatedCode());
  });
  await asar.createPackage(dir, file);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('  • da lam roi ma nguon');
};
