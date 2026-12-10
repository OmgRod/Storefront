import { useEffect, useState } from 'react';
import { AdminSidebar } from '../../components/AdminSidebar';
import LoginPage from '../LoginPage';
import { Key, Trash2, Plus } from 'lucide-react';

export default function AdminKeysPage() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [keys, setKeys] = useState<any[]>([]);
  const [apps, setApps] = useState<any[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const [keyName, setKeyName] = useState('');
  const [newKeyResult, setNewKeyResult] = useState<string | null>(null);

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

    const [ky, ap] = await Promise.all([
      fetch('/api/admin/keys').then((r) => r.json()),
      fetch('/api/admin/apps').then((r) => r.json()),
    ]);
    setKeys(ky.keys || []);
    setApps(ap.apps || []);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: keyName }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.key) {
      setNewKeyResult(data.key);
      setKeyName('');
      notify('API key created');
      loadData();
    } else {
      notify(data.error || 'Failed to create API key');
    }
  };

  if (isAuthenticated === false) {
    return <LoginPage />;
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col md:flex-row">
      <AdminSidebar
        currentTab="keys"
        appCount={apps.length}
        onLogout={async () => {
          await fetch('/api/auth/logout', { method: 'POST' });
          window.location.href = '/login';
        }}
      />

      <main className="flex-1 p-6 md:p-10 overflow-y-auto max-w-5xl">
        <header className="flex items-center justify-between pb-6 mb-8 border-b border-zinc-800/80">
          <div>
            <h2 className="text-xl font-bold tracking-tight">API Keys &amp; Access Control</h2>
            <p className="text-xs text-zinc-400">Generate and manage API keys for automated CI/CD and publishing.</p>
          </div>
        </header>

        <div className="space-y-8">
          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6 shadow-xl">
            <h3 className="text-sm font-semibold text-zinc-100 mb-4">Generate New API Key</h3>
            <form onSubmit={handleCreateKey} className="flex gap-2">
              <input
                required
                value={keyName}
                onChange={(e) => setKeyName(e.target.value)}
                placeholder="Key Name (e.g. GitHub Actions CI)"
                className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 cursor-pointer shrink-0"
              >
                <Plus className="h-3.5 w-3.5" /> Generate Key
              </button>
            </form>

            {newKeyResult && (
              <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                <p className="text-xs font-semibold text-emerald-400 mb-1">API Key Generated Successfully!</p>
                <p className="text-[11px] text-zinc-300 mb-2">Copy this key now. It will not be shown again.</p>
                <code className="block rounded bg-zinc-950 px-3 py-2 text-xs text-emerald-300 select-all font-mono">
                  {newKeyResult}
                </code>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6 shadow-xl">
            <h3 className="text-sm font-semibold text-zinc-100 mb-4">Active API Keys ({keys.length})</h3>
            <div className="space-y-3">
              {keys.map((k) => (
                <div key={k.id} className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 p-3.5">
                  <div>
                    <h4 className="text-sm font-semibold text-zinc-100">{k.name}</h4>
                    <p className="text-[11px] text-zinc-400">Prefix: <code className="text-indigo-300 font-mono">{k.key_prefix}...</code> &bull; Created: {new Date(k.created_at || Date.now()).toLocaleDateString()}</p>
                  </div>
                  <button
                    onClick={async () => {
                      if (!confirm(`Revoke API key ${k.name}?`)) return;
                      const r = await fetch(`/api/admin/keys/${k.id}`, { method: 'DELETE' });
                      if (r.ok) {
                        notify('API key revoked');
                        loadData();
                      } else {
                        notify('Failed to revoke API key');
                      }
                    }}
                    className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {keys.length === 0 && <p className="text-xs text-zinc-500 italic">No API keys created yet.</p>}
            </div>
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
