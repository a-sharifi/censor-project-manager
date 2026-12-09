import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Button, DateField, Field, Icon, Modal, NumberField, Progress } from './ui.jsx';
import { api } from '../lib/api.js';
import { uid } from '../lib/calc.js';
import { useStore } from '../lib/store.jsx';
import { bytes, fmtDate, money, num, sec, TOMAN, longDur } from '../lib/format.js';

const PHASES = {
  scan: 'در حال بررسی پوشه…',
  extract: 'در حال باز کردن فایل فشرده…',
  probe: 'در حال خواندن مدت‌زمان ویدیوها…',
};

const ERRORS = {
  PASSWORD: 'این فایل فشرده رمز دارد. ابتدا آن را بدون رمز دوباره بسازید.',
  EMPTY: 'هیچ فایل ویدیویی داخل این فایل پیدا نشد.',
  UNSUPPORTED: 'فرمت پشتیبانی نمی‌شود. فایل‌های RAR و ZIP، پوشه یا خود ویدیوها را انتخاب کنید.',
};

export default function ImportModal({ open, onClose, initialPath, onCreated }) {
  const { state, dispatch, toast } = useStore();
  const [stage, setStage] = useState('pick');
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);
  const [form, setForm] = useState({ name: '', rate: '', client: '', notes: '', createdAt: null, deadline: null });
  const [include, setInclude] = useState({});
  const startedFor = useRef(null);

  const reset = () => {
    setStage('pick');
    setProgress(null);
    setError('');
    setData(null);
    startedFor.current = null;
  };

  const run = async (src) => {
    setStage('analyzing');
    setError('');
    setProgress({ phase: 'extract', current: 0, total: 0 });
    const off = api.onProgress((p) => setProgress(p));
    const res = await api.analyze(src);
    off();
    if (!res.ok) {
      setError(ERRORS[res.code] || `خطا در خواندن فایل: ${res.message}`);
      setStage('pick');
      return;
    }
    const r = res.result;
    setData(r);
    setInclude(Object.fromEntries(r.files.map((_, i) => [i, true])));
    setForm({
      name: r.name,
      rate: state.settings.defaultRate || '',
      client: '',
      notes: '',
      createdAt: new Date().toISOString(),
      deadline: null,
    });
    setStage('review');
  };

  useEffect(() => {
    if (open && initialPath && startedFor.current !== initialPath) {
      startedFor.current = initialPath;
      run(initialPath);
    }
    if (!open) reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialPath]);

  const pick = async (kind) => {
    const p = await api.pickSource(kind);
    if (p) run(p);
  };

  const files = data?.files || [];
  const chosen = useMemo(() => files.filter((_, i) => include[i]), [files, include]);
  const totalSec = chosen.reduce((s, f) => s + f.durationSec, 0);
  const totalFrames = chosen.reduce((s, f) => s + (f.frames || 0), 0);
  const rateNum = Number(form.rate) || 0;
  const total = chosen.reduce((s, f) => s + Math.round((f.durationSec / 60) * rateNum), 0);
  const zero = chosen.filter((f) => !f.durationSec).length;
  const hint = useMemo(() => {
    const m = (data?.name || '').match(/(\d+(?:\.\d+)?)\s*s(?:ec)?\b/i);
    if (!m) return null;
    const exp = Number(m[1]);
    return { exp, ok: Math.abs(exp - totalSec) <= 1.5 };
  }, [data, totalSec]);
  const dupe = state.projects.some((p) => p.name.trim().toLowerCase() === form.name.trim().toLowerCase());

  const canSave = form.name.trim() && chosen.length > 0 && rateNum > 0;

  const save = () => {
    const id = uid();
    dispatch({
      type: 'addProject',
      project: {
        id,
        name: form.name.trim(),
        rate: rateNum,
        client: form.client.trim(),
        notes: form.notes.trim(),
        source: data.source,
        createdAt: form.createdAt,
        deadline: form.deadline,
        files: chosen,
      },
    });
    toast(`پروژه «${form.name.trim()}» با ${num(chosen.length)} فایل ساخته شد`);
    onClose();
    onCreated?.(id);
  };

  const allOn = chosen.length === files.length;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="پروژه جدید"
      icon="upload"
      width={stage === 'review' ? 860 : 560}
      footer={
        stage === 'review' ? (
          <>
            <div className="foot-summary">
              <span>
                <Icon name="film" size={15} /> {num(chosen.length)} فایل
              </span>
              <span>
                <Icon name="clock" size={15} /> {sec(totalSec)} ثانیه
              </span>
              {totalFrames > 0 && (
                <span>
                  <Icon name="layers" size={15} /> {num(totalFrames)} فریم
                </span>
              )}
              <span className="money">
                <Icon name="coin" size={15} /> {money(total)} {TOMAN}
              </span>
            </div>
            <Button onClick={reset}>انتخاب فایل دیگر</Button>
            <Button variant="primary" icon="check" disabled={!canSave} onClick={save}>
              ساخت پروژه
            </Button>
          </>
        ) : null
      }
    >
      {stage === 'pick' && (
        <div className="import-pick">
          <div className="dz">
            <div className="dz-ico">
              <Icon name="upload" size={34} />
            </div>
            <h3>فایل پروژه را اینجا رها کنید</h3>
            <p>فایل RAR یا ZIP (یا یک پوشه) را بکشید و رها کنید. نام فایل، نام پروژه می‌شود.</p>
            <div className="row-gap">
              <Button variant="primary" icon="file" onClick={() => pick('file')}>
                انتخاب فایل RAR / ZIP
              </Button>
              <Button icon="folder" onClick={() => pick('folder')}>
                انتخاب پوشه
              </Button>
            </div>
          </div>
          {error && (
            <div className="notice danger">
              <Icon name="alert" size={18} />
              {error}
            </div>
          )}
        </div>
      )}

      {stage === 'analyzing' && (
        <div className="analyzing">
          <div className="spinner" />
          <h3>{PHASES[progress?.phase] || 'در حال پردازش…'}</h3>
          {progress?.total > 0 && (
            <>
              <Progress value={progress.current / progress.total} height={10} />
              <div className="muted small">
                {num(progress.current)} از {num(progress.total)}
                {progress.file ? ` · ${progress.file}` : ''}
              </div>
            </>
          )}
          <p className="muted small">برای فایل‌های بزرگ ممکن است کمی طول بکشد.</p>
        </div>
      )}

      {stage === 'review' && data && (
        <div className="import-review">
          <div className="form-grid">
            <Field label="نام پروژه" hint={dupe ? 'پروژه‌ای با این نام قبلاً وجود دارد.' : 'از نام فایل گرفته شد؛ قابل ویرایش است.'}>
              <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="نرخ هر دقیقه">
              <NumberField
                value={form.rate}
                onChange={(v) => setForm({ ...form, rate: v })}
                suffix={`${TOMAN} / دقیقه`}
                placeholder="مثلاً ۵۰٬۰۰۰"
                autoFocus
              />
            </Field>
            <Field label="تاریخ شروع (تاریخ افزودن)">
              <DateField value={form.createdAt} onChange={(v) => setForm({ ...form, createdAt: v || new Date().toISOString() })} />
            </Field>
            <Field label="مهلت تحویل (اختیاری)">
              <DateField value={form.deadline} onChange={(v) => setForm({ ...form, deadline: v })} allowClear placeholder="بدون مهلت" />
            </Field>
            <Field label="کارفرما / مشتری (اختیاری)">
              <input className="input" value={form.client} onChange={(e) => setForm({ ...form, client: e.target.value })} />
            </Field>
            <Field label="یادداشت (اختیاری)">
              <input className="input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Field>
          </div>

          <div className="chips">
            <Badge tone="violet" icon="film">
              {num(files.length)} ویدیو
            </Badge>
            <Badge tone="cyan" icon="clock">
              مجموع {longDur(totalSec)}
            </Badge>
            {totalFrames > 0 && (
              <Badge tone="violet" icon="layers">
                {num(totalFrames)} فریم
              </Badge>
            )}
            {hint && (
              <Badge tone={hint.ok ? 'green' : 'amber'} icon={hint.ok ? 'check' : 'alert'}>
                نام فایل می‌گوید {num(hint.exp)} ثانیه — {hint.ok ? 'مطابقت دارد' : 'با مجموع تفاوت دارد'}
              </Badge>
            )}
            {zero > 0 && (
              <Badge tone="amber" icon="alert">
                {num(zero)} فایل بدون مدت‌زمان
              </Badge>
            )}
          </div>

          <div className="mini-table">
            <div className="mini-head">
              <label className="check">
                <input
                  type="checkbox"
                  checked={allOn}
                  onChange={(e) => setInclude(Object.fromEntries(files.map((_, i) => [i, e.target.checked])))}
                />
                <span />
              </label>
              <span style={{ flex: 1 }}>فایل</span>
              <span className="w-90">حجم</span>
              <span className="w-90">مدت</span>
              <span className="w-90">فریم</span>
              <span className="w-120">مبلغ</span>
            </div>
            <div className="mini-body">
              {files.map((f, i) => (
                <div key={i} className={`mini-row ${include[i] ? '' : 'off'}`}>
                  <label className="check">
                    <input type="checkbox" checked={!!include[i]} onChange={(e) => setInclude({ ...include, [i]: e.target.checked })} />
                    <span />
                  </label>
                  <span style={{ flex: 1 }} className="ellipsis" title={f.name}>
                    {f.folder && <em className="muted">{f.folder}/</em>}
                    {f.name}
                  </span>
                  <span className="w-90 muted"><bdi dir="ltr">{bytes(f.size)}</bdi></span>
                  <span className="w-90">{f.durationSec ? `${sec(f.durationSec)} ث` : '—'}</span>
                  <span className="w-90 muted">{f.frames ? num(f.frames) : '—'}</span>
                  <span className="w-120 money-text">{money(Math.round((f.durationSec / 60) * rateNum))}</span>
                </div>
              ))}
            </div>
          </div>
          <p className="muted small">شروع پروژه: {fmtDate(form.createdAt)} · تاریخ پایان به‌صورت خودکار با «انجام شد» زدن آخرین فایل ثبت می‌شود.</p>
        </div>
      )}
    </Modal>
  );
}
