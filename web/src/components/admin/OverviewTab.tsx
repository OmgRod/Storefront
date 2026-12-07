import { CheckCircle2, AlertTriangle } from 'lucide-react';

interface SystemStatus {
  altstore: { ready: boolean; lastUpdatedAt: string | null };
  fdroid: { running: boolean; lastUpdatedAt: string | null; lastError: string | null };
  scheduler?: { running: boolean; intervalMinutes: number; lastRunAt: string | null; lastError: string | null };
  config: { appCount: number };
}

export function OverviewTab({
  status,
  notify,
  loadAll,
}: {
  status: SystemStatus | null;
  notify: (msg: string) => void;
  loadAll: () => void;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Desktop Repos &amp; Cron</h2>
          <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-xs font-medium text-sky-300">
            {status?.scheduler?.running ? 'Refreshing...' : 'Live'}
          </span>
        </div>
        <p className="mt-2 text-xs text-zinc-400">
          Scoop, Homebrew, and APT serve live from DB. Last refresh:{' '}
          {status?.scheduler?.lastRunAt
            ? new Date(status.scheduler.lastRunAt).toLocaleString()
            : 'Never'}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            onClick={async () => {
              notify('Refreshing all repositories...');
              const r = await fetch('/api/admin/rebuild/all', { method: 'POST' });
              notify(r.ok ? 'All repositories refreshed' : 'Refresh failed');
              loadAll();
            }}
            className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium hover:bg-zinc-700 cursor-pointer"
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
                    ? 'Cron refresh disabled'
                    : `Cron refresh set to every ${intervalMinutes}m`
                  : 'Failed to update schedule'
              );
              loadAll();
            }}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200"
          >
            <option value={0}>Cron: Off</option>
            <option value={15}>Cron: Every 15 min</option>
            <option value={60}>Cron: Every 1 hour</option>
            <option value={360}>Cron: Every 6 hours</option>
            <option value={1440}>Cron: Every 24 hours</option>
          </select>
        </div>
        {status?.scheduler?.lastError && (
          <p className="mt-2 text-[11px] text-red-300">{status.scheduler.lastError}</p>
        )}
      </div>

      <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">AltStore Source</h2>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
              status?.altstore.ready
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-amber-500/15 text-amber-300'
            }`}
          >
            <CheckCircle2 className="h-3 w-3" />
            {status?.altstore.ready ? 'Healthy' : 'Empty'}
          </span>
        </div>
        <p className="mt-2 text-xs text-zinc-400">
          {status?.altstore.lastUpdatedAt
            ? `Updated ${new Date(status.altstore.lastUpdatedAt).toLocaleString()}`
            : 'Not generated yet'}
        </p>
        <button
          onClick={async () => {
            const r = await fetch('/api/admin/rebuild/altstore', { method: 'POST' });
            notify(r.ok ? 'AltStore index rebuilt' : 'Rebuild failed');
            loadAll();
          }}
          className="mt-4 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium hover:bg-zinc-700 cursor-pointer"
        >
          Rebuild Index
        </button>
      </div>

      <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">F-Droid Repo</h2>
          {status?.fdroid.running ? (
            <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-300">
              Updating...
            </span>
          ) : status?.fdroid.lastError ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2.5 py-0.5 text-xs font-medium text-red-300">
              <AlertTriangle className="h-3 w-3" /> Needs Attention
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
              <CheckCircle2 className="h-3 w-3" /> Healthy
            </span>
          )}
        </div>
        <p className="mt-2 text-xs text-zinc-400">
          {status?.fdroid.lastUpdatedAt
            ? `Updated ${new Date(status.fdroid.lastUpdatedAt).toLocaleString()}`
            : 'No updates run yet'}
        </p>
        <button
          onClick={async () => {
            notify('Running fdroid update...');
            const r = await fetch('/api/admin/rebuild/fdroid', { method: 'POST' });
            notify(r.ok ? 'F-Droid repo updated' : 'F-Droid update failed');
            loadAll();
          }}
          className="mt-4 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium hover:bg-zinc-700 cursor-pointer"
        >
          Sync &amp; Update
        </button>
        {status?.fdroid.lastError && (
          <details className="mt-3">
            <summary className="cursor-pointer text-xs text-zinc-400">View error details</summary>
            <pre className="mt-2 whitespace-pre-wrap text-[11px] text-red-300">
              {status.fdroid.lastError}
            </pre>
          </details>
        )}
      </div>

      <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Store Config</h2>
          <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
            Loaded
          </span>
        </div>
        <p className="mt-2 text-xs text-zinc-400">
          {status?.config.appCount ?? 0} registered app(s)
        </p>
        <button
          onClick={async () => {
            const r = await fetch('/api/admin/config/reload', { method: 'POST' });
            notify(r.ok ? 'Config reloaded' : 'Reload failed');
            loadAll();
          }}
          className="mt-4 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium hover:bg-zinc-700 cursor-pointer"
        >
          Reload Config
        </button>
      </div>
    </div>
  );
}
