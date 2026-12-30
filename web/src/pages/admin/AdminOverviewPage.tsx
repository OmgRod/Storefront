import { useEffect, useState } from 'react';
import { AdminSidebar } from '../../components/AdminSidebar';
import LoginPage from '../LoginPage';
import { RefreshCw, CheckCircle, AlertTriangle, ShieldCheck } from 'lucide-react';

export default function AdminOverviewPage() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [status, setStatus] = useState<any>(null);
  const [appsCount, setAppsCount] = useState(0);
  const [releaseCount, setReleaseCount] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const loadData = async () => {
    try {
      const authRes = await fetch('/api/auth/me');
      if (!authRes.ok) {
        setIsAuthenticated(false);
        return;
      }
      setIsAuthenticated(true);
    } catch {
      setIsAuthenticated(false);
      return;
    }

    const [st, ap, rel] = await Promise.all([
      fetch('/api/admin/status').then((r) => r.json()),
      fetch('/api/admin/apps').then((r) => r.json()),
      fetch('/api/admin/releases').then((r) => r.json()),
    ]);
    setStatus(st);
    setAppsCount(ap.apps?.length || 0);
    setReleaseCount(rel.releases?.length || 0);
  };

  useEffect(() => {
    loadData();
  }, []);

  if (isAuthenticated === false) {
    return <LoginPage />;
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col md:flex-row">
      <AdminSidebar
        currentTab="overview"
        appCount={appsCount}
        releaseCount={releaseCount}
        onLogout={async () => {
          await fetch('/api/auth/logout', { method: 'POST' });
          window.location.href = '/login';
        }}
      />

      <main className="flex-1 p-6 md:p-10 overflow-y-auto max-w-5xl">
        <header className="flex items-center justify-between pb-6 mb-8 border-b border-zinc-800/80">
          <div>
            <h2 className="text-xl font-bold tracking-tight">Overview &amp; System Status</h2>
            <p className="text-xs text-zinc-400">Monitor background services, sync status, and repository health.</p>
          </div>
          <button
            onClick={loadData}
            className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-medium hover:bg-zinc-800 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </header>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 mb-8">
          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5 shadow-xl">
            <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">Store Config</h3>
            <div className="flex items-center gap-2 text-sm font-medium">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <span>{status?.config?.appCount ?? appsCount} Apps Managed</span>
            </div>
            <p className="mt-2 text-[11px] text-zinc-500">
              Last loaded: {status?.config?.lastLoadedAt ? new Date(status.config.lastLoadedAt).toLocaleString() : 'Never'}
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5 shadow-xl">
            <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">Desktop Repos</h3>
            <div className="flex items-center gap-2 text-sm font-medium">
              {status?.scheduler?.running ? (
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
              ) : (
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-zinc-600" />
              )}
              <span>{status?.scheduler?.running ? 'Refreshing...' : 'Scoop, Homebrew, APT, Flatpak'}</span>
            </div>
            <p className="mt-2 text-[11px] text-zinc-500">
              Last refreshed: {status?.scheduler?.lastRunAt ? new Date(status.scheduler.lastRunAt).toLocaleString() : 'Never'}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                onClick={async () => {
                  notify('Refreshing all repositories...');
                  const r = await fetch('/api/admin/rebuild/all', { method: 'POST' });
                  notify(r.ok ? 'All repositories refreshed' : 'Refresh failed');
                  loadData();
                }}
                className="rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium hover:bg-zinc-700 cursor-pointer"
              >
                Refresh All Repos
              </button>
              <select
                value={status?.scheduler?.intervalMinutes ?? 0}
                onChange={async (e) => {
                  const intervalMinutes = Number(e.target.value);
                  const r = await fetch('/api/admin/scheduler', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ intervalMinutes }),
                  });
                  notify(
                    r.ok
                      ? intervalMinutes === 0
                        ? 'Auto refresh disabled'
                        : `Auto refresh set to every ${intervalMinutes}m`
                      : 'Failed to update schedule'
                  );
                  loadData();
                }}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-200"
              >
                <option value={0}>Auto: Off</option>
                <option value={15}>Every 15 min</option>
                <option value={60}>Every 1 hour</option>
                <option value={360}>Every 6 hours</option>
                <option value={1440}>Every 24 hours</option>
              </select>
            </div>
            {status?.scheduler?.lastError && (
              <p className="mt-2 text-[11px] text-red-300">{status.scheduler.lastError}</p>
            )}
          </div>

          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5 shadow-xl">
            <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">AltStore Index</h3>
            <div className="flex items-center gap-2 text-sm font-medium">
              {status?.altstore?.ready ? <CheckCircle className="h-4 w-4 text-emerald-400" /> : <AlertTriangle className="h-4 w-4 text-amber-400" />}
              <span>{status?.altstore?.ready ? 'Ready & Active' : 'Not Generated'}</span>
            </div>
            <p className="mt-2 text-[11px] text-zinc-500">
              Last updated: {status?.altstore?.lastUpdatedAt ? new Date(status.altstore.lastUpdatedAt).toLocaleString() : 'Never'}
            </p>
            <button
              onClick={async () => {
                const r = await fetch('/api/admin/rebuild/altstore', { method: 'POST' });
                if (r.ok) {
                  notify('AltStore index rebuilt successfully');
                  loadData();
                } else {
                  notify('Failed to rebuild AltStore index');
                }
              }}
              className="mt-3 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium hover:bg-zinc-700 cursor-pointer"
            >
              Rebuild AltStore
            </button>
          </div>

          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5 shadow-xl">
            <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">F-Droid Repo</h3>
            <div className="flex items-center gap-2 text-sm font-medium">
              {status?.fdroid?.running ? (
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
              ) : (
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-zinc-600" />
              )}
              <span>{status?.fdroid?.running ? 'Updating Repo...' : 'Idle'}</span>
            </div>
            <p className="mt-2 text-[11px] text-zinc-500">
              Last updated: {status?.fdroid?.lastUpdatedAt ? new Date(status.fdroid.lastUpdatedAt).toLocaleString() : 'Never'}
            </p>
            <button
              onClick={async () => {
                const r = await fetch('/api/admin/rebuild/fdroid', { method: 'POST' });
                if (r.ok) {
                  notify('F-Droid index generation queued');
                  loadData();
                } else {
                  notify('Failed to queue F-Droid update');
                }
              }}
              className="mt-3 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium hover:bg-zinc-700 cursor-pointer"
            >
              Trigger F-Droid Build
            </button>
          </div>
        </div>
      </main>

      {toast && (
        <div className="fixed right-5 bottom-5 z-50 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs font-medium text-white shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
