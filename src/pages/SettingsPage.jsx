import React, { useEffect, useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { api } from '../lib/api.js';
import { Button, Card, Confirm, Field, Icon, NumberField, Segmented } from '../components/ui.jsx';
import { PageHead } from './OverviewPage.jsx';
import { TOMAN, raw } from '../lib/format.js';
import { exportAllCsv } from '../lib/exportCsv.js';
import { toJ, MONTHS } from '../lib/jalali.js';

export default function SettingsPage() {
  const { state, dispatch, toast, replaceAll } = useStore();
  const s = state.settings;
  const [info, setInfo] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [restore, setRestore] = useState(null);
  const [checking, setChecking] = useState(false);
  const [upd, setUpd] = useState(null);

  const checkNow = async () => {
    setChecking(true);
    const r = await api.checkUpdate();
    setChecking(false);
    setUpd(r);
    if (!r?.ok) toast('اتصال به GitHub برقرار نشد', 'err');
    else if (!r.hasUpdate) toast('برنامه به‌روز است');
  };

  useEffect(() => {
    api.info().then(setInfo);
  }, []);

  const set = (patch) => dispatch({ type: 'settings', patch });

  const backup = async () => {
    const d = new Date();
    const j = toJ(d);
    const name = `roto-backup-${j.jy}-${String(j.jm).padStart(2, '0')}-${String(j.jd).padStart(2, '0')}.json`;
    const ok = await api.exportFile({ defaultName: name, content: JSON.stringify(state, null, 2), filters: [{ name: 'JSON', extensions: ['json'] }] });
    if (ok) toast('نسخه پشتیبان ذخیره شد');
  };

  const doRestore = async () => {
    const d = await api.importBackup();
    if (!d) return;
    if (!Array.isArray(d.projects)) {
      toast('فایل انتخاب‌شده نسخه پشتیبان معتبر نیست', 'err');
      return;
    }
    setRestore(d);
  };

  return (
    <div className="page narrow">
      <PageHead title="تنظیمات" sub="ظاهر برنامه، پیش‌فرض‌ها و مدیریت داده‌ها" />

      <Card title="ظاهر" icon="sparkle">
        <div className="settings-row">
          <div>
            <b>پوسته</b>
            <p className="muted small">حالت تیره یا روشن</p>
          </div>
          <Segmented
            value={s.theme}
            onChange={(v) => set({ theme: v })}
            options={[
              { value: 'dark', label: 'تیره', icon: 'moon' },
              { value: 'light', label: 'روشن', icon: 'sun' },
            ]}
          />
        </div>
        <div className="settings-row">
          <div>
            <b>نمایش ارقام</b>
            <p className="muted small">ارقام فارسی (۱۲۳) یا لاتین (123)</p>
          </div>
          <Segmented
            value={s.digits}
            onChange={(v) => set({ digits: v })}
            options={[
              { value: 'fa', label: '۱۲۳ فارسی' },
              { value: 'en', label: '123 لاتین' },
            ]}
          />
        </div>
      </Card>

      <Card title="پیش‌فرض‌ها" icon="target">
        <div className="settings-row">
          <div>
            <b>نرخ پیش‌فرض هر دقیقه</b>
            <p className="muted small">هنگام ساخت پروژه جدید به‌صورت خودکار پر می‌شود</p>
          </div>
          <div style={{ width: 250 }}>
            <NumberField value={s.defaultRate} onChange={(v) => set({ defaultRate: v === '' ? 0 : v })} suffix={`${TOMAN} / دقیقه`} />
          </div>
        </div>
        <div className="settings-row">
          <div>
            <b>هدف روزانه</b>
            <p className="muted small">چند ثانیه ویدیو در روز؟ (۰ = غیرفعال)</p>
          </div>
          <div style={{ width: 250 }}>
            <NumberField value={s.dailyGoalSec} onChange={(v) => set({ dailyGoalSec: v === '' ? 0 : v })} suffix="ثانیه" />
          </div>
        </div>
      </Card>

      <Card title="مشخصات فاکتور" icon="receipt">
        <p className="muted small" style={{ marginBottom: 14 }}>
          این اطلاعات بالای همه فاکتورهای PDF چاپ می‌شود.
        </p>
        <div className="form-grid">
          <Field label="نام شما / استودیو">
            <input className="input" value={s.bizName || ''} onChange={(e) => set({ bizName: e.target.value })} placeholder="مثلاً سارا محمدی" />
          </Field>
          <Field label="شماره تماس">
            <input className="input ltr-input" value={s.bizPhone || ''} onChange={(e) => set({ bizPhone: e.target.value })} placeholder="09xx xxx xxxx" />
          </Field>
          <Field label="اطلاعات پرداخت (کارت / شبا)" className="span-2">
            <textarea
              className="input"
              rows={3}
              value={s.bizPayInfo || ''}
              onChange={(e) => set({ bizPayInfo: e.target.value })}
              placeholder={'شماره کارت: 6037-xxxx-xxxx-xxxx\nبه نام: …'}
            />
          </Field>
          <Field label="یادداشت پیش‌فرض زیر فاکتور">
            <input className="input" value={s.invoiceNote || ''} onChange={(e) => set({ invoiceNote: e.target.value })} />
          </Field>
          <Field label="شماره فاکتور بعدی">
            <NumberField value={s.invoiceSeq} onChange={(v) => set({ invoiceSeq: v === '' ? 1 : Math.max(1, v) })} />
          </Field>
        </div>
      </Card>

      <Card title="داده‌ها و پشتیبان‌گیری" icon="database">
        <div className="settings-row">
          <div>
            <b>نسخه پشتیبان</b>
            <p className="muted small">همه پروژه‌ها و تنظیمات در یک فایل JSON ذخیره می‌شود. برنامه خودکار هم نسخه‌های پشتیبان نگه می‌دارد.</p>
          </div>
          <div className="row-gap">
            <Button icon="download" onClick={backup}>
              ذخیره نسخه پشتیبان
            </Button>
            <Button icon="upload" onClick={doRestore}>
              بازیابی
            </Button>
          </div>
        </div>
        <div className="settings-row">
          <div>
            <b>گزارش Excel همه پروژه‌ها</b>
            <p className="muted small">فایل CSV که با Excel باز می‌شود</p>
          </div>
          <Button
            icon="download"
            onClick={async () => (await exportAllCsv(state.projects)) && toast('گزارش ذخیره شد')}
            disabled={!state.projects.length}
          >
            خروجی CSV
          </Button>
        </div>
        {info && (
          <div className="settings-row">
            <div>
              <b>محل ذخیره داده‌ها</b>
              <p className="muted small ltr-text">{info.dataDir}</p>
            </div>
            {api.isElectron && (
              <Button icon="folder" onClick={() => api.openDataDir()}>
                باز کردن پوشه
              </Button>
            )}
          </div>
        )}
        <div className="settings-row">
          <div>
            <b className="red-text">حذف همه داده‌ها</b>
            <p className="muted small">همه پروژه‌ها برای همیشه پاک می‌شوند.</p>
          </div>
          <Button variant="danger-ghost" icon="trash" onClick={() => setConfirmReset(true)}>
            حذف همه
          </Button>
        </div>
      </Card>

      <Card title="درباره و بروزرسانی" icon="info">
        <div className="settings-row">
          <div>
            <b>Roto Manager · نسخه <bdi dir="ltr">{raw(info?.version || '1.4.0')}</bdi></b>
            <p className="muted small">
              مدیریت پروژه، محاسبه درآمد و آمار برای تدوینگران. تمام اطلاعات فقط روی همین کامپیوتر ذخیره می‌شود.
            </p>
            {upd?.ok && upd.hasUpdate && (
              <p className="money-text small" style={{ marginTop: 6 }}>
                نسخه جدید <bdi dir="ltr">v{raw(upd.latest)}</bdi> منتشر شده است!
              </p>
            )}
          </div>
          <div className="row-gap">
            {upd?.ok && upd.hasUpdate ? (
              <Button variant="primary" icon="download" onClick={() => api.openUrl(upd.url)}>
                دریافت نسخه جدید
              </Button>
            ) : (
              <Button icon="sparkle" disabled={checking} onClick={checkNow}>
                {checking ? 'در حال بررسی…' : 'بررسی بروزرسانی'}
              </Button>
            )}
          </div>
        </div>
      </Card>

      <Confirm
        open={confirmReset}
        danger
        title="حذف همه داده‌ها"
        message="این کار غیرقابل بازگشت است. بهتر است ابتدا یک نسخه پشتیبان ذخیره کنید. ادامه می‌دهید؟"
        confirmLabel="بله، همه را حذف کن"
        onConfirm={() => {
          dispatch({ type: 'reset' });
          toast('همه داده‌ها حذف شد');
        }}
        onClose={() => setConfirmReset(false)}
      />
      <Confirm
        open={!!restore}
        danger
        title="بازیابی نسخه پشتیبان"
        message={`این نسخه ${restore?.projects?.length || 0} پروژه دارد. داده‌های فعلی با آن جایگزین می‌شوند. ادامه می‌دهید؟`}
        confirmLabel="بازیابی"
        onConfirm={() => {
          replaceAll(restore);
          toast('نسخه پشتیبان بازیابی شد');
        }}
        onClose={() => setRestore(null)}
      />
    </div>
  );
}
