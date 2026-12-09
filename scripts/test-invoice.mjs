// Builds sample invoice HTML files (detailed + summary) using the real app code.
// Usage: node scripts/test-invoice.mjs  → /tmp/roto-inv-detailed.html, /tmp/roto-inv-summary.html
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeDemo } from '../src/lib/demo.js';
import { buildInvoice, invoiceHtml, pickFiles } from '../src/lib/invoice.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const weights = { Regular: 400, Medium: 500, SemiBold: 600, Bold: 700, ExtraBold: 800 };
const fontCss = Object.entries(weights)
  .map(([n, w]) => {
    const b64 = fs.readFileSync(path.join(root, 'electron/fonts', `Vazirmatn-UI-${n}.woff2`)).toString('base64');
    return `@font-face{font-family:'Vazirmatn UI';font-weight:${w};src:url(data:font/woff2;base64,${b64}) format('woff2');}`;
  })
  .join('\n');

const demo = makeDemo();
const settings = {
  ...demo.settings,
  bizName: 'سارا محمدی · تدوین و روتو',
  bizPhone: '۰۹۱۲ ۱۲۳ ۴۵۶۷',
  bizPayInfo: 'شماره کارت: ۶۰۳۷-۹۹۷۱-۲۳۴۵-۶۷۸۹\nبه نام: سارا محمدی\nبانک ملی ایران',
  invoiceNote: 'از اعتماد شما سپاسگزاریم.',
};
const project = demo.projects[0];
project.files.forEach((f) => {
  f.done = true;
  f.doneAt = project.createdAt;
});
const files = pickFiles(project, [], { onlyNew: true });

const base = { number: '1405-001', client: project.client, issuedAt: new Date().toISOString(), from: null, to: null, discount: 25000, prepaid: 100000, note: '' };
fs.writeFileSync('/tmp/roto-inv-detailed.html', invoiceHtml(buildInvoice(project, files, { ...base, detailed: true }), settings, fontCss));
fs.writeFileSync('/tmp/roto-inv-summary.html', invoiceHtml(buildInvoice(project, files, { ...base, detailed: false, discount: 0, prepaid: 0 }), settings, fontCss));
console.log('files', files.length, 'written');
