import React, { useEffect, useMemo, useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { api } from '../lib/api.js';
import { invoicePaid, invoiceRemaining, invoiceStatus, metrics, overall } from '../lib/calc.js';
import { invoiceHtml } from '../lib/invoice.js';
import { Badge, Button, Card, Confirm, DateField, Empty, Field, Icon, IconButton, Modal, NumberField, Progress, Segmented, Stat } from '../components/ui.jsx';
import { BarChart } from '../components/charts.jsx';
import { ProjectAvatar } from '../components/shared.jsx';
import InvoiceModal from '../components/InvoiceModal.jsx';
import { PageHead } from './OverviewPage.jsx';
import { fmtDate, fmtDateLong, fmtMonthIdx, hueOf, money, num, raw, TOMAN } from '../lib/format.js';
import { monthIndex } from '../lib/jalali.js';

const MONTHS_SHORT = ['فرو', 'ارد', 'خرد', 'تیر', 'مرد', 'شهر', 'مهر', 'آبا', 'آذر', 'دی', 'بهم', 'اسف'];

function moneyAxis(maxVal) {
  if (maxVal >= 1e6) return { fmt: (v) => num(v / 1e6, v / 1e6 < 10 ? 1 : 0), unit: 'میلیون تومان' };
  return { fmt: (v) => num(v / 1e3, 0), unit: 'هزار تومان' };
}

export default function FinancePage({ go }) {
  const { state, dispatch, toast } = useStore();
  const { projects, invoices, settings } = state;
  const [tab, setTab] = useState('invoices');
  const [payForInv, setPayForInv] = useState(null); // null closed, '' choose, invoiceId preset
  const [invFor, setInvFor] = useState(null); // null closed, '' choose, projectId preset
  const [confirm, setConfirm] = useState(null);
  const [filterInv, setFilterInv] = useState('all');
  const [q, setQ] = useState('');
  const [fontCss, setFontCss] = useState('');

  useEffect(() => {
    api.invoiceFontCss().then(setFontCss);
  }, []);

  const o = useMemo(() => overall(projects, invoices), [projects, invoices]);

  // per-project invoiced total (sum of line items belonging to that project across all invoices)
  const invoicedByProject = useMemo(() => {
    const map = new Map();
    for (const inv of invoices) {
      const lines = inv.lines || [];
      const hasPid = lines.some((l) => l.projectId);
      if (hasPid) {
        for (const l of lines) {
          map.set(l.projectId, (map.get(l.projectId) || 0) + (l.amount || 0));
        }
      } else if (inv.projectId) {
        map.set(inv.projectId, (map.get(inv.projectId) || 0) + (inv.total || 0));
      }
    }
    return map;
  }, [invoices]);

  const rows = useMemo(
    () =>
      projects.map((p) => {
        const m = metrics(p);
        const invoiced = invoicedByProject.get(p.id) || 0;
        const uninvoiced = Math.max(0, m.earned - invoiced);
        return { p, m, invoiced, uninvoiced };
      }),
    [projects, invoicedByProject],
  );

  // payments ledger across all invoices
  const allPayments = useMemo(() => {
    const all = [];
    for (const inv of invoices) {
      for (const x of inv.payments || []) all.push({ ...x, inv });
    }
    all.sort((a, b) => new Date(b.date) - new Date(a.date));
    return all;
  }, [invoices]);

  const ledger = useMemo(
    () =>
      allPayments.filter((x) => {
        if (filterInv !== 'all' && x.inv.id !== filterInv) return false;
        if (q.trim() && !`${x.note} ${x.inv.number} ${x.inv.projectName} ${x.inv.client}`.toLowerCase().includes(q.trim().toLowerCase())) {
          return false;
        }
        return true;
      }),
    [allPayments, filterInv, q],
  );

  const ledgerSum = ledger.reduce((s, x) => s + x.amount, 0);

  // received per Jalali month (last 12) from invoice payments
  const monthData = useMemo(() => {
    const cur = monthIndex(new Date());
    const arr = Array.from({ length: 12 }, (_, i) => ({ idx: cur - 11 + i, sum: 0, n: 0 }));
    const map = new Map(arr.map((m) => [m.idx, m]));
    for (const x of allPayments) {
      const m = map.get(monthIndex(new Date(x.date)));
      if (m) {
        m.sum += x.amount;
        m.n += 1;
      }
    }
    return arr;
  }, [allPayments]);
  const axis = moneyAxis(Math.max(0, ...monthData.map((m) => m.sum)));
  const chart = monthData.map((m) => ({
    label: MONTHS_SHORT[m.idx % 12],
    fullLabel: fmtMonthIdx(m.idx, true),
    value: m.sum,
    tip: `${money(m.sum)} ${TOMAN} · ${num(m.n)} پرداخت`,
  }));

  const exportAgain = async (inv) => {
    const html = invoiceHtml(inv, settings, fontCss);
    const saved = await api.invoicePdf({
      html,
      defaultName: `فاکتور-${inv.number}-${(inv.projectNames?.length > 1 ? `${inv.projectNames.length}-projects` : inv.projectName).replace(/[\\/:*?"<>|]/g, '_')}.pdf`,
    });
    if (saved) toast('PDF ذخیره شد', 'ok', api.isElectron ? { label: 'نمایش فایل', run: () => api.showFile(saved) } : undefined);
  };

  const invTotal = invoices.reduce((s, i) => s + (i.total || 0), 0);
  const invUnpaid = invoices.reduce((s, i) => s + invoiceRemaining(i), 0);
  const invOpenCount = invoices.filter((i) => invoiceStatus(i) !== 'paid').length;

  return (
    <div className="page">
      <PageHead
        title="مالی و فاکتور"
        sub="صدور فاکتور PDF، ثبت پرداخت روی فاکتورها و تراز حساب"
        actions={
          <>
            <Button icon="card" onClick={() => setPayForInv('')} disabled={!invoices.length}>
              ثبت پرداخت
            </Button>
            <Button variant="primary" icon="receipt" onClick={() => setInvFor('')} disabled={!projects.length}>
              فاکتور جدید
            </Button>
          </>
        }
      />

      <div className="grid-stats">
        <Stat icon="coin" tone="green" label="درآمد کسب‌شده" value={money(o.earned)} unit={TOMAN} sub={`از مجموع ${money(o.totalCost)} ${TOMAN}`} />
        <Stat icon="wallet" tone="cyan" label="دریافت‌شده" value={money(o.received)} unit={TOMAN} sub={`${num(allPayments.length)} پرداخت ثبت‌شده روی فاکتورها`} />
        <Stat
          icon="hourglass"
          tone="amber"
          label={o.outstanding >= 0 ? 'طلب کل' : 'پیش‌دریافت'}
          value={money(Math.abs(o.outstanding))}
          unit={TOMAN}
          sub="کسب‌شده منهای دریافت‌شده"
        />
        <Stat icon="layers" tone="violet" label="ارزش کار باقی‌مانده" value={money(o.remainCost)} unit={TOMAN} sub={`${num(o.remainFiles)} فایل در انتظار انجام`} />
        <Stat icon="receipt" tone="pink" label="فاکتورهای صادرشده" value={num(invoices.length)} unit="فاکتور" sub={`مجموع ${money(invTotal)} ${TOMAN}`} />
        <Stat icon="alert" tone="blue" label="مانده فاکتورها" value={money(invUnpaid)} unit={TOMAN} sub={`${num(invOpenCount)} فاکتور باز`} />
      </div>

      <div className="toolbar">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'invoices', label: `فاکتورها (${num(invoices.length)})`, icon: 'receipt' },
            { value: 'payments', label: `پرداخت‌ها (${num(allPayments.length)})`, icon: 'card' },
            { value: 'balances', label: 'تراز پروژه‌ها', icon: 'layers' },
          ]}
        />
      </div>

      {tab === 'invoices' && (
        <Card title="فاکتورها" icon="receipt" pad={false}>
          {invoices.length === 0 ? (
            <Empty icon="receipt" title="هنوز فاکتوری صادر نشده" hint="برای یک یا چند پروژه در بازه زمانی دلخواه فاکتور بسازید و PDF زیبای آن را برای کارفرما بفرستید.">
              <Button variant="primary" icon="receipt" onClick={() => setInvFor('')} disabled={!projects.length}>
                ساخت اولین فاکتور
              </Button>
            </Empty>
          ) : (
            <div className="table-scroll">
              <table className="table compact">
                <thead>
                  <tr>
                    <th>شماره / تاریخ</th>
                    <th>پروژه(ها)</th>
                    <th>فایل / ثانیه</th>
                    <th>مبلغ / مانده</th>
                    <th>وضعیت</th>
                    <th style={{ width: 104 }} />
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((i) => {
                    const paid = invoicePaid(i);
                    const rem = invoiceRemaining(i);
                    const st = invoiceStatus(i);
                    return (
                      <tr key={i.id}>
                        <td>
                          <div className="stack-cell">
                            <b><bdi dir="ltr">{raw(i.number)}</bdi></b>
                            <small className="muted">{fmtDate(i.issuedAt)}</small>
                          </div>
                        </td>
                        <td>
                          <div className="cell-name">
                            <ProjectAvatar name={i.projectName} size={28} />
                            <div>
                              <b className="ellipsis" dir="auto" title={i.projectName}>{i.projectName}</b>
                              {i.client && <small className="muted">{i.client}</small>}
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="stack-cell">
                            <span>{num(i.lines.length)} فایل</span>
                            <small className="muted">{num(i.sec, 1)} ثانیه</small>
                          </div>
                        </td>
                        <td>
                          <div className="stack-cell">
                            <span className="money-text">{money(i.total)}</span>
                            <small className={rem > 0 ? 'amber-text' : 'muted'}>
                              {rem > 0 ? `مانده: ${money(rem)}` : `پرداخت: ${money(paid)}`}
                            </small>
                          </div>
                        </td>
                        <td>
                          {st === 'paid' ? (
                            <Badge tone="green" icon="check">تسویه‌شده</Badge>
                          ) : st === 'partial' ? (
                            <Badge tone="cyan" icon="hourglass">پرداخت جزئی</Badge>
                          ) : (
                            <Badge tone="amber" icon="hourglass">در انتظار</Badge>
                          )}
                        </td>
                        <td>
                          <div className="row-actions show">
                            <IconButton icon="card" title="ثبت پرداخت روی این فاکتور" onClick={() => setPayForInv(i.id)} />
                            <IconButton icon="download" title="دریافت PDF" onClick={() => exportAgain(i)} />
                            <IconButton
                              icon="trash"
                              danger
                              title="حذف فاکتور"
                              onClick={() =>
                                setConfirm({
                                  title: 'حذف فاکتور',
                                  message: `فاکتور ${raw(i.number)} با تمام پرداخت‌هایش حذف شود؟ فایل‌های آن دوباره قابل فاکتور شدن می‌شوند.`,
                                  run: () => dispatch({ type: 'deleteInvoice', id: i.id }),
                                })
                              }
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'payments' && (
        <>
          <Card title="دریافتی‌ها در ۱۲ ماه اخیر" icon="trend">
            <div className="muted small chart-unit">{axis.unit}</div>
            <BarChart data={chart} height={220} hue={152} fmt={axis.fmt} />
          </Card>
          <Card
            title="دفتر پرداخت فاکتورها"
            icon="wallet"
            pad={false}
            actions={
              <div className="ledger-filters">
                <div className="search">
                  <Icon name="search" size={16} />
                  <input placeholder="جستجو در توضیحات یا شماره…" value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
                <select className="select" value={filterInv} onChange={(e) => setFilterInv(e.target.value)}>
                  <option value="all">همه فاکتورها</option>
                  {invoices.map((i) => (
                    <option key={i.id} value={i.id}>
                      فاکتور {raw(i.number)} · {i.projectName}
                    </option>
                  ))}
                </select>
              </div>
            }
          >
            {ledger.length === 0 ? (
              <Empty icon="card" title="پرداختی ثبت نشده" hint="ابتدا یک فاکتور بسازید و سپس پرداخت‌های دریافتی از کارفرما را روی همان فاکتور ثبت کنید.">
                <Button variant="primary" icon="plus" onClick={() => setPayForInv('')} disabled={!invoices.length}>
                  ثبت اولین پرداخت
                </Button>
              </Empty>
            ) : (
              <div className="table-scroll">
                <table className="table compact">
                  <thead>
                    <tr>
                      <th>تاریخ</th>
                      <th>فاکتور</th>
                      <th>پروژه(ها)</th>
                      <th>توضیحات</th>
                      <th>مبلغ ({TOMAN})</th>
                      <th style={{ width: 54 }} />
                    </tr>
                  </thead>
                  <tbody>
                    {ledger.map((x) => (
                      <tr key={x.id}>
                        <td>{fmtDateLong(x.date)}</td>
                        <td><b><bdi dir="ltr">{raw(x.inv.number)}</bdi></b></td>
                        <td>
                          <div className="cell-name">
                            <ProjectAvatar name={x.inv.projectName} size={28} />
                            <div>
                              <b className="ellipsis" dir="auto" title={x.inv.projectName}>{x.inv.projectName}</b>
                              {x.inv.client && <small className="muted">{x.inv.client}</small>}
                            </div>
                          </div>
                        </td>
                        <td className="muted">{x.note || '—'}</td>
                        <td className="money-text">{money(x.amount)}</td>
                        <td>
                          <IconButton
                            icon="trash"
                            danger
                            title="حذف"
                            onClick={() =>
                              setConfirm({
                                title: 'حذف پرداخت',
                                message: `پرداخت ${money(x.amount)} تومان از فاکتور ${raw(x.inv.number)} حذف شود؟`,
                                run: () => dispatch({ type: 'deleteInvoicePayment', invoiceId: x.inv.id, paymentId: x.id }),
                              })
                            }
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={4}>جمع ({num(ledger.length)} پرداخت)</td>
                      <td className="money-text">{money(ledgerSum)}</td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      {tab === 'balances' && (
        <Card title="تراز حساب هر پروژه" icon="layers" pad={false}>
          {rows.length === 0 ? (
            <Empty icon="folder" title="پروژه‌ای وجود ندارد" hint="ابتدا یک پروژه اضافه کنید." />
          ) : (
            <div className="table-scroll">
              <table className="table compact">
                <thead>
                  <tr>
                    <th>پروژه</th>
                    <th>مبلغ کل</th>
                    <th>کسب‌شده</th>
                    <th>فاکتور شده</th>
                    <th>فاکتور نشده</th>
                    <th style={{ minWidth: 130 }}>درصد فاکتور</th>
                    <th style={{ width: 64 }} />
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ p, m, invoiced, uninvoiced }) => {
                    const ratio = m.earned > 0 ? Math.min(1, invoiced / m.earned) : 0;
                    return (
                      <tr key={p.id} className="clickable" onClick={() => go('project', p.id)}>
                        <td>
                          <div className="cell-name">
                            <ProjectAvatar name={p.name} size={30} />
                            <div>
                              <b className="ellipsis" dir="auto" title={p.name}>{p.name}</b>
                              <small className="muted">{p.client || `${money(p.rate)} ${TOMAN} / دقیقه`}</small>
                            </div>
                          </div>
                        </td>
                        <td>{money(m.totalCost)}</td>
                        <td className="money-text">{money(m.earned)}</td>
                        <td>{money(invoiced)}</td>
                        <td className={uninvoiced > 0 ? 'amber-text' : 'muted'}>{money(uninvoiced)}</td>
                        <td>
                          <div className="pp">
                            <Progress value={ratio} hue={hueOf(p.name)} height={7} />
                            <span className="pp-num">{num(ratio * 100)}٪</span>
                          </div>
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <IconButton icon="receipt" title="صدور فاکتور" onClick={() => setInvFor(p.id)} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td>جمع کل</td>
                    <td>{money(o.totalCost)}</td>
                    <td className="money-text">{money(o.earned)}</td>
                    <td>{money(rows.reduce((s, r) => s + r.invoiced, 0))}</td>
                    <td className="amber-text">{money(rows.reduce((s, r) => s + r.uninvoiced, 0))}</td>
                    <td />
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </Card>
      )}

      <PaymentModal open={payForInv !== null} invoiceId={payForInv} onClose={() => setPayForInv(null)} />
      <InvoiceModal open={invFor !== null} projectId={invFor || undefined} onClose={() => setInvFor(null)} onIssued={() => setTab('invoices')} />
      <Confirm
        open={!!confirm}
        danger
        title={confirm?.title}
        message={confirm?.message}
        confirmLabel="حذف"
        onConfirm={() => confirm?.run()}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
}

/** Record money received from a client against an invoice. */
export function PaymentModal({ open, invoiceId, onClose }) {
  const { state, dispatch, toast } = useStore();
  const { invoices } = state;
  const [iid, setIid] = useState(invoiceId || invoices[0]?.id || '');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString());
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!open) return;
    const firstUnpaid = invoices.find((x) => invoiceRemaining(x) > 0)?.id || invoices[0]?.id || '';
    setIid(invoiceId || firstUnpaid);
    setAmount('');
    setNote('');
    setDate(new Date().toISOString());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, invoiceId]);

  const inv = invoices.find((x) => x.id === iid);
  const paid = inv ? invoicePaid(inv) : 0;
  const rem = inv ? invoiceRemaining(inv) : 0;

  const save = () => {
    dispatch({ type: 'addInvoicePayment', invoiceId: iid, amount: Number(amount), date, note: note.trim() });
    toast(`پرداخت ${money(Number(amount))} ${TOMAN} روی فاکتور ${raw(inv.number)} ثبت شد`);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="ثبت پرداخت فاکتور"
      icon="card"
      width={520}
      footer={
        <>
          <Button onClick={onClose}>انصراف</Button>
          <Button variant="primary" icon="check" disabled={!iid || !amount} onClick={save}>
            ثبت پرداخت
          </Button>
        </>
      }
    >
      <div className="form-col">
        <Field label="انتخاب فاکتور">
          <select className="select full" value={iid} onChange={(e) => setIid(e.target.value)} disabled={!!invoiceId}>
            {invoices.map((x) => (
              <option key={x.id} value={x.id}>
                فاکتور {raw(x.number)} · {x.projectName} ({money(invoiceRemaining(x))} مانده)
              </option>
            ))}
          </select>
        </Field>
        {inv && (
          <div className="pay-sum">
            <div>
              <span>مبلغ فاکتور</span>
              <b>{money(inv.total)}</b>
            </div>
            <div>
              <span>پرداخت‌شده</span>
              <b className="money-text">{money(paid)}</b>
            </div>
            <div>
              <span>مانده قابل پرداخت</span>
              <b className={rem > 0 ? 'amber-text' : 'cyan-text'}>{money(rem)}</b>
            </div>
          </div>
        )}
        <Field label="مبلغ دریافتی">
          <NumberField value={amount} onChange={setAmount} suffix={TOMAN} autoFocus />
        </Field>
        {inv && rem > 0 && (
          <div>
            <Button onClick={() => setAmount(Math.round(rem))}>پر کردن با مانده فاکتور ({money(rem)})</Button>
          </div>
        )}
        <Field label="تاریخ دریافت">
          <DateField value={date} onChange={(v) => v && setDate(v)} keepTime={false} />
        </Field>
        <Field label="توضیحات (اختیاری)">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثلاً: کارت به کارت" />
        </Field>
      </div>
    </Modal>
  );
}
