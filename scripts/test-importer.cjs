const { analyze } = require('../electron/importer.cjs');
const file = process.argv[2] || 'From Lost Heiress to Royal Highness roto 323s.rar';
(async () => {
  const t = Date.now();
  const r = await analyze(file, (p) => {
    if (p.current && p.current % 20 === 0) console.log(p.phase, p.current, '/', p.total);
  });
  const total = r.files.reduce((s, f) => s + f.durationSec, 0);
  const totalFrames = r.files.reduce((s, f) => s + (f.frames || 0), 0);
  console.log(r.name, r.kind, r.files.length, 'files');
  console.log(r.files.slice(0, 5));
  console.log('zero-duration:', r.files.filter((f) => !f.durationSec).length, 'zero-frames:', r.files.filter((f) => !f.frames).length);
  console.log('total seconds:', total.toFixed(2), 'total frames:', totalFrames, 'in', Date.now() - t, 'ms');
})().catch((e) => { console.error('FAIL', e.code, e.message); process.exit(1); });
