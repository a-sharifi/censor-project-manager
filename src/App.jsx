import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StoreProvider, useStore } from './lib/store.jsx';
import { api } from './lib/api.js';
import { metrics } from './lib/calc.js';
import { Icon, Toasts, Progress } from './components/ui.jsx';
import ImportModal from './components/ImportModal.jsx';
import OverviewPage from './pages/OverviewPage.jsx';
import ProjectsPage from './pages/ProjectsPage.jsx';
import ProjectPage from './pages/ProjectPage.jsx';
import StatsPage from './pages/StatsPage.jsx';
import FinancePage from './pages/FinancePage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import { hueOf, num, clock, raw } from './lib/format.js';

const NAV = [
  { key: 'overview', label: 'نمای کلی', icon: 'dashboard' },
  { key: 'projects', label: 'پروژه‌ها', icon: 'folder' },
  { key: 'finance', label: 'مالی و فاکتور', icon: 'receipt' },
  { key: 'stats', label: 'آمار و تحلیل', icon: 'chart' },
  { key: 'settings', label: 'تنظیمات', icon: 'settings' },
];

function Shell() {
  const { state, dispatch, ready, toasts, activeTimer, timerSec, pauseTimer, resumeTimer, stopTimer } = useStore();
  const [route, setRoute] = useState({ page: 'overview', id: null });
  const [queue, setQueue] = useState([]); // paths waiting to be imported
  const [importOpen, setImportOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [update, setUpdate] = useState(null);
  const [dlPct, setDlPct] = useState(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);

  /* ---- auto-update check on startup ---- */
  useEffect(() => {
    if (!api.isElectron) return undefined;
    const t = setTimeout(async () => {
      const res = await api.checkUpdate();
      if (res?.ok && res.hasUpdate) setUpdate(res);
    }, 2500);
    return () => clearTimeout(t);
  }, []);

  const installUpdate = async () => {
    if (!update) return;
    if (!update.asset) {
      api.openUrl(update.url);
      return;
    }
    setDlPct(0);
    const off = api.onUpdateProgress((p) => setDlPct(Math.round((p.pct || 0) * 100)));
    const res = await api.downloadUpdate({ url: update.asset.url, name: update.asset.name });
    off();
    setDlPct(null);
    if (!res?.ok) api.openUrl(update.url);
  };

  const go = useCallback((page, id = null) => {
    setRoute({ page, id });
    document.querySelector('.main')?.scrollTo({ top: 0 });
  }, []);

  /* ---- global drag & drop ---- */
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    const enter = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth += 1;
      setDragging(true);
    };
    const over = (e) => hasFiles(e) && e.preventDefault();
    const leave = (e) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const drop = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      const paths = [...e.dataTransfer.files].map((f) => api.pathForFile(f)).filter(Boolean);
      if (paths.length) {
        setQueue((q) => [...q, ...paths]);
        setImportOpen(true);
      }
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, []);

  const openImport = () => {
    setQueue([]);
    setImportOpen(true);
  };
  const nextInQueue = () => {
    setQueue((q) => {
      const rest = q.slice(1);
      if (!rest.length) setImportOpen(false);
      return rest;
    });
  };

  const sideProjects = useMemo(
    () =>
      state.projects
        .map((p) => ({ p, m: metrics(p) }))
        .filter(({ m }) => !m.isDone)
        .slice(0, 6),
    [state.projects],
  );

  if (!ready) return <div className="boot"><div className="spinner" /></div>;

  const page = route.page;
  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="logo">
            <Icon name="film" size={22} stroke={2.2} />
          </div>
          <div>
            <b>Roto Manager</b>
            <small>مدیریت پروژه‌های تدوین</small>
          </div>
        </div>

        <button className="new-btn" onClick={openImport}>
          <Icon name="plus" size={18} stroke={2.4} /> پروژه جدید
        </button>

        <nav>
          {NAV.map((n) => (
            <button
              key={n.key}
              className={`nav-item ${page === n.key || (page === 'project' && n.key === 'projects') ? 'on' : ''}`}
              onClick={() => go(n.key)}
            >
              <Icon name={n.icon} size={19} />
              <span>{n.label}</span>
              {n.key === 'projects' && state.projects.length > 0 && <em>{num(state.projects.length)}</em>}
            </button>
          ))}
        </nav>

        {sideProjects.length > 0 && (
          <div className="side-projects">
            <div className="side-title">پروژه‌های در جریان</div>
            {sideProjects.map(({ p, m }) => (
              <button key={p.id} className={`side-proj ${route.id === p.id ? 'on' : ''}`} onClick={() => go('project', p.id)}>
                <span className="side-proj-top">
                  <i style={{ background: `hsl(${hueOf(p.name)} 85% 62%)` }} />
                  <span className="ellipsis" dir="auto" title={p.name}>{p.name}</span>
                </span>
                <Progress value={m.progress} hue={hueOf(p.name)} height={4} />
              </button>
            ))}
          </div>
        )}

        <div className="side-footer">
          {activeTimer && (
            <div className={`timer-pill ${activeTimer.running ? 'running' : ''}`}>
              <div className="timer-top">
                <span className="timer-dot" />
                <b className="timer-clock"><bdi dir="ltr">{clock(timerSec)}</bdi></b>
                <div className="timer-btns">
                  <button
                    className="icon-btn"
                    title={activeTimer.running ? 'توقف موقت' : 'ادامه'}
                    onClick={activeTimer.running ? pauseTimer : resumeTimer}
                  >
                    <Icon name={activeTimer.running ? 'pause' : 'play'} size={14} />
                  </button>
                  <button className="icon-btn" title="ذخیره و پایان" onClick={() => stopTimer(true)}>
                    <Icon name="check" size={14} />
                  </button>
                  <button className="icon-btn danger" title="انصراف" onClick={() => stopTimer(false)}>
                    <Icon name="x" size={14} />
                  </button>
                </div>
              </div>
              <small className="ellipsis" dir="auto" title={activeTimer.fileName || activeTimer.projectName}>
                {activeTimer.projectName}
                {activeTimer.fileName ? ` · ${activeTimer.fileName}` : ''}
              </small>
            </div>
          )}
          <button
            className="theme-toggle"
            onClick={() => dispatch({ type: 'settings', patch: { theme: state.settings.theme === 'dark' ? 'light' : 'dark' } })}
            title="تغییر پوسته"
          >
            <Icon name={state.settings.theme === 'dark' ? 'sun' : 'moon'} size={16} />
            <span>{state.settings.theme === 'dark' ? 'حالت روشن' : 'حالت تیره'}</span>
          </button>
        </div>
      </aside>

      <main className="main">
        {update && !updateDismissed && (
          <div className="update-banner">
            <div className="update-info">
              <Icon name="sparkle" size={18} />
              <span>
                نسخه جدید <b><bdi dir="ltr">v{raw(update.latest)}</bdi></b> آماده است! (نسخه فعلی: <bdi dir="ltr">v{raw(update.current)}</bdi>)
              </span>
            </div>
            <div className="update-actions">
              <button className="btn btn-primary" disabled={dlPct !== null} onClick={installUpdate}>
                <Icon name="download" size={15} />
                {dlPct !== null ? `در حال دانلود ${num(dlPct)}٪…` : 'دانلود و نصب'}
              </button>
              <button className="btn" onClick={() => api.openUrl(update.url)}>
                تغییرات
              </button>
              <button className="icon-btn" title="بستن" onClick={() => setUpdateDismissed(true)}>
                <Icon name="x" size={15} />
              </button>
            </div>
          </div>
        )}
        {page === 'overview' && <OverviewPage go={go} openImport={openImport} />}
        {page === 'projects' && <ProjectsPage go={go} openImport={openImport} />}
        {page === 'project' && <ProjectPage key={route.id} id={route.id} go={go} />}
        {page === 'stats' && <StatsPage go={go} />}
        {page === 'finance' && <FinancePage go={go} />}
        {page === 'settings' && <SettingsPage />}
      </main>

      <ImportModal
        key={queue[0] || 'manual'}
        open={importOpen}
        initialPath={queue[0]}
        onClose={nextInQueue}
        onCreated={(id) => {
          nextInQueue();
          go('project', id);
        }}
      />

      {dragging && (
        <div className="drop-overlay">
          <div className="drop-box">
            <Icon name="upload" size={54} />
            <h2>فایل پروژه را رها کنید</h2>
            <p>RAR · ZIP · پوشه</p>
          </div>
        </div>
      )}
      <Toasts toasts={toasts} />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
