import React, { useMemo, useRef, useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { fileCost, invoicePaid, invoiceRemaining, invoiceStatus, metrics, projectWorkSec } from '../lib/calc.js';
import { buildStats } from '../lib/stats.js';
import {
  Badge, Button, Card, Confirm, DateField, Field, Icon, IconButton, Modal, NumberField, Progress, Ring, Segmented, Stat,
} from '../components/ui.jsx';
import { ProjectAvatar, StatusBadge, DeadlineBadge } from '../components/shared.jsx';
import {
  bytes, clock, fmtDate, fmtDateLong, fmtDateTime, hueOf, longDur, money, num, raw, relDays, sec, TOMAN,
} from '../lib/format.js';
import { daysBetween } from '../lib/jalali.js';
import { exportProjectCsv } from '../lib/exportCsv.js';
import InvoiceModal from '../components/InvoiceModal.jsx';

export default function ProjectPage({ id, go }) {
  const { state, dispatch, toast, activeTimer, timerSec, startTimer, pauseTimer, resumeTimer, stopTimer } = useStore();
  const p = state.projects.find((x) => x.id === id);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState(new Set());
  const [editFile, setEditFile] = useState(null); // file | 'new'
  const [confirm, setConfirm] = useState(null);
  const [editInfo, setEditInfo] = useState(false);
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const last = useRef(null);

  const m = useMemo(() => (p ? metrics(p) : null), [p]);
  const pst = useMemo(() => (p ? buildStats([p], '30').rows[0] : null), [p]);

  if (!p) {
    return (
      <div className="page">
        <Card>
          <p>پروژه پیدا نشد.</p>
          <Button onClick={() => go('projects')}>بازگشت</Button>
        </Card>
      </div>
    );
  }
  const hue = hueOf(p.name);

  const indexed = p.files.map((f, i) => ({ f, i }));
  const shown = indexed.filter(({ f }) => {
    if (filter === 'done' && !f.done) return false;
    if (filter === 'todo' && f.done) return false;
    if (q.trim() && !`${f.folder}/${f.name}`.toLowerCase().includes(q.trim().toLowerCase())) return false;
    return true;
  });

  const setDone = (ids, done, at) => dispatch({ type: 'setDone', id: p.id, fileIds: ids, done, at });

  const clickRow = (e, f, idx) => {
    if (selecting) {
      const next = new Set(sel);
      if (e.shiftKey && last.current != null) {
        const [a, b] = [Math.min(last.current, idx), Math.max(last.current, idx)];
        shown.slice(a, b + 1).forEach(({ f: x }) => next.add(x.id));
      } else if (next.has(f.id)) next.delete(f.id);
      else next.add(f.id);
      last.current = idx;
      setSel(next);
      return;
    }
    if (e.shiftKey && last.current != null) {
      const [a, b] = [Math.min(last.current, idx), Math.max(last.current, idx)];
      const target = !f.done;
      setDone(shown.slice(a, b + 1).map(({ f: x }) => x.id), target);
    } else {
      setDone([f.id], !f.done);
    }
    last.current = idx;
  };

  const markAllRemaining = () => {
    const ids = p.files.filter((f) => !f.done).map((f) => f.id);
    if (!ids.length) return;
    setDone(ids, true);
    toast(`${num(ids.length)} فایل انجام‌شده علامت خورد`, 'ok', { label: 'بازگردانی', run: () => setDone(ids, false) });
  };

  const bulk = (done) => {
    const ids = [...sel];
    setDone(ids, done);
    setSel(new Set());
  };

  const update = (patch) => dispatch({ type: 'updateProject', id: p.id, patch });
  const finishedDays = p.finishedAt ? daysBetween(new Date(p.createdAt), new Date(p.finishedAt)) + 1 : daysBetween(new Date(p.createdAt), new Date()) + 1;
  const workSec = projectWorkSec(p.id, state.workSessions);
  const hourly = workSec > 0 && m.earned > 0 ? m.earned / (workSec / 3600) : 0;
  const isTimerHere = activeTimer?.projectId === p.id;

  return (
    <div className="page">
      <div className="proj-head">
        <button className="back" onClick={() => go('projects')}>
          <Icon name="chevR" size={16} /> پروژه‌ها
        </button>
        <div className="proj-title">
          <ProjectAvatar name={p.name} size={56} />
          <div>
            <h1 title={p.name}>{p.name}</h1>
            <div className="proj-badges">
              <StatusBadge m={m} />
              <DeadlineBadge project={p} m={m} />
              {p.client && (
                <Badge tone="neutral" icon="user">
                  {p.client}
                </Badge>
              )}
              <Badge tone="neutral" icon="coin">
                {money(p.rate)} {TOMAN} / دقیقه
              </Badge>
            </div>
          </div>
        </div>
        <div className="page-actions">
          <Button icon="edit" onClick={() => setEditInfo(true)}>
            ویرایش
          </Button>
          {isTimerHere ? (
            <Button
              variant="primary"
              icon={activeTimer.running ? 'pause' : 'play'}
              onClick={activeTimer.running ? pauseTimer : resumeTimer}
            >
              <bdi dir="ltr">{clock(timerSec)}</bdi> · {activeTimer.running ? 'توقف' : 'ادامه'}
            </Button>
          ) : (
            <Button icon="play" onClick={() => startTimer(p)}>
              شروع تایمر
            </Button>
          )}
          {isTimerHere && (
            <Button icon="check" onClick={() => stopTimer(true)}>
              ثبت زمان
            </Button>
          )}
          <Button variant="primary" icon="receipt" onClick={() => setInvoiceOpen(true)}>
            صدور فاکتور
          </Button>
          <Button icon="download" onClick={async () => (await exportProjectCsv(p)) && toast('گزارش ذخیره شد')}>
            خروجی Excel
          </Button>
          <Button
            variant="danger-ghost"
            icon="trash"
            onClick={() =>
              setConfirm({
                title: 'حذف پروژه',
                message: `پروژه «${p.name}» با همه فایل‌ها و پرداخت‌هایش برای همیشه حذف شود؟`,
                run: () => {
                  dispatch({ type: 'deleteProject', id: p.id });
                  go('projects');
                  toast('پروژه حذف شد');
                },
              })
            }
          >
            حذف
          </Button>
        </div>
      </div>

      <div className="grid-stats six">
        <Stat icon="film" tone="violet" label="مجموع زمان" value={sec(m.totalSec)} unit="ثانیه" sub={<><bdi dir="ltr">{clock(m.totalSec)}</bdi> · {num(m.nFiles)} فایل{m.totalFrames > 0 ? ` · ${num(m.totalFrames)} فریم` : ''}</>} />
        <Stat icon="check" tone="cyan" label="انجام‌شده" value={sec(m.doneSec)} unit="ثانیه" sub={<><bdi dir="ltr">{clock(m.doneSec)}</bdi> · {num(m.doneFiles)} فایل{m.totalFrames > 0 ? ` · ${num(m.doneFrames)} فریم` : ''}</>} />
        <Stat icon="hourglass" tone="blue" label="باقی‌مانده" value={sec(m.remainSec)} unit="ثانیه" sub={<><bdi dir="ltr">{clock(m.remainSec)}</bdi> · {num(m.remainFiles)} فایل{m.totalFrames > 0 ? ` · ${num(m.remainFrames)} فریم` : ''}</>} />
        <Stat icon="coin" tone="green" label="درآمد کسب‌شده" value={money(m.earned)} unit={TOMAN} sub={`${num(m.progress * 100, 1)}٪ از مبلغ کل`} />
        <Stat icon="wallet" tone="amber" label="درآمد باقی‌مانده" value={money(m.remainCost)} unit={TOMAN} sub={`مبلغ کل: ${money(m.totalCost)}`} />
        <Stat icon="calendar" tone="pink" label={p.finishedAt ? 'مدت انجام پروژه' : 'روزهای سپری‌شده'} value={num(finishedDays)} unit="روز" sub={`شروع: ${fmtDate(p.createdAt)}${p.finishedAt ? ` · پایان: ${fmtDate(p.finishedAt)}` : ''}`} />
      </div>

      <Card className="progress-card">
        <div className="big-progress">
          <div className="bp-top">
            <b>{num(m.progress * 100, 1)}٪ انجام شده</b>
            <span className="muted">
              {workSec > 0 && (
                <>
                  زمان کار ثبت‌شده: <b>{longDur(workSec)}</b>
                  {hourly > 0 && (
                    <>
                      {' '}
                      · درآمد واقعی: <b className="money-text">{money(hourly)} {TOMAN}/ساعت</b>
                    </>
                  )}
                  {' · '}
                </>
              )}
              {pst?.etaDays != null && !m.isDone ? `پیش‌بینی پایان: ${fmtDateLong(pst.etaDate)} (${relDays(pst.etaDays)})` : m.isDone ? `تمام‌شده در ${fmtDateLong(p.finishedAt)}` : 'برای پیش‌بینی پایان، چند فایل را انجام‌شده علامت بزنید'}
            </span>
          </div>
          <Progress value={m.progress} hue={hue} height={14} />
        </div>
      </Card>

      <div className="proj-layout">
        <Card
          pad={false}
          title={`فایل‌ها (${num(m.nFiles)})`}
          icon="film"
          className="files-card"
          actions={
            <>
              <Button icon="checkAll" onClick={markAllRemaining} disabled={!m.remainFiles}>
                همه را انجام‌شده کن
              </Button>
              <Button icon="filePlus" onClick={() => setEditFile('new')}>
                فایل جدید
              </Button>
            </>
          }
        >
          <div className="files-toolbar">
            <div className="search">
              <Icon name="search" size={16} />
              <input placeholder="جستجوی فایل…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <Segmented
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: `همه (${num(m.nFiles)})` },
                { value: 'todo', label: `باقی‌مانده (${num(m.remainFiles)})` },
                { value: 'done', label: `انجام‌شده (${num(m.doneFiles)})` },
              ]}
            />
            <button className={`chip-btn ${selecting ? 'on' : ''}`} onClick={() => { setSelecting(!selecting); setSel(new Set()); }}>
              <Icon name="list" size={15} /> انتخاب گروهی
            </button>
          </div>

          {selecting && (
            <div className="bulkbar">
              <span>{num(sel.size)} فایل انتخاب شده</span>
              <Button onClick={() => setSel(new Set(shown.map(({ f }) => f.id)))}>انتخاب همه</Button>
              <Button variant="primary" icon="check" disabled={!sel.size} onClick={() => bulk(true)}>
                انجام شد
              </Button>
              <Button icon="undo" disabled={!sel.size} onClick={() => bulk(false)}>
                برگردان
              </Button>
              <Button
                variant="danger-ghost"
                icon="trash"
                disabled={!sel.size}
                onClick={() =>
                  setConfirm({
                    title: 'حذف فایل‌ها',
                    message: `${num(sel.size)} فایل از پروژه حذف شود؟ (مبلغ کل پروژه تغییر می‌کند)`,
                    run: () => {
                      dispatch({ type: 'deleteFiles', id: p.id, fileIds: [...sel] });
                      setSel(new Set());
                    },
                  })
                }
              >
                حذف
              </Button>
            </div>
          )}

          <div className="table-scroll files-scroll">
            <table className="table files">
              <thead>
                <tr>
                  <th style={{ width: 54 }} />
                  <th style={{ width: 46 }}>#</th>
                  <th>فایل</th>
                  <th>مدت</th>
                  <th>فریم</th>
                  <th>مبلغ ({TOMAN})</th>
                  <th>تاریخ انجام</th>
                  <th style={{ width: 84 }} />
                </tr>
              </thead>
              <tbody>
                {shown.map(({ f, i }, idx) => (
                  <tr
                    key={f.id}
                    className={`frow ${f.done ? 'done' : ''} ${sel.has(f.id) ? 'selected' : ''}`}
                    onClick={(e) => clickRow(e, f, idx)}
                  >
                    <td>
                      {selecting ? (
                        <label className="check" onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" checked={sel.has(f.id)} onChange={() => clickRow({}, f, idx)} />
                          <span />
                        </label>
                      ) : (
                        <span className={`donebox ${f.done ? 'on' : ''}`} style={{ '--h': hue }}>
                          <Icon name="check" size={15} stroke={3} />
                        </span>
                      )}
                    </td>
                    <td className="muted">{num(i + 1)}</td>
                    <td>
                      <div className="fname">
                        <b className="ellipsis" title={f.name}>
                          {f.folder && <em className="muted">{f.folder}/</em>}
                          {f.name}
                        </b>
                        {f.note && <small className="muted">📝 {f.note}</small>}
                      </div>
                    </td>
                    <td>
                      <span className="dur">{sec(f.durationSec)} ث</span>
                      <small className="muted"> · <bdi dir="ltr">{clock(f.durationSec)}</bdi></small>
                    </td>
                    <td className="muted">{f.frames ? num(f.frames) : '—'}</td>
                    <td className={f.done ? 'money-text' : ''}>{money(fileCost(f, p.rate))}</td>
                    <td className="muted">{f.doneAt ? fmtDateTime(f.doneAt) : '—'}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="row-actions">
                        <IconButton
                          icon={activeTimer?.fileId === f.id && activeTimer?.running ? 'pause' : 'play'}
                          title={activeTimer?.fileId === f.id && activeTimer?.running ? 'توقف تایمر' : 'شروع تایمر این فایل'}
                          onClick={() => {
                            if (activeTimer?.fileId === f.id) {
                              activeTimer.running ? pauseTimer() : resumeTimer();
                            } else {
                              startTimer(p, f);
                            }
                          }}
                        />
                        <IconButton icon="edit" title="ویرایش" onClick={() => setEditFile(f)} />
                        <IconButton
                          icon="trash"
                          title="حذف"
                          danger
                          onClick={() =>
                            setConfirm({
                              title: 'حذف فایل',
                              message: `فایل «${f.name}» از پروژه حذف شود؟`,
                              run: () => dispatch({ type: 'deleteFiles', id: p.id, fileIds: [f.id] }),
                            })
                          }
                        />
                      </div>
                    </td>
                  </tr>
                ))}
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={8} className="muted" style={{ textAlign: 'center', padding: 36 }}>
                      فایلی با این فیلتر وجود ندارد.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="files-hint muted small">
            <Icon name="info" size={14} /> روی هر ردیف کلیک کنید تا «انجام شد» ثبت شود. با نگه داشتن Shift چند ردیف پشت‌سرهم را یکجا علامت بزنید.
          </div>
        </Card>

        <div className="side-col">
          <InfoCard p={p} m={m} update={update} />
          <ProjectInvoicesCard p={p} onIssue={() => setInvoiceOpen(true)} go={go} />
        </div>
      </div>

      {editFile && (
        <FileModal
          file={editFile === 'new' ? null : editFile}
          rate={p.rate}
          onClose={() => setEditFile(null)}
          onSave={(patch) => {
            if (editFile === 'new') {
              dispatch({ type: 'addFile', id: p.id, file: patch });
            } else {
              dispatch({ type: 'updateFile', id: p.id, fileId: editFile.id, patch });
            }
            setEditFile(null);
          }}
        />
      )}
      <InvoiceModal open={invoiceOpen} projectId={p.id} onClose={() => setInvoiceOpen(false)} />
      {editInfo && <InfoModal p={p} onClose={() => setEditInfo(false)} onSave={(patch) => { update(patch); setEditInfo(false); }} />}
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

/* ---------------------------------------------------------------- side cards */
function InfoCard({ p, m, update }) {
  return (
    <Card title="اطلاعات پروژه" icon="info">
      <div className="info-grid">
        <Field label="نرخ هر دقیقه">
          <NumberField value={p.rate} onChange={(v) => update({ rate: v === '' ? 0 : v })} suffix={`${TOMAN} / دقیقه`} />
        </Field>
        <Field label="تاریخ شروع (افزودن فایل)">
          <DateField value={p.createdAt} onChange={(v) => v && update({ createdAt: v })} />
        </Field>
        <Field label="تاریخ پایان" hint={m.isDone ? 'پس از انجام شدن آخرین فایل خودکار ثبت شد؛ قابل ویرایش است.' : 'پس از انجام شدن همه فایل‌ها ثبت می‌شود.'}>
          {m.isDone ? (
            <DateField value={p.finishedAt} onChange={(v) => v && update({ finishedAt: v })} />
          ) : (
            <div className="input disabled">—</div>
          )}
        </Field>
        <Field label="مهلت تحویل">
          <DateField value={p.deadline} onChange={(v) => update({ deadline: v })} allowClear placeholder="بدون مهلت" keepTime={false} />
        </Field>
        <Field label="کارفرما">
          <input className="input" value={p.client || ''} onChange={(e) => update({ client: e.target.value })} placeholder="نام کارفرما" />
        </Field>
        <Field label="یادداشت">
          <textarea className="input" rows={3} value={p.notes || ''} onChange={(e) => update({ notes: e.target.value })} placeholder="یادداشت…" />
        </Field>
        {p.source && <p className="muted small">منبع: {p.source}</p>}
      </div>
    </Card>
  );
}

function ProjectInvoicesCard({ p, onIssue, go }) {
  const { state } = useStore();
  const list = state.invoices.filter((i) => i.projectId === p.id || (i.projectIds || []).includes(p.id));
  const invoiced = list.reduce(
    (s, i) => s + (i.lines || []).filter((l) => !l.projectId || l.projectId === p.id).reduce((x, l) => x + (l.amount || 0), 0),
    0,
  );
  return (
    <Card
      title="فاکتورهای این پروژه"
      icon="receipt"
      actions={
        <Button icon="plus" onClick={onIssue}>
          صدور فاکتور
        </Button>
      }
    >
      <div className="pay-sum" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <div>
          <span>تعداد فاکتور</span>
          <b>{num(list.length)}</b>
        </div>
        <div>
          <span>مبلغ فاکتور شده</span>
          <b className="money-text">{money(invoiced)}</b>
        </div>
      </div>
      {list.length === 0 ? (
        <p className="muted small">هنوز فاکتوری برای این پروژه صادر نشده است. پرداخت‌ها از بخش «مالی و فاکتور» روی هر فاکتور ثبت می‌شوند.</p>
      ) : (
        <ul className="pay-list">
          {list.map((inv) => {
            const paid = invoicePaid(inv);
            const rem = invoiceRemaining(inv);
            const st = invoiceStatus(inv);
            return (
              <li key={inv.id} className="clickable" onClick={() => go('finance')}>
                <div>
                  <b>فاکتور <bdi dir="ltr">{raw(inv.number)}</bdi></b>
                  <small className="muted block">
                    {fmtDate(inv.issuedAt)} · {money(inv.total)} {TOMAN}
                  </small>
                  <small className={rem > 0 ? 'amber-text block' : 'money-text block'}>
                    {st === 'paid' ? 'تسویه‌شده' : `پرداخت‌شده: ${money(paid)} · مانده: ${money(rem)}`}
                  </small>
                </div>
                <Badge tone={st === 'paid' ? 'green' : st === 'partial' ? 'cyan' : 'amber'}>
                  {st === 'paid' ? 'تسویه' : st === 'partial' ? 'جزئی' : 'باز'}
                </Badge>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/* ---------------------------------------------------------------- modals */
function FileModal({ file, rate, onClose, onSave }) {
  const [name, setName] = useState(file?.name || '');
  const [dur, setDur] = useState(file?.durationSec ?? '');
  const [frames, setFrames] = useState(file?.frames ?? '');
  const [note, setNote] = useState(file?.note || '');
  const [doneAt, setDoneAt] = useState(file?.doneAt || null);
  return (
    <Modal
      open
      onClose={onClose}
      title={file ? 'ویرایش فایل' : 'افزودن فایل'}
      icon={file ? 'edit' : 'filePlus'}
      width={500}
      footer={
        <>
          <Button onClick={onClose}>انصراف</Button>
          <Button
            variant="primary"
            icon="check"
            disabled={!name.trim() || dur === ''}
            onClick={() =>
              onSave({
                name: name.trim(),
                durationSec: Number(dur) || 0,
                frames: Number(frames) || 0,
                note: note.trim(),
                ...(file?.done ? { doneAt } : {}),
              })
            }
          >
            ذخیره
          </Button>
        </>
      }
    >
      <div className="form-col">
        <Field label="نام فایل">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <Field label="مدت (ثانیه)" hint={`مبلغ این فایل: ${money(((Number(dur) || 0) / 60) * rate)} ${TOMAN}`}>
          <NumberField value={dur} onChange={setDur} decimals={3} suffix="ثانیه" />
        </Field>
        <Field label="تعداد فریم (اختیاری)">
          <NumberField value={frames} onChange={setFrames} decimals={0} suffix="فریم" />
        </Field>
        {file?.done && (
          <Field label="تاریخ انجام">
            <DateField value={doneAt} onChange={(v) => v && setDoneAt(v)} />
          </Field>
        )}
        <Field label="یادداشت">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثلاً: نیاز به بازبینی" />
        </Field>
      </div>
    </Modal>
  );
}

function InfoModal({ p, onClose, onSave }) {
  const [name, setName] = useState(p.name);
  return (
    <Modal
      open
      onClose={onClose}
      title="ویرایش نام پروژه"
      icon="edit"
      width={460}
      footer={
        <>
          <Button onClick={onClose}>انصراف</Button>
          <Button variant="primary" icon="check" disabled={!name.trim()} onClick={() => onSave({ name: name.trim() })}>
            ذخیره
          </Button>
        </>
      }
    >
      <Field label="نام پروژه">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </Field>
    </Modal>
  );
}
