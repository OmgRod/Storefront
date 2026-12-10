import { useEffect, useState } from 'react';
import { AdminSidebar } from '../../components/AdminSidebar';
import LoginPage from '../LoginPage';
import { Package, Upload, Trash2, Pencil } from 'lucide-react';

export default function AdminAppsPage() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [apps, setApps] = useState<any[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // App form state
  const [appSlug, setAppSlug] = useState('');
  const [appName, setAppName] = useState('');
  const [appDev, setAppDev] = useState('');
  const [appIcon, setAppIcon] = useState('');
  const [appTint, setAppTint] = useState('');
  const [appSubtitle, setAppSubtitle] = useState('');
  const [appDesc, setAppDesc] = useState('');
  const [appScreenshots, setAppScreenshots] = useState('');
  const [appYoutubeTrailers, setAppYoutubeTrailers] = useState('');
  const [iosBundle, setIosBundle] = useState('');
  const [androidPkg, setAndroidPkg] = useState('');
  const [androidCats, setAndroidCats] = useState('');
  const [androidLicense, setAndroidLicense] = useState('');
  const [androidSource, setAndroidSource] = useState('');
  const [windowsEnabled, setWindowsEnabled] = useState(false);
  const [windowsBin, setWindowsBin] = useState('');
  const [macosEnabled, setMacosEnabled] = useState(false);
  const [macosCaskToken, setMacosCaskToken] = useState('');
  const [macosAppName, setMacosAppName] = useState('');
  const [linuxEnabled, setLinuxEnabled] = useState(false);
  const [linuxPackageName, setLinuxPackageName] = useState('');
  const [linuxArch, setLinuxArch] = useState('amd64');
  const [linuxFlatpakId, setLinuxFlatpakId] = useState('');
  const [linuxExecutable, setLinuxExecutable] = useState('');
  const [linuxSummary, setLinuxSummary] = useState('');
  const [linuxDebDepends, setLinuxDebDepends] = useState('');
  const [linuxCategories, setLinuxCategories] = useState('Utility');

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const loadApps = async () => {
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

    const ap = await fetch('/api/admin/apps').then((r) => r.json());
    setApps(ap.apps || []);
  };

  useEffect(() => {
    loadApps();
  }, []);

  const uploadImage = async (file: File): Promise<string> => {
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/api/admin/uploads', { method: 'POST', body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Upload failed');
    return data.url;
  };

  const resetAppForm = () => {
    setAppSlug('');
    setAppName('');
    setAppDev('');
    setAppIcon('');
    setAppTint('');
    setAppSubtitle('');
    setAppDesc('');
    setAppScreenshots('');
    setAppYoutubeTrailers('');
    setIosBundle('');
    setAndroidPkg('');
    setAndroidCats('');
    setAndroidLicense('');
    setAndroidSource('');
    setWindowsEnabled(false);
    setWindowsBin('');
    setMacosEnabled(false);
    setMacosCaskToken('');
    setMacosAppName('');
    setLinuxEnabled(false);
    setLinuxPackageName('');
    setLinuxArch('amd64');
    setLinuxFlatpakId('');
    setLinuxExecutable('');
    setLinuxSummary('');
    setLinuxDebDepends('');
    setLinuxCategories('Utility');
  };

  const handleSaveApp = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/apps', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        slug: appSlug,
        name: appName,
        developerName: appDev,
        iconUrl: appIcon,
        tintColor: appTint,
        subtitle: appSubtitle,
        description: appDesc,
        screenshotUrls: appScreenshots.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean),
        youtubeTrailers: appYoutubeTrailers.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean),
        iosEnabled: Boolean(iosBundle.trim()),
        iosBundleId: iosBundle.trim(),
        androidEnabled: Boolean(androidPkg.trim()),
        androidPackageName: androidPkg.trim(),
        androidCategories: androidCats.split(',').map((s) => s.trim()).filter(Boolean),
        androidLicense: androidLicense.trim(),
        androidSourceCodeUrl: androidSource.trim(),
        windowsEnabled,
        windowsBin: windowsBin.trim(),
        macosEnabled,
        macosCaskToken: macosCaskToken.trim(),
        macosAppName: macosAppName.trim(),
        linuxEnabled,
        linuxPackageName: linuxPackageName.trim(),
        linuxArch: linuxArch.trim() || 'amd64',
        linuxFlatpakId: linuxFlatpakId.trim(),
        linuxExecutable: linuxExecutable.trim(),
        linuxSummary: linuxSummary.trim(),
        linuxDebDepends: linuxDebDepends.trim(),
        linuxCategories: linuxCategories.split(',').map((s) => s.trim()).filter(Boolean),
      }),
    });
    if (res.ok) {
      notify('App saved successfully');
      resetAppForm();
      loadApps();
    } else {
      const data = await res.json().catch(() => ({}));
      notify(data.error || 'Failed to save app');
    }
  };

  if (isAuthenticated === false) {
    return <LoginPage />;
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col md:flex-row">
      <AdminSidebar
        currentTab="apps"
        appCount={apps.length}
        onLogout={async () => {
          await fetch('/api/auth/logout', { method: 'POST' });
          window.location.href = '/login';
        }}
      />

      <main className="flex-1 p-6 md:p-10 overflow-y-auto max-w-5xl">
        <header className="flex items-center justify-between pb-6 mb-8 border-b border-zinc-800/80">
          <div>
            <h2 className="text-xl font-bold tracking-tight">App Management</h2>
            <p className="text-xs text-zinc-400">Register and configure applications across platforms.</p>
          </div>
        </header>

        <div className="space-y-8">
          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6 shadow-xl">
            <h3 className="text-sm font-semibold text-zinc-100 mb-4">Registered Apps ({apps.length})</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {apps.map((app) => (
                <div key={app.slug} className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 p-3.5">
                  <div className="flex items-center gap-3">
                    <img src={app.iconUrl} alt={app.name} className="h-10 w-10 rounded-xl object-cover" />
                    <div>
                      <h4 className="text-sm font-semibold text-zinc-100">{app.name}</h4>
                      <p className="text-[11px] text-zinc-400">{app.slug} &bull; {app.developerName}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => {
                        setAppSlug(app.slug);
                        setAppName(app.name);
                        setAppDev(app.developerName || '');
                        setAppIcon(app.iconUrl || '');
                        setAppTint(app.tintColor || '');
                        setAppSubtitle(app.subtitle || '');
                        setAppDesc(app.description || '');
                        setAppScreenshots((app.screenshotUrls || []).join('\n'));
                        setAppYoutubeTrailers((app.youtubeTrailers || []).join('\n'));
                        setIosBundle(app.ios?.bundleIdentifier || '');
                        setAndroidPkg(app.android?.packageName || '');
                        setAndroidCats((app.android?.categories || []).join(', '));
                        setAndroidLicense(app.android?.license || '');
                        setAndroidSource(app.android?.sourceCodeUrl || '');
                        setWindowsEnabled(Boolean(app.windows?.enabled));
                        setWindowsBin(app.windows?.bin || '');
                        setMacosEnabled(Boolean(app.macos?.enabled));
                        setMacosCaskToken(app.macos?.caskToken || '');
                        setMacosAppName(app.macos?.appName || '');
                        setLinuxEnabled(Boolean(app.linux?.enabled));
                        setLinuxPackageName(app.linux?.packageName || '');
                        setLinuxArch(app.linux?.arch || 'amd64');
                        setLinuxFlatpakId(app.linux?.flatpakId || '');
                        setLinuxExecutable(app.linux?.executable || '');
                        setLinuxSummary(app.linux?.summary || '');
                        setLinuxDebDepends(app.linux?.debDepends || '');
                        setLinuxCategories((app.linux?.categories || []).join(', '));
                        window.scrollTo({ top: 500, behavior: 'smooth' });
                      }}
                      className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={async () => {
                        if (!confirm(`Delete app ${app.name}?`)) return;
                        const r = await fetch(`/api/admin/apps/${app.slug}`, { method: 'DELETE' });
                        if (r.ok) {
                          notify('App deleted');
                          loadApps();
                        } else {
                          notify('Failed to delete app');
                        }
                      }}
                      className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
              {apps.length === 0 && <p className="text-xs text-zinc-500 italic">No apps registered yet.</p>}
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6 shadow-xl">
            <div className="flex items-center justify-between mb-5 border-b border-zinc-800/80 pb-3">
              <h3 className="text-sm font-semibold text-zinc-100">
                {appSlug ? `Edit App: ${appSlug}` : 'Register New App'}
              </h3>
              {appSlug && (
                <button
                  type="button"
                  onClick={resetAppForm}
                  className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1 text-xs text-zinc-300 hover:bg-zinc-700 cursor-pointer"
                >
                  Cancel Editing
                </button>
              )}
            </div>
            <form onSubmit={handleSaveApp} className="space-y-6">
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-indigo-400 mb-3">1. Basic Information</h4>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Slug (canonical ID) *</label>
                    <input
                      required
                      value={appSlug}
                      onChange={(e) => setAppSlug(e.target.value)}
                      placeholder="my-app"
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">App Name *</label>
                    <input
                      required
                      value={appName}
                      onChange={(e) => setAppName(e.target.value)}
                      placeholder="My Application"
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Developer Name</label>
                    <input
                      value={appDev}
                      onChange={(e) => setAppDev(e.target.value)}
                      placeholder="Studio / Author"
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-zinc-400">Icon URL *</label>
                  <div className="flex gap-2">
                    <input
                      required
                      type="url"
                      value={appIcon}
                      onChange={(e) => setAppIcon(e.target.value)}
                      placeholder="https://..."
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
                            setAppIcon(url);
                            notify('Icon uploaded');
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
                    value={appTint}
                    onChange={(e) => setAppTint(e.target.value)}
                    placeholder="#4F46E5"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-zinc-400">Subtitle</label>
                <input
                  value={appSubtitle}
                  onChange={(e) => setAppSubtitle(e.target.value)}
                  placeholder="Short one-line summary"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-zinc-400">Description (Markdown supported)</label>
                <textarea
                  rows={4}
                  value={appDesc}
                  onChange={(e) => setAppDesc(e.target.value)}
                  placeholder="Full app description..."
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-zinc-400">Screenshot URLs (one per line or comma-separated)</label>
                <textarea
                  rows={2}
                  value={appScreenshots}
                  onChange={(e) => setAppScreenshots(e.target.value)}
                  placeholder="https://.../1.png\nhttps://.../2.png"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-zinc-400">YouTube Trailer IDs or URLs (one per line)</label>
                <textarea
                  rows={2}
                  value={appYoutubeTrailers}
                  onChange={(e) => setAppYoutubeTrailers(e.target.value)}
                  placeholder="dQw4w9WgXcQ"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                />
              </div>

              <div className="border-t border-zinc-800 pt-5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-indigo-400 mb-3">2. Platform Integrations</h4>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-3">
                    <h5 className="text-xs font-semibold text-zinc-200">iOS (AltStore)</h5>
                    <div>
                      <label className="mb-1 block text-xs text-zinc-400">Bundle Identifier</label>
                      <input
                        value={iosBundle}
                        onChange={(e) => setIosBundle(e.target.value)}
                        placeholder="com.example.app"
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-3">
                    <h5 className="text-xs font-semibold text-zinc-200">Android (F-Droid)</h5>
                    <div>
                      <label className="mb-1 block text-xs text-zinc-400">Package Name</label>
                      <input
                        value={androidPkg}
                        onChange={(e) => setAndroidPkg(e.target.value)}
                        placeholder="com.example.app"
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-5 py-2.5 text-xs font-medium text-white hover:bg-indigo-500 cursor-pointer"
                >
                  Save App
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
