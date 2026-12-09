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
import { hueOf, num } from './lib/format.js';

const NAV = [
  { key: 'overview', label: 'نمای کلی', icon: 'dashboard' },
  { key: 'projects', label: 'پروژه‌ها', icon: 'folder' },
  { key: 'finance', label: 'مالی و فاکتور', icon: 'receipt' },
  { key: 'stats', label: 'آمار و تحلیل', icon: 'chart' },
  { key: 'settings', label: 'تنظیمات', icon: 'settings' },
];

function Shell() {
  const { state, dispatch, ready, toasts } = useStore();
  const [route, setRoute] = useState({ page: 'overview', id: null });
  const [queue, setQueue] = useState([]); // paths waiting to be imported
  const [importOpen, setImportOpen] = useState(false);
  const [dragging, setDragging] = useState(false);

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
