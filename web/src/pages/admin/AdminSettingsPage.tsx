import { useEffect, useState } from 'react';
import { AdminSidebar } from '../../components/AdminSidebar';
import LoginPage from '../LoginPage';
import { Settings, Upload, Trash2 } from 'lucide-react';

export default function AdminSettingsPage() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [apps, setApps] = useState<any[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const [butlerConfigured, setButlerConfigured] = useState(false);
  const [butlerKeyInput, setButlerKeyInput] = useState('');

  const [cfgBaseUrl, setCfgBaseUrl] = useState('');
  const [cfgName, setCfgName] = useState('');
  const [cfgSubtitle, setCfgSubtitle] = useState('');
  const [cfgDesc, setCfgDesc] = useState('');
  const [cfgIcon, setCfgIcon] = useState('');
  const [cfgHeader, setCfgHeader] = useState('');
  const [cfgTint, setCfgTint] = useState('');
  const [cfgAltId, setCfgAltId] = useState('');
  const [cfgSocials, setCfgSocials] = useState<Array<{ label: string; url: string; icon?: 'github' | 'twitter' | 'discord' | 'telegram' | 'web' }>>([]);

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

    const [ap, cfg, bt] = await Promise.all([
      fetch('/api/admin/apps').then((r) => r.json()),
      fetch('/api/admin/config').then((r) => r.json()),
      fetch('/api/admin/butler/status').then((r) => r.json()),
    ]);
    setApps(ap.apps || []);
    setButlerConfigured(Boolean(bt.configured));
    if (cfg.config) {
      setCfgBaseUrl(cfg.config.baseUrl || '');
      setCfgName(cfg.config.storeName || '');
      setCfgSubtitle(cfg.config.storeSubtitle || '');
      setCfgDesc(cfg.config.storeDescription || '');
      setCfgIcon(cfg.config.storeIconUrl || '');
      setCfgHeader(cfg.config.storeHeaderUrl || '');
      setCfgTint(cfg.config.tintColor || '');
      setCfgAltId(cfg.config.altstoreIdentifier || '');
      setCfgSocials(cfg.config.socials || []);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const uploadImage = async (file: File): Promise<string> => {
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/api/admin/uploads', { method: 'POST', body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Upload failed');
    return data.url;
  };

  if (isAuthenticated === false) {
    return <LoginPage />;
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col md:flex-row">
      <AdminSidebar
        currentTab="settings"
        appCount={apps.length}
        onLogout={async () => {
          await fetch('/api/auth/logout', { method: 'POST' });
          window.location.href = '/login';
        }}
      />

      <main className="flex-1 p-6 md:p-10 overflow-y-auto max-w-5xl">
        <header className="flex items-center justify-between pb-6 mb-8 border-b border-zinc-800/80">
          <div>
            <h2 className="text-xl font-bold tracking-tight">Store Settings &amp; Integrations</h2>
            <p className="text-xs text-zinc-400">Configure global metadata, footer links, and external integrations.</p>
          </div>
        </header>

        <div className="space-y-8">
          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6 shadow-xl">
            <h3 className="mb-1 text-sm font-semibold text-zinc-100">itch.io Butler Integration</h3>
            <p className="mb-5 text-xs text-zinc-400">
              {butlerConfigured ? 'Butler API key is configured.' : 'Butler API key is not configured.'}
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await fetch('/api/admin/butler/key', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ apiKey: butlerKeyInput }),
                });
                if (res.ok) {
                  notify('itch.io Butler API key saved!');
                  setButlerKeyInput('');
                  loadData();
                } else {
                  notify('Failed to save Butler API key');
                }
              }}
              className="flex flex-wrap gap-2"
            >
              <input
                type="password"
                required
                value={butlerKeyInput}
                onChange={(e) => setButlerKeyInput(e.target.value)}
                placeholder="Paste BUTLER_API_KEY..."
                className="flex-1 min-w-[240px] rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-500 cursor-pointer"
              >
                Save Butler Key
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6 shadow-xl">
            <h3 className="mb-1 text-sm font-semibold text-zinc-100">Store Settings</h3>
            <p className="mb-5 text-xs text-zinc-400">
              Updates apps.config.yaml, AltStore source metadata, and F-Droid repo config.
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await fetch('/api/admin/config', {
                  method: 'PUT',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    baseUrl: cfgBaseUrl,
                    storeName: cfgName,
                    storeSubtitle: cfgSubtitle,
                    storeDescription: cfgDesc,
                    storeIconUrl: cfgIcon,
                    storeHeaderUrl: cfgHeader,
                    tintColor: cfgTint,
                    altstoreIdentifier: cfgAltId,
                    socials: cfgSocials,
                  }),
                });
                notify(res.ok ? 'Store settings saved' : 'Failed to save settings');
                loadData();
              }}
              className="grid gap-4 sm:grid-cols-2"
            >
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Store Name</label>
                <input
                  required
                  value={cfgName}
                  onChange={(e) => setCfgName(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Public Base URL</label>
                <input
                  required
                  type="url"
                  value={cfgBaseUrl}
                  onChange={(e) => setCfgBaseUrl(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Subtitle</label>
                <input
                  value={cfgSubtitle}
                  onChange={(e) => setCfgSubtitle(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-400">AltStore Identifier</label>
                <input
                  value={cfgAltId}
                  onChange={(e) => setCfgAltId(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-zinc-400">Description</label>
                <textarea
                  rows={2}
                  value={cfgDesc}
                  onChange={(e) => setCfgDesc(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Store Icon URL</label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={cfgIcon}
                    onChange={(e) => setCfgIcon(e.target.value)}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                  <label className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-medium hover:bg-zinc-700 cursor-pointer shrink-0">
                    <Upload className="h-3.5 w-3.5" /> Upload
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        try {
                          const url = await uploadImage(f);
                          setCfgIcon(url);
                          notify('Store icon uploaded');
                        } catch (err: unknown) {
                          notify(err instanceof Error ? err.message : 'Upload failed');
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Store Header URL</label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={cfgHeader}
                    onChange={(e) => setCfgHeader(e.target.value)}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                  <label className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-medium hover:bg-zinc-700 cursor-pointer shrink-0">
                    <Upload className="h-3.5 w-3.5" /> Upload
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        try {
                          const url = await uploadImage(f);
                          setCfgHeader(url);
                          notify('Store header uploaded');
                        } catch (err: unknown) {
                          notify(err instanceof Error ? err.message : 'Upload failed');
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Tint Color (hex)</label>
                <input
                  value={cfgTint}
                  onChange={(e) => setCfgTint(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                />
              </div>

              <div className="sm:col-span-2 border-t border-zinc-800 pt-4 mt-2">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">Footer Social Links</h4>
                  <button
                    type="button"
                    onClick={() => setCfgSocials([...cfgSocials, { label: '', url: '', icon: 'web' }])}
                    className="rounded-lg bg-zinc-800 px-3 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-700 cursor-pointer"
                  >
                    + Add Social Link
                  </button>
                </div>
                <div className="space-y-3">
                  {cfgSocials.map((s, idx) => (
                    <div key={idx} className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                      <input
                        placeholder="Label (e.g. GitHub)"
                        value={s.label}
                        onChange={(e) => {
                          const updated = [...cfgSocials];
                          updated[idx].label = e.target.value;
                          setCfgSocials(updated);
                        }}
                        className="w-32 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs"
                      />
                      <input
                        placeholder="URL (https://...)"
                        value={s.url}
                        onChange={(e) => {
                          const updated = [...cfgSocials];
                          updated[idx].url = e.target.value;
                          setCfgSocials(updated);
                        }}
                        className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs"
                      />
                      <select
                        value={s.icon || 'web'}
                        onChange={(e) => {
                          const updated = [...cfgSocials];
                          updated[idx].icon = e.target.value as any;
                          setCfgSocials(updated);
                        }}
                        className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs"
                      >
                        <option value="web">Globe</option>
                        <option value="github">GitHub</option>
                        <option value="twitter">Twitter</option>
                        <option value="discord">Discord</option>
                        <option value="telegram">Telegram</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => setCfgSocials(cfgSocials.filter((_, i) => i !== idx))}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                  {cfgSocials.length === 0 && (
                    <p className="text-xs text-zinc-500 italic">No custom social links configured.</p>
                  )}
                </div>
              </div>

              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 cursor-pointer"
                >
                  Save Store Settings
                </button>
              </div>
            </form>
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
