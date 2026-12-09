import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Button, DateField, Field, Icon, Modal, NumberField } from './ui.jsx';
import { api } from '../lib/api.js';
import { useStore } from '../lib/store.jsx';
import { uid } from '../lib/calc.js';
import { buildInvoice, invoiceHtml, nextInvoiceNumber, pickFiles, invoicedFileIds } from '../lib/invoice.js';
import { hueOf, money, num, raw, sec, TOMAN } from '../lib/format.js';

/** Create an invoice for the done files of one or more projects in a chosen period, preview it and export a PDF. */
export default function InvoiceModal({ open, onClose, projectId, onIssued }) {
  const { state, dispatch, toast } = useStore();
  const { projects, invoices, settings } = state;
  const [selectedIds, setSelectedIds] = useState([]);

  const [from, setFrom] = useState(null);
  const [to, setTo] = useState(null);
  const [onlyNew, setOnlyNew] = useState(true);
  const [detailed, setDetailed] = useState(true);
  const [discount, setDiscount] = useState('');
  const [client, setClient] = useState('');
  const [note, setNote] = useState('');
  const [issuedAt, setIssuedAt] = useState(new Date().toISOString());
  const [fontCss, setFontCss] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.invoiceFontCss().then(setFontCss);
  }, []);

  // reset form when modal opens
  useEffect(() => {
    if (!open) return;
    const init = projectId ? [projectId] : projects[0]?.id ? [projects[0].id] : [];
    setSelectedIds(init);
    setFrom(null);
    setTo(null);
    setOnlyNew(true);
    setDetailed(true);
    setDiscount('');
    setNote('');
    setIssuedAt(new Date().toISOString());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, projectId]);

  const selectedProjects = useMemo(
    () => projects.filter((p) => selectedIds.includes(p.id)),
    [projects, selectedIds],
  );

  // auto-populate client name from selected projects
  useEffect(() => {
    const clients = [...new Set(selectedProjects.map((p) => (p.client || '').trim()).filter(Boolean))];
    setClient(clients.join('، '));
  }, [selectedIds.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  const items = useMemo(() => {
    const out = [];
    for (const p of selectedProjects) {
      for (const f of pickFiles(p, invoices, { from, to, onlyNew })) out.push({ project: p, file: f });
    }
    return out;
  }, [selectedProjects, invoices, from, to, onlyNew]);

  const number = nextInvoiceNumber(settings, new Date(issuedAt));
  const inv = useMemo(() => {
    if (!selectedProjects.length) return null;
    return buildInvoice(selectedProjects, items, {
      number,
      client,
      issuedAt,
      from,
      to,
      detailed,
      note,
      discount,
    });
  }, [selectedProjects, items, number, client, issuedAt, from, to, detailed, note, discount]);

  const html = useMemo(() => (inv ? invoiceHtml(inv, settings, fontCss) : ''), [inv, settings, fontCss]);

  const alreadyInvoiced = useMemo(
    () => selectedProjects.reduce((s, p) => s + invoicedFileIds(invoices, p.id).size, 0),
    [selectedProjects, invoices],
  );
  const doneCount = useMemo(
    () => selectedProjects.reduce((s, p) => s + p.files.filter((f) => f.done).length, 0),
    [selectedProjects],
  );
  const totalCount = useMemo(
    () => selectedProjects.reduce((s, p) => s + p.files.length, 0),
    [selectedProjects],
  );
  const canIssue = !!inv && items.length > 0 && inv.total >= 0;

  const toggleProject = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const issue = async (withPdf) => {
    const id = uid();
    const record = { ...inv, id };
    setBusy(true);
    try {
      let saved = null;
      if (withPdf) {
        const namePart =
          selectedProjects.length === 1
            ? selectedProjects[0].name.replace(/[\\/:*?"<>|]/g, '_')
            : `${selectedProjects.length}-projects`;
        saved = await api.invoicePdf({
          html,
          defaultName: `فاکتور-${inv.number}-${namePart}.pdf`,
        });
        if (!saved) return; // user cancelled save dialog
      }
      dispatch({ type: 'addInvoice', invoice: record });
      toast(
        withPdf ? `فاکتور ${raw(inv.number)} ساخته و PDF ذخیره شد` : `فاکتور ${raw(inv.number)} ثبت شد`,
        'ok',
        saved && api.isElectron ? { label: 'نمایش فایل', run: () => api.showFile(saved) } : undefined,
      );
      onIssued?.(record);
      onClose();
    } catch (e) {
      toast(`خطا در ساخت PDF: ${e.message || e}`, 'err');
    } finally {
      setBusy(false);
    }
  };

  // preview iframe sizing (scaled A4 page)
  const frame = useRef(null);
  const [frameH, setFrameH] = useState(1123);
  const SCALE = 0.62;
  const onFrameLoad = () => {
    try {
      const h = frame.current?.contentDocument?.documentElement?.scrollHeight;
      if (h) setFrameH(h);
    } catch {
      /* ignore */
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="صدور فاکتور"
      icon="receipt"
      width={1180}
      footer={
        <>
          {inv && (
            <div className="foot-summary">
              <span>
                <Icon name="layers" size={15} /> {num(selectedProjects.length)} پروژه
              </span>
              <span>
                <Icon name="film" size={15} /> {num(items.length)} فایل
              </span>
              <span>
                <Icon name="clock" size={15} /> {sec(inv.sec)} ثانیه
              </span>
              <span className="money">
                <Icon name="coin" size={15} /> {money(inv.payable)} {TOMAN}
              </span>
            </div>
          )}
          <Button onClick={onClose}>انصراف</Button>
          <Button icon="check" disabled={!canIssue || busy} onClick={() => issue(false)}>
            فقط ثبت فاکتور
          </Button>
          <Button variant="primary" icon="download" disabled={!canIssue || busy} onClick={() => issue(true)}>
            {busy ? 'در حال ساخت…' : 'صدور و دریافت PDF'}
          </Button>
        </>
      }
    >
      <div className="inv-layout">
        <div className="inv-form">
          <div className="field">
            <div className="multi-head">
              <span className="field-label">انتخاب پروژه‌ها ({num(selectedIds.length)} از {num(projects.length)})</span>
              <div className="multi-actions">
                <button
                  type="button"
                  className="link"
                  onClick={() => setSelectedIds(projects.map((p) => p.id))}
                >
                  انتخاب همه
                </button>
                {selectedIds.length > 0 && (
                  <button type="button" className="link danger" onClick={() => setSelectedIds([])}>
                    پاک کردن
                  </button>
                )}
              </div>
            </div>
            <div className="multi-list">
              {projects.map((p) => {
                const on = selectedIds.includes(p.id);
                const cnt = pickFiles(p, invoices, { from, to, onlyNew }).length;
                return (
                  <button
                    type="button"
                    key={p.id}
                    className={`multi-item ${on ? 'on' : ''}`}
                    onClick={() => toggleProject(p.id)}
                  >
                    <span className={`multi-check ${on ? 'on' : ''}`}>
                      <Icon name="check" size={12} stroke={3} />
                    </span>
                    <i className="multi-dot" style={{ background: `hsl(${hueOf(p.name)} 85% 62%)` }} />
                    <span className="ellipsis" dir="auto" title={p.name}>{p.name}</span>
                    <small className="muted">{num(cnt)} فایل</small>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedProjects.length > 0 && (
            <div className="chips tight">
              <Badge tone="green" icon="check">
                {num(doneCount)} فایل انجام‌شده از {num(totalCount)}
              </Badge>
              {alreadyInvoiced > 0 && (
                <Badge tone="violet" icon="receipt">
                  {num(alreadyInvoiced)} فایل قبلاً فاکتور شده
                </Badge>
              )}
            </div>
          )}

          <div className="form-grid">
            <Field label="از تاریخ (انجام کار)">
              <DateField value={from} onChange={setFrom} allowClear placeholder="ابتدای پروژه" keepTime={false} />
            </Field>
            <Field label="تا تاریخ">
              <DateField value={to} onChange={setTo} allowClear placeholder="امروز" keepTime={false} />
            </Field>
            <Field label="تاریخ صدور فاکتور">
              <DateField value={issuedAt} onChange={(v) => v && setIssuedAt(v)} keepTime={false} />
            </Field>
            <Field label="شماره فاکتور" hint="به‌صورت خودکار افزایش می‌یابد">
              <div className="input disabled">{inv ? raw(inv.number) : '—'}</div>
            </Field>
          </div>

          <div className="switches">
            <label className="switch">
              <input type="checkbox" checked={onlyNew} onChange={(e) => setOnlyNew(e.target.checked)} />
              <span />
              فقط فایل‌هایی که قبلاً در فاکتور نیامده‌اند
            </label>
            <label className="switch">
              <input type="checkbox" checked={detailed} onChange={(e) => setDetailed(e.target.checked)} />
              <span />
              نمایش لیست تک‌تک فایل‌ها در فاکتور
            </label>
          </div>

          <div className="form-grid">
            <Field label="نام کارفرما">
              <input className="input" value={client} onChange={(e) => setClient(e.target.value)} placeholder="نام مشتری" />
            </Field>
            <Field label="تخفیف (اختیاری)">
              <NumberField value={discount} onChange={setDiscount} suffix={TOMAN} />
            </Field>
            <Field label="یادداشت فاکتور (اختیاری)" className="span-2">
              <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={settings.invoiceNote} />
            </Field>
          </div>

          {selectedProjects.length > 0 && items.length === 0 && (
            <div className="notice warn">
              <Icon name="alert" size={18} />
              فایل انجام‌شده‌ای با این شرایط پیدا نشد. بازه تاریخ را تغییر دهید یا فایل‌ها را «انجام شد» کنید.
            </div>
          )}
          {!settings.bizName && (
            <div className="notice info">
              <Icon name="info" size={18} />
              نام شما، شماره تماس و شماره کارت/حساب را در «تنظیمات ← مشخصات فاکتور» به‌صورت یک‌بار ثبت کنید تا روی همه فاکتورها چاپ شود.
            </div>
          )}
        </div>

        <div className="inv-preview">
          <div className="inv-preview-head">
            <Icon name="file" size={15} /> پیش‌نمایش PDF
          </div>
          <div className="inv-frame-wrap">
            {inv ? (
              <div style={{ width: 794 * SCALE, height: frameH * SCALE, margin: '0 auto', direction: 'ltr' }}>
                <iframe
                  ref={frame}
                  title="invoice-preview"
                  sandbox="allow-same-origin"
                  srcDoc={html}
                  onLoad={onFrameLoad}
                  style={{ width: 794, height: frameH, transform: `scale(${SCALE})`, transformOrigin: 'top left', border: 0, background: '#fff', borderRadius: 4 }}
                />
              </div>
            ) : (
              <div className="muted" style={{ textAlign: 'center', padding: 60 }}>
                حداقل یک پروژه را انتخاب کنید تا پیش‌نمایش فاکتور نمایش داده شود.
              </div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
