import React, { useEffect, useMemo, useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { api } from '../lib/api.js';
import { metrics, overall } from '../lib/calc.js';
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
  const [tab, setTab] = useState('payments');
  const [payFor, setPayFor] = useState(null); // null closed, '' choose, id preset
  const [invFor, setInvFor] = useState(null); // null closed, '' choose, id preset
  const [confirm, setConfirm] = useState(null);
  const [filterP, setFilterP] = useState('all');
  const [q, setQ] = useState('');
  const [fontCss, setFontCss] = useState('');

  useEffect(() => {
    api.invoiceFontCss().then(setFontCss);
  }, []);

  const o = useMemo(() => overall(projects), [projects]);
  const rows = useMemo(
    () =>
      projects.map((p) => {
        const m = metrics(p);
        const invoiced = invoices.filter((i) => i.projectId === p.id).reduce((s, i) => s + i.total, 0);
        return { p, m, invoiced };
      }),
    [projects, invoices],
  );

  const ledger = useMemo(() => {
    const all = [];
    for (const p of projects) for (const x of p.payments || []) all.push({ ...x, p });
    all.sort((a, b) => new Date(b.date) - new Date(a.date));
    return all.filter((x) => {
      if (filterP !== 'all' && x.p.id !== filterP) return false;
      if (q.trim() && !`${x.note} ${x.p.name} ${x.p.client}`.toLowerCase().includes(q.trim().toLowerCase())) return false;
      return true;
    });
  }, [projects, filterP, q]);

  const ledgerSum = ledger.reduce((s, x) => s + x.amount, 0);

  // received per Jalali month (last 12)
  const monthData = useMemo(() => {
    const cur = monthIndex(new Date());
    const arr = Array.from({ length: 12 }, (_, i) => ({ idx: cur - 11 + i, sum: 0, n: 0 }));
    const map = new Map(arr.map((m) => [m.idx, m]));
    for (const p of projects)
      for (const x of p.payments || []) {
        const m = map.get(monthIndex(new Date(x.date)));
        if (m) {
          m.sum += x.amount;
          m.n += 1;
        }
      }
    return arr;
  }, [projects]);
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
      defaultName: `فاکتور-${inv.number}-${inv.projectName.replace(/[\\/:*?"<>|]/g, '_')}.pdf`,
    });
    if (saved) toast('PDF ذخیره شد', 'ok', api.isElectron ? { label: 'نمایش فایل', run: () => api.showFile(saved) } : undefined);
  };

  const invTotal = invoices.reduce((s, i) => s + i.total, 0);
  const invUnpaid = invoices.filter((i) => i.status !== 'paid').reduce((s, i) => s + i.payable, 0);

  return (
    <div className="page">
      <PageHead
        title="مالی و فاکتور"
        sub="پرداخت‌ها، تراز حساب پروژه‌ها و صدور فاکتور PDF"
        actions={
          <>
            <Button icon="card" onClick={() => setPayFor('')} disabled={!projects.length}>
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
        <Stat icon="wallet" tone="cyan" label="دریافت‌شده" value={money(o.received)} unit={TOMAN} sub={`${num(ledgerAll(projects))} پرداخت ثبت شده`} />
        <Stat
          icon="hourglass"
          tone="amber"
          label={o.outstanding >= 0 ? 'طلب پرداخت‌نشده' : 'پیش‌دریافت'}
          value={money(Math.abs(o.outstanding))}
          unit={TOMAN}
          sub="کسب‌شده منهای دریافت‌شده"
        />
        <Stat icon="layers" tone="violet" label="ارزش کار باقی‌مانده" value={money(o.remainCost)} unit={TOMAN} sub={`${num(o.remainFiles)} فایل در انتظار انجام`} />
        <Stat icon="receipt" tone="pink" label="فاکتورهای صادرشده" value={num(invoices.length)} unit="فاکتور" sub={`مجموع ${money(invTotal)} ${TOMAN}`} />
        <Stat icon="alert" tone="blue" label="فاکتور تسویه‌نشده" value={money(invUnpaid)} unit={TOMAN} sub={`${num(invoices.filter((i) => i.status !== 'paid').length)} فاکتور باز`} />
      </div>

      <div className="toolbar">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'payments', label: 'پرداخت‌ها', icon: 'card' },
            { value: 'invoices', label: `فاکتورها (${num(invoices.length)})`, icon: 'receipt' },
            { value: 'balances', label: 'تراز پروژه‌ها', icon: 'layers' },
          ]}
        />
      </div>

      {tab === 'payments' && (
        <>
          <Card title="دریافتی‌ها در ۱۲ ماه اخیر" icon="trend">
            <div className="muted small chart-unit">{axis.unit}</div>
            <BarChart data={chart} height={220} hue={152} fmt={axis.fmt} />
          </Card>
          <Card
            title="دفتر پرداخت‌ها"
            icon="wallet"
            pad={false}
            actions={
              <div className="ledger-filters">
                <div className="search">
                  <Icon name="search" size={16} />
                  <input placeholder="جستجو در توضیحات…" value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
                <select className="select" value={filterP} onChange={(e) => setFilterP(e.target.value)}>
                  <option value="all">همه پروژه‌ها</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            }
          >
            {ledger.length === 0 ? (
              <Empty icon="card" title="پرداختی ثبت نشده" hint="هر بار که از کارفرما پولی دریافت می‌کنید، آن را اینجا ثبت کنید تا طلب پروژه‌ها محاسبه شود.">
                <Button variant="primary" icon="plus" onClick={() => setPayFor('')} disabled={!projects.length}>
                  ثبت اولین پرداخت
                </Button>
              </Empty>
            ) : (
              <div className="table-scroll">
                <table className="table compact">
                  <thead>
                    <tr>
                      <th>تاریخ</th>
                      <th>پروژه</th>
                      <th>کارفرما</th>
                      <th>توضیحات</th>
                      <th>مبلغ ({TOMAN})</th>
                      <th style={{ width: 54 }} />
                    </tr>
                  </thead>
                  <tbody>
                    {ledger.map((x) => (
                      <tr key={x.id}>
                        <td>{fmtDateLong(x.date)}</td>
                        <td>
                          <div className="cell-name">
                            <ProjectAvatar name={x.p.name} size={28} />
                            <b className="ellipsis" title={x.p.name}>{x.p.name}</b>
                          </div>
                        </td>
                        <td className="muted">{x.p.client || '—'}</td>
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
                                message: `پرداخت ${money(x.amount)} تومان برای «${x.p.name}» حذف شود؟`,
                                run: () => dispatch({ type: 'deletePayment', id: x.p.id, paymentId: x.id }),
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

      {tab === 'invoices' && (
        <Card title="فاکتورها" icon="receipt" pad={false}>
          {invoices.length === 0 ? (
            <Empty icon="receipt" title="هنوز فاکتوری صادر نشده" hint="برای هر پروژه می‌توانید در بازه زمانی دلخواه فاکتور بسازید و PDF زیبای آن را برای کارفرما بفرستید.">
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
                    <th>پروژه</th>
                    <th>فایل / ثانیه</th>
                    <th>مبلغ / قابل پرداخت</th>
                    <th>وضعیت</th>
                    <th style={{ width: 84 }} />
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((i) => (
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
                          <small className={i.status === 'paid' ? 'muted' : 'amber-text'}>
                            {i.status === 'paid' ? 'تسویه‌شده' : `مانده: ${money(i.payable)}`}
                          </small>
                        </div>
                      </td>
                      <td>
                        <button
                          className="badge-btn"
                          title="تغییر وضعیت"
                          onClick={() => dispatch({ type: 'updateInvoice', id: i.id, patch: { status: i.status === 'paid' ? 'issued' : 'paid' } })}
                        >
                          {i.status === 'paid' ? <Badge tone="green" icon="check">تسویه‌شده</Badge> : <Badge tone="amber" icon="hourglass">در انتظار پرداخت</Badge>}
                        </button>
                      </td>
                      <td>
                        <div className="row-actions show">
                          <IconButton icon="download" title="دریافت دوباره PDF" onClick={() => exportAgain(i)} />
                          <IconButton
                            icon="trash"
                            danger
                            title="حذف فاکتور"
                            onClick={() =>
                              setConfirm({
                                title: 'حذف فاکتور',
                                message: `فاکتور ${raw(i.number)} حذف شود؟ فایل‌های آن دوباره قابل فاکتور شدن می‌شوند.`,
                                run: () => dispatch({ type: 'deleteInvoice', id: i.id }),
                              })
                            }
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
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
                    <th>کسب‌شده</th>
                    <th>فاکتور شده</th>
                    <th>دریافت‌شده</th>
                    <th>طلب</th>
                    <th style={{ minWidth: 130 }}>تسویه</th>
                    <th style={{ width: 150 }} />
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ p, m, invoiced }) => {
                    const ratio = m.earned > 0 ? Math.min(1, m.received / m.earned) : m.received > 0 ? 1 : 0;
                    return (
                      <tr key={p.id} className="clickable" onClick={() => go('project', p.id)}>
                        <td>
                          <div className="cell-name">
                            <ProjectAvatar name={p.name} size={30} />
                            <div>
                              <b className="ellipsis" title={p.name}>{p.name}</b>
                              <small className="muted">{p.client || `${money(p.rate)} ${TOMAN} / دقیقه`}</small>
                            </div>
                          </div>
                        </td>
                        <td className="money-text">{money(m.earned)}</td>
                        <td>{money(invoiced)}</td>
                        <td>{money(m.received)}</td>
                        <td className={m.outstanding > 0 ? 'amber-text' : m.outstanding < 0 ? 'cyan-text' : 'muted'}>
                          {m.outstanding < 0 ? `پیش‌دریافت ${money(-m.outstanding)}` : money(m.outstanding)}
                        </td>
                        <td>
                          <div className="pp">
                            <Progress value={ratio} hue={hueOf(p.name)} height={7} />
                            <span className="pp-num">{num(ratio * 100)}٪</span>
                          </div>
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div className="row-gap" style={{ flexWrap: 'nowrap' }}>
                            <IconButton icon="card" title="ثبت پرداخت" onClick={() => setPayFor(p.id)} />
                            <IconButton icon="receipt" title="صدور فاکتور" onClick={() => setInvFor(p.id)} />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td>جمع کل</td>
                    <td className="money-text">{money(o.earned)}</td>
                    <td>{money(rows.reduce((s, r) => s + r.invoiced, 0))}</td>
                    <td>{money(o.received)}</td>
                    <td className={o.outstanding > 0 ? 'amber-text' : o.outstanding < 0 ? 'cyan-text' : 'muted'}>
                      {o.outstanding < 0 ? `پیش‌دریافت ${money(-o.outstanding)}` : money(o.outstanding)}
                    </td>
                    <td />
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </Card>
      )}

      <PaymentModal open={payFor !== null} projectId={payFor} onClose={() => setPayFor(null)} />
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

const ledgerAll = (projects) => projects.reduce((s, p) => s + (p.payments || []).length, 0);

/** Record money received from a client for one project. */
export function PaymentModal({ open, projectId, onClose }) {
  const { state, dispatch, toast } = useStore();
  const { projects } = state;
  const [pid, setPid] = useState(projectId || projects[0]?.id || '');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString());
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!open) return;
    setPid(projectId || projects[0]?.id || '');
    setAmount('');
    setNote('');
    setDate(new Date().toISOString());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, projectId]);

  const p = projects.find((x) => x.id === pid);
  const m = p ? metrics(p) : null;

  const save = () => {
    dispatch({ type: 'addPayment', id: pid, amount: Number(amount), date, note: note.trim() });
    toast(`پرداخت ${money(Number(amount))} ${TOMAN} ثبت شد`);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="ثبت پرداخت دریافتی"
      icon="card"
      width={520}
      footer={
        <>
          <Button onClick={onClose}>انصراف</Button>
          <Button variant="primary" icon="check" disabled={!pid || !amount} onClick={save}>
            ثبت پرداخت
          </Button>
        </>
      }
    >
      <div className="form-col">
        <Field label="پروژه">
          <select className="select full" value={pid} onChange={(e) => setPid(e.target.value)} disabled={!!projectId}>
            {projects.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </Field>
        {m && (
          <div className="pay-sum">
            <div>
              <span>کسب‌شده</span>
              <b className="money-text">{money(m.earned)}</b>
            </div>
            <div>
              <span>دریافت‌شده</span>
              <b>{money(m.received)}</b>
            </div>
            <div>
              <span>{m.outstanding >= 0 ? 'طلب' : 'پیش‌دریافت'}</span>
              <b className={m.outstanding > 0 ? 'amber-text' : 'cyan-text'}>{money(Math.abs(m.outstanding))}</b>
            </div>
          </div>
        )}
        <Field label="مبلغ دریافتی">
          <NumberField value={amount} onChange={setAmount} suffix={TOMAN} autoFocus />
        </Field>
        {m && m.outstanding > 0 && (
          <div>
            <Button onClick={() => setAmount(Math.round(m.outstanding))}>پر کردن با کل طلب ({money(m.outstanding)})</Button>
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
