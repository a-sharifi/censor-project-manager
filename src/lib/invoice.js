import { fileCost, invoicePaid } from './calc.js';
import { startOfDay, toJ } from './jalali.js';
import { clock, fmtDateLong, longDur, money, num, raw, sec, TOMAN } from './format.js';

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** wrap runs of digits (phone / card numbers) so mixed RTL text cannot reverse them */
const ltrRuns = (text) =>
  esc(text).replace(/[0-9۰-۹][0-9۰-۹\-\s./:]*[0-9۰-۹]/g, (m) => `<bdi dir="ltr">${m.trim()}</bdi>${/\s$/.test(m) ? ' ' : ''}`);

const endOfDay = (d) => {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
};

/** file ids already included in earlier invoices of this project */
export function invoicedFileIds(invoices, projectId) {
  const set = new Set();
  for (const inv of invoices) {
    const matchesInv = inv.projectId === projectId || (inv.projectIds || []).includes(projectId);
    for (const l of inv.lines || []) {
      if (l.projectId ? l.projectId === projectId : matchesInv) set.add(l.fileId);
    }
  }
  return set;
}

/** Done files of a project that fall inside the chosen period (and optionally not invoiced yet). */
export function pickFiles(project, invoices, { from, to, onlyNew }) {
  const used = onlyNew ? invoicedFileIds(invoices, project.id) : new Set();
  const a = from ? startOfDay(from) : null;
  const b = to ? endOfDay(to) : null;
  return project.files.filter((f) => {
    if (!f.done) return false;
    if (used.has(f.id)) return false;
    if (f.doneAt) {
      const t = new Date(f.doneAt);
      if (a && t < a) return false;
      if (b && t > b) return false;
    } else if (a || b) return false;
    return true;
  });
}

export function nextInvoiceNumber(settings, at = new Date()) {
  const { jy } = toJ(at);
  const seq = String(settings.invoiceSeq || 1).padStart(3, '0');
  return `${jy}-${seq}`;
}

/**
 * Build an invoice from one or multiple selected projects.
 * @param {Array} selectedProjects
 * @param {Array<{project: object, file: object}>} items
 */
export function buildInvoice(selectedProjects, items, opts) {
  const projs = Array.isArray(selectedProjects) ? selectedProjects : selectedProjects ? [selectedProjects] : [];
  const normItems = items.map((x) => (x.file ? x : { project: projs[0], file: x }));
  const lines = normItems.map(({ project: p, file: f }) => ({
    fileId: f.id,
    projectId: p.id,
    projectName: p.name,
    rate: p.rate || 0,
    name: f.name,
    folder: f.folder || '',
    durationSec: f.durationSec || 0,
    frames: f.frames || 0,
    amount: fileCost(f, p.rate),
  }));
  const amount = lines.reduce((s, l) => s + l.amount, 0);
  const discount = Math.min(amount, Math.max(0, Number(opts.discount) || 0));
  const total = amount - discount;
  const rates = new Set(projs.map((p) => p.rate || 0));
  const commonRate = rates.size === 1 ? [...rates][0] : null;
  const clients = [...new Set(projs.map((p) => (p.client || '').trim()).filter(Boolean))];
  return {
    id: opts.id,
    number: opts.number,
    projectId: projs[0]?.id || '',
    projectIds: projs.map((p) => p.id),
    projectName: projs.map((p) => p.name).join('، '),
    projectNames: projs.map((p) => p.name),
    client: opts.client ?? clients.join('، ') ?? '',
    rate: commonRate,
    issuedAt: opts.issuedAt || new Date().toISOString(),
    from: opts.from || null,
    to: opts.to || null,
    detailed: !!opts.detailed,
    note: opts.note || '',
    status: opts.status || 'issued',
    payments: opts.payments || [],
    lines,
    sec: lines.reduce((s, l) => s + l.durationSec, 0),
    frames: lines.reduce((s, l) => s + l.frames, 0),
    amount,
    discount,
    total,
    prepaid: 0,
    paid: 0,
    payable: total,
  };
}

/* ------------------------------------------------------------------ HTML */
export function invoiceHtml(inv, settings, fontCss = '') {
  const biz = settings.bizName?.trim() || 'تدوین‌گر';
  const period =
    inv.from || inv.to
      ? `${inv.from ? fmtDateLong(inv.from) : 'ابتدا'} تا ${inv.to ? fmtDateLong(inv.to) : 'امروز'}`
      : 'همه کارهای انجام‌شده';
  const hasFrames = inv.frames > 0;
  const multiProject = (inv.projectIds?.length || 1) > 1;
  const paid = invoicePaid(inv);
  const payable = Math.max(0, (inv.total || 0) - paid);

  // group lines by project for summary mode
  const byProject = [];
  const pMap = new Map();
  for (const l of inv.lines || []) {
    const pid = l.projectId || inv.projectId || 'default';
    const pname = l.projectName || inv.projectName || '';
    let g = pMap.get(pid);
    if (!g) {
      g = { pid, name: pname, count: 0, sec: 0, frames: 0, amount: 0 };
      pMap.set(pid, g);
      byProject.push(g);
    }
    g.count += 1;
    g.sec += l.durationSec || 0;
    g.frames += l.frames || 0;
    g.amount += l.amount || 0;
  }

  const rows = inv.detailed
    ? inv.lines
        .map(
          (l, i) => `<tr>
        <td class="c-n">${num(i + 1)}</td>
        <td class="c-name">${multiProject && l.projectName ? `<span class="ptag"><bdi dir="auto">${esc(l.projectName)}</bdi></span> ` : ''}<bdi dir="ltr">${l.folder ? esc(l.folder) + '/' : ''}${esc(l.name)}</bdi></td>
        <td>${sec(l.durationSec)}</td>
        ${hasFrames ? `<td>${l.frames ? num(l.frames) : '—'}</td>` : ''}
        <td class="c-amt">${money(l.amount)}</td>
      </tr>`,
        )
        .join('')
    : byProject
        .map(
          (g, i) => `<tr>
        <td class="c-n">${num(i + 1)}</td>
        <td class="c-name">تدوین و روتو پروژه «<bdi dir="auto">${esc(g.name)}</bdi>»<br/><span class="sub">${num(g.count)} فایل · ${esc(longDur(g.sec))}</span></td>
        <td>${sec(g.sec)}</td>
        ${hasFrames ? `<td>${num(g.frames)}</td>` : ''}
        <td class="c-amt">${money(g.amount)}</td>
      </tr>`,
        )
        .join('');

  const tileCols = (hasFrames ? 3 : 2) + (inv.rate != null ? 1 : 0);
  const projectDisplay =
    (inv.projectNames?.length || 0) > 1
      ? inv.projectNames.map((n) => `<bdi dir="auto">${esc(n)}</bdi>`).join('، ')
      : `<bdi dir="auto">${esc(inv.projectName)}</bdi>`;

  const css = `
${fontCss}
@page { size: A4; margin: 12mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; padding: 0; }
body { font-family: 'Vazirmatn UI', 'Vazirmatn', Tahoma, sans-serif; color: #1c1a33; font-size: 12px; line-height: 1.7; background: #fff; direction: rtl; }
@media screen { body { width: 210mm; padding: 12mm; margin: 0 auto; } }
bdi { unicode-bidi: isolate; }
.head { border-radius: 18px; padding: 22px 26px; color: #fff; display: flex; justify-content: space-between; align-items: center; gap: 20px;
  background: linear-gradient(120deg, #7c4dff 0%, #4f46e5 52%, #1ec8e6 100%); position: relative; overflow: hidden; }
.head::before { content: ''; position: absolute; width: 260px; height: 260px; border-radius: 50%; left: -80px; top: -120px; background: rgba(255,255,255,.14); }
.head::after { content: ''; position: absolute; width: 180px; height: 180px; border-radius: 50%; right: 30%; bottom: -120px; background: rgba(255,255,255,.1); }
.brand { display: flex; align-items: center; gap: 14px; position: relative; z-index: 1; }
.logo { width: 50px; height: 50px; border-radius: 15px; background: rgba(255,255,255,.2); display: grid; place-items: center; border: 1px solid rgba(255,255,255,.35); }
.brand b { display: block; font-size: 19px; font-weight: 800; line-height: 1.3; }
.brand span { font-size: 11.5px; opacity: .85; }
.title { text-align: left; position: relative; z-index: 1; }
.title h1 { margin: 0; font-size: 30px; font-weight: 800; letter-spacing: -.3px; line-height: 1.2; }
.title div { font-size: 12px; opacity: .92; margin-top: 4px; }
.title .no { display: inline-block; margin-top: 8px; background: rgba(255,255,255,.2); border: 1px solid rgba(255,255,255,.4); border-radius: 20px; padding: 2px 14px; font-weight: 700; font-size: 12.5px; }
.meta { display: grid; grid-template-columns: 1.1fr 1.5fr 1.4fr; gap: 12px; margin-top: 16px; }
.box { border: 1px solid #e6e3f7; border-radius: 14px; padding: 11px 15px; background: #fbfaff; min-width: 0; }
.box small { display: block; color: #8a85ad; font-size: 10.5px; font-weight: 600; margin-bottom: 1px; }
.box b { font-size: 13px; font-weight: 700; word-break: break-word; }
.tiles { display: grid; grid-template-columns: repeat(${tileCols}, 1fr); gap: 12px; margin-top: 12px; }
.tile { border-radius: 14px; padding: 10px 15px; background: linear-gradient(160deg, #f1edff, #f8f7ff); border: 1px solid #e4defa; }
.tile small { display: block; color: #7a74a6; font-size: 10.5px; font-weight: 600; }
.tile b { font-size: 17px; font-weight: 800; color: #3b2fb0; }
.tile i { font-style: normal; font-size: 10.5px; color: #8a85ad; margin-inline-start: 4px; }
table { width: 100%; border-collapse: separate; border-spacing: 0; margin-top: 16px; font-size: 11.5px; font-variant-numeric: tabular-nums; }
thead { display: table-header-group; }
th { background: #efecfd; color: #4a418f; font-weight: 700; padding: 9px 10px; text-align: right; font-size: 11px; }
th:first-child { border-radius: 0 12px 12px 0; } th:last-child { border-radius: 12px 0 0 12px; }
td { padding: 8px 10px; border-bottom: 1px solid #eeecf8; vertical-align: top; }
tr { break-inside: avoid; page-break-inside: avoid; }
tbody tr:nth-child(even) td { background: #fbfbff; }
.c-n { width: 34px; color: #9a96ba; }
.c-name { width: 100%; text-align: right; }
.c-name bdi { font-weight: 600; }
.ptag { display: inline-block; background: #ede9fe; color: #4f46e5; font-size: 10px; font-weight: 700; padding: 1px 7px; border-radius: 6px; margin-inline-end: 4px; }
td:not(.c-name):not(.c-n), th:not(:nth-child(2)):not(:first-child) { white-space: nowrap; }
.c-amt { font-weight: 800; color: #1c1a33; text-align: left; }
th:last-child { text-align: left; }
.sub { color: #8a85ad; font-size: 10.5px; }
.bottom { display: flex; gap: 16px; margin-top: 18px; align-items: stretch; break-inside: avoid; page-break-inside: avoid; }
.pay { flex: 1.1; border: 1px dashed #cfc8f3; border-radius: 14px; padding: 13px 16px; background: #fcfbff; }
.pay h4 { margin: 0 0 4px; font-size: 12px; color: #4a418f; }
.pay p { margin: 0; white-space: pre-wrap; font-size: 11.5px; color: #3a3760; }
.pay .note { margin-top: 10px; padding-top: 9px; border-top: 1px solid #eeecf8; color: #6f6a96; font-size: 11px; }
.totals { flex: 1; border: 1px solid #e6e3f7; border-radius: 14px; overflow: hidden; background: #fff; display: flex; flex-direction: column; }
.totals .r { display: flex; justify-content: space-between; padding: 8px 15px; border-bottom: 1px solid #f0eefa; font-size: 12px; }
.totals .r span { color: #7a74a6; }
.totals .r b { font-weight: 700; }
.totals .neg b { color: #d4374a; }
.totals .grand { margin-top: auto; background: linear-gradient(120deg, #7c4dff, #4f46e5 60%, #1ec8e6); color: #fff; padding: 12px 15px; display: flex; justify-content: space-between; align-items: center; }
.totals .grand span { font-size: 12px; opacity: .92; }
.totals .grand b { font-size: 19px; font-weight: 800; }
.totals .grand b i { font-style: normal; font-size: 11px; font-weight: 500; margin-inline-start: 4px; opacity: .9; }
.foot { margin-top: 22px; text-align: center; color: #aaa6c6; font-size: 10px; border-top: 1px solid #eeecf8; padding-top: 10px; }
`;

  const logo = `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v18"/><path d="M17 3v18"/><path d="M3 12h18"/><path d="M3 7.5h4"/><path d="M3 16.5h4"/><path d="M17 7.5h4"/><path d="M17 16.5h4"/></svg>`;

  return `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"/><title>فاکتور ${raw(esc(inv.number))}</title><style>${css}</style></head><body>
<div class="head">
  <div class="brand"><div class="logo">${logo}</div><div><b>${esc(biz)}</b><span>${settings.bizPhone ? ltrRuns(settings.bizPhone) : 'خدمات تدوین ویدیو'}</span></div></div>
  <div class="title"><h1>فاکتور</h1><div>تاریخ صدور: ${fmtDateLong(inv.issuedAt)}</div><span class="no">شماره <bdi dir="ltr">${raw(esc(inv.number))}</bdi></span></div>
</div>
<div class="meta">
  <div class="box"><small>صورت‌حساب برای</small><b>${esc(inv.client) || '—'}</b></div>
  <div class="box"><small>${multiProject ? 'پروژه‌ها' : 'پروژه'}</small><b>${projectDisplay}</b></div>
  <div class="box"><small>بازه کار</small><b>${period}</b></div>
</div>
<div class="tiles">
  <div class="tile"><small>تعداد فایل</small><b>${num(inv.lines.length)}</b></div>
  <div class="tile"><small>مجموع مدت</small><b>${sec(inv.sec)}</b><i>ثانیه · <bdi dir="ltr">${clock(inv.sec)}</bdi></i></div>
  ${hasFrames ? `<div class="tile"><small>مجموع فریم</small><b>${num(inv.frames)}</b></div>` : ''}
  ${inv.rate != null ? `<div class="tile"><small>نرخ هر دقیقه</small><b>${money(inv.rate)}</b><i>${TOMAN}</i></div>` : ''}
</div>
<table>
  <thead><tr><th>#</th><th>${inv.detailed ? 'شرح فایل' : 'شرح خدمت'}</th><th>مدت (ثانیه)</th>${hasFrames ? '<th>فریم</th>' : ''}<th>مبلغ (${TOMAN})</th></tr></thead>
  <tbody>${rows}</tbody>
</table>
<div class="bottom">
  <div class="pay">
    <h4>اطلاعات پرداخت</h4>
    <p>${ltrRuns(settings.bizPayInfo || '') || '—'}</p>
    ${inv.note || settings.invoiceNote ? `<div class="note">${esc(inv.note || settings.invoiceNote)}</div>` : ''}
  </div>
  <div class="totals">
    <div class="r"><span>جمع کل</span><b>${money(inv.amount)} ${TOMAN}</b></div>
    ${inv.discount > 0 ? `<div class="r neg"><span>تخفیف</span><b>− ${money(inv.discount)} ${TOMAN}</b></div>` : ''}
    ${inv.discount > 0 ? `<div class="r"><span>مبلغ فاکتور</span><b>${money(inv.total)} ${TOMAN}</b></div>` : ''}
    ${paid > 0 ? `<div class="r neg"><span>پرداخت شده</span><b>− ${money(paid)} ${TOMAN}</b></div>` : ''}
    <div class="grand"><span>مبلغ قابل پرداخت</span><b>${money(payable)}<i>${TOMAN}</i></b></div>
  </div>
</div>
<div class="foot">${esc(biz)} · فاکتور <bdi dir="ltr">${raw(esc(inv.number))}</bdi></div>
</body></html>`;
}
