// Dev-only demo data for previewing the UI in a browser: http://127.0.0.1:5173/?demo=1
import { uid } from './calc.js';
import { buildInvoice } from './invoice.js';

function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

export function makeDemo() {
  const rnd = rng(7);
  const now = Date.now();
  const day = 86400000;
  const mk = (name, rate, client, n, createdDaysAgo, doneRatio, deadlineIn, opts = {}) => {
    const created = now - createdDaysAgo * day;
    const files = Array.from({ length: n }, (_, i) => {
      const durationSec = Math.round((0.6 + rnd() * rnd() * 14) * 1000) / 1000;
      return {
        id: uid(),
        name: `${i + 1}${rnd() > 0.8 ? '-' + (1 + Math.floor(rnd() * 3)) : ''}.mp4`,
        folder: '',
        size: Math.round(300000 + rnd() * 3e6),
        durationSec,
        fps: 23.98,
        frames: Math.round(durationSec * 23.976),
        done: false,
        doneAt: null,
        note: '',
      };
    });
    const doneN = Math.round(n * doneRatio);
    for (let i = 0; i < doneN; i += 1) {
      const span = (opts.finishedDaysAgo != null ? created - (now - opts.finishedDaysAgo * day) : now - created) * -1;
      const t = created + (Math.abs(span) * (i + 1)) / doneN - rnd() * day * 0.4;
      const d = new Date(Math.min(t, now - 60000));
      d.setHours(9 + Math.floor(rnd() * 12), Math.floor(rnd() * 60));
      files[i].done = true;
      files[i].doneAt = d.toISOString();
    }
    const last = files.filter((f) => f.done).reduce((m, f) => (f.doneAt > m ? f.doneAt : m), '');
    return {
      id: uid(),
      name,
      rate,
      client,
      notes: '',
      source: `${name}.rar`,
      createdAt: new Date(created).toISOString(),
      finishedAt: doneN === n ? last : null,
      deadline: deadlineIn != null ? new Date(now + deadlineIn * day).toISOString() : null,
      payments: opts.paid ? [{ id: uid(), amount: opts.paid, date: new Date(now - 10 * day).toISOString(), note: 'کارت به کارت' }] : [],
      files,
    };
  };
  const projects = [
    mk('From Lost Heiress to Royal Highness roto 323s', 52000, 'استودیو آرمان', 83, 6, 0.42, 5),
    mk('The Moon Remembers roto 540s', 48000, 'استودیو آرمان', 120, 40, 1, null, { finishedDaysAgo: 12 }),
    mk('Crown of Ashes roto 410s', 60000, 'پارس فیلم', 96, 78, 1, null, { finishedDaysAgo: 41 }),
    mk('My Billionaire Wife roto 275s', 45000, '', 64, 20, 0.7, -2),
    mk('Secret Heir roto 190s', 55000, 'پارس فیلم', 40, 2, 0, 12),
    mk('Winter Rose roto 620s', 42000, 'دنیای تصویر', 140, 120, 1, null, { finishedDaysAgo: 75 }),
  ];

  // sample invoices with payments on the invoices
  const inv1Items = projects[1].files.filter((f) => f.done).map((file) => ({ project: projects[1], file }));
  const inv1 = buildInvoice([projects[1]], inv1Items, {
    id: uid(),
    number: '1405-001',
    issuedAt: new Date(now - 11 * day).toISOString(),
    detailed: false,
  });
  inv1.payments = [{ id: uid(), amount: inv1.total, date: new Date(now - 9 * day).toISOString(), note: 'تسویه کامل' }];

  const inv2Items = projects[2].files.filter((f) => f.done).map((file) => ({ project: projects[2], file }));
  const inv2 = buildInvoice([projects[2]], inv2Items, {
    id: uid(),
    number: '1405-002',
    issuedAt: new Date(now - 38 * day).toISOString(),
    detailed: true,
  });
  inv2.payments = [{ id: uid(), amount: 250000, date: new Date(now - 35 * day).toISOString(), note: 'پیش‌پرداخت' }];

  const workSessions = [
    {
      id: uid(),
      projectId: projects[0].id,
      fileId: null,
      fileName: '',
      startedAt: new Date(now - 2 * day).toISOString(),
      endedAt: new Date(now - 2 * day + 2700000).toISOString(),
      durationSec: 2700,
    },
    {
      id: uid(),
      projectId: projects[1].id,
      fileId: null,
      fileName: '',
      startedAt: new Date(now - 14 * day).toISOString(),
      endedAt: new Date(now - 14 * day + 5400000).toISOString(),
      durationSec: 5400,
    },
    {
      id: uid(),
      projectId: projects[2].id,
      fileId: null,
      fileName: '',
      startedAt: new Date(now - 42 * day).toISOString(),
      endedAt: new Date(now - 42 * day + 3900000).toISOString(),
      durationSec: 3900,
    },
  ];

  return {
    version: 1,
    settings: {
      theme: 'dark',
      digits: 'fa',
      defaultRate: 45000,
      dailyGoalSec: 60,
      bizName: 'سارا محمدی · تدوین و روتو',
      bizPhone: '۰۹۱۲ ۱۲۳ ۴۵۶۷',
      bizPayInfo: 'شماره کارت: ۶۰۳۷-۹۹۷۱-۲۳۴۵-۶۷۸۹\nبه نام: سارا محمدی',
      invoiceNote: 'از اعتماد شما سپاسگزاریم.',
      invoiceSeq: 3,
    },
    invoices: [inv1, inv2],
    workSessions,
    projects,
  };
}
