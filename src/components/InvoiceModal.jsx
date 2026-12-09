import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Button, DateField, Field, Icon, Modal, NumberField } from './ui.jsx';
import { api } from '../lib/api.js';
import { useStore } from '../lib/store.jsx';
import { metrics, uid } from '../lib/calc.js';
import { buildInvoice, defaultPrepaid, invoiceHtml, nextInvoiceNumber, pickFiles, invoicedFileIds } from '../lib/invoice.js';
import { money, num, raw, sec, TOMAN } from '../lib/format.js';

/** Create an invoice for the done files of a project in a chosen period, preview it and export a PDF. */
export default function InvoiceModal({ open, onClose, projectId, onIssued }) {
  const { state, dispatch, toast } = useStore();
  const { projects, invoices, settings } = state;
  const [pid, setPid] = useState(projectId || projects[0]?.id || '');
  const project = projects.find((p) => p.id === pid);

  const [from, setFrom] = useState(null);
  const [to, setTo] = useState(null);
  const [onlyNew, setOnlyNew] = useState(true);
  const [detailed, setDetailed] = useState(true);
  const [discount, setDiscount] = useState('');
  const [prepaid, setPrepaid] = useState('');
  const [prepaidTouched, setPrepaidTouched] = useState(false);
  const [client, setClient] = useState('');
  const [note, setNote] = useState('');
  const [issuedAt, setIssuedAt] = useState(new Date().toISOString());
  const [fontCss, setFontCss] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.invoiceFontCss().then(setFontCss);
  }, []);

  // reset the form when another project is chosen / modal reopens
  useEffect(() => {
    if (!open) return;
    const id = projectId || projects[0]?.id || '';
    setPid(id);
    setFrom(null);
    setTo(null);
    setOnlyNew(true);
    setDetailed(true);
    setDiscount('');
    setNote('');
    setPrepaidTouched(false);
    setIssuedAt(new Date().toISOString());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, projectId]);

  useEffect(() => {
    setClient(project?.client || '');
    setPrepaidTouched(false);
  }, [pid]); // eslint-disable-line react-hooks/exhaustive-deps

  const files = useMemo(
    () => (project ? pickFiles(project, invoices, { from, to, onlyNew }) : []),
    [project, invoices, from, to, onlyNew],
  );

  const rawAmount = useMemo(() => (project ? buildInvoice(project, files, {}).amount : 0), [project, files]);
  const suggestedPrepaid = useMemo(
    () => (project ? defaultPrepaid(project, invoices, Math.max(0, rawAmount - (Number(discount) || 0))) : 0),
    [project, invoices, rawAmount, discount],
  );
  const prepaidValue = prepaidTouched ? prepaid : suggestedPrepaid;

  const number = nextInvoiceNumber(settings, new Date(issuedAt));
  const inv = useMemo(() => {
    if (!project) return null;
    return buildInvoice(project, files, {
      number,
      client,
      issuedAt,
      from,
      to,
      detailed,
      note,
      discount,
      prepaid: prepaidValue,
    });
  }, [project, files, number, client, issuedAt, from, to, detailed, note, discount, prepaidValue]);

  const html = useMemo(() => (inv ? invoiceHtml(inv, settings, fontCss) : ''), [inv, settings, fontCss]);

  const alreadyInvoiced = project ? invoicedFileIds(invoices, project.id).size : 0;
  const doneCount = project ? project.files.filter((f) => f.done).length : 0;
  const m = project ? metrics(project) : null;
  const canIssue = !!inv && files.length > 0 && inv.total >= 0;

  const issue = async (withPdf) => {
    const id = uid();
    const record = { ...inv, id };
    setBusy(true);
    try {
      let saved = null;
      if (withPdf) {
        saved = await api.invoicePdf({
          html,
          defaultName: `فاکتور-${inv.number}-${project.name.replace(/[\\/:*?"<>|]/g, '_')}.pdf`,
        });
        if (!saved) return; // user cancelled the save dialog — don't create the invoice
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
                <Icon name="film" size={15} /> {num(files.length)} فایل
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
          <Field label="پروژه">
            <select className="select full" value={pid} onChange={(e) => setPid(e.target.value)} disabled={!!projectId}>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>

          {project && (
            <div className="chips tight">
              <Badge tone="green" icon="check">
                {num(doneCount)} فایل انجام‌شده از {num(m.nFiles)}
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
            <Field label="پرداخت شده تاکنون" hint="از پرداخت‌های ثبت‌شده پروژه محاسبه شده است">
              <NumberField
                value={prepaidValue}
                onChange={(v) => {
                  setPrepaidTouched(true);
                  setPrepaid(v === '' ? 0 : v);
                }}
                suffix={TOMAN}
              />
            </Field>
            <Field label="یادداشت فاکتور (اختیاری)">
              <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={settings.invoiceNote} />
            </Field>
          </div>

          {project && files.length === 0 && (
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
          </div>
        </div>
      </div>
    </Modal>
  );
}
