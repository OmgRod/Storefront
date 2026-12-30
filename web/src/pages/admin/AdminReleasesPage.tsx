import { useEffect, useState } from 'react';
import { AdminSidebar } from '../../components/AdminSidebar';
import LoginPage from '../LoginPage';
import { Rocket, Trash2, Upload } from 'lucide-react';

export default function AdminReleasesPage() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [apps, setApps] = useState<any[]>([]);
  const [releases, setReleases] = useState<any[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const [relApp, setRelApp] = useState('');
  const [relPlatforms, setRelPlatforms] = useState<Array<'ios' | 'android' | 'windows' | 'macos' | 'linux'>>(['ios']);
  const [relArtifacts, setRelArtifacts] = useState<Record<string, { externalUrl: string; file: File | null }>>({});
  const [relVersion, setRelVersion] = useState('');
  const [relVersionCode, setRelVersionCode] = useState('');
  const [relTitle, setRelTitle] = useState('');
  const [relMinOs, setRelMinOs] = useState('');
  const [relDesc, setRelDesc] = useState('');
  const [uploadingRel, setUploadingRel] = useState(false);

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

    const [ap, rel] = await Promise.all([
      fetch('/api/admin/apps').then((r) => r.json()),
      fetch('/api/admin/releases').then((r) => r.json()),
    ]);
    setApps(ap.apps || []);
    if (ap.apps?.length && !relApp) setRelApp(ap.apps[0].slug);
    setReleases(rel.releases || []);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handlePublishRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!relApp || !relVersion.trim()) {
      notify('Please select an app and enter a version');
      return;
    }
    for (const p of relPlatforms) {
      const art = relArtifacts[p];
      if (!art?.file && !art?.externalUrl?.trim()) {
        notify(`Please provide a file or external URL for ${p}`);
        return;
      }
    }
    setUploadingRel(true);
    try {
      for (const p of relPlatforms) {
        const art = relArtifacts[p] || { externalUrl: '', file: null };
        const fd = new FormData();
        fd.append('appSlug', relApp);
        fd.append('platform', p);
        fd.append('version', relVersion.trim());
        if (p === 'android' && relVersionCode.trim()) fd.append('versionCode', relVersionCode.trim());
        if (relTitle.trim()) fd.append('title', relTitle.trim());
        if (p === 'ios' && relMinOs.trim()) fd.append('minOsVersion', relMinOs.trim());
        fd.append('description', relDesc.trim());
        if (art.externalUrl.trim()) fd.append('externalUrl', art.externalUrl.trim());
        if (art.file) fd.append('file', art.file);

        const res = await fetch('/api/admin/releases', { method: 'POST', body: fd });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          notify(`${p}: ${data.error || 'Failed to publish release'}`);
          return;
        }
      }
      notify(`Published ${relPlatforms.length} platform release(s)!`);
      setRelVersion('');
      setRelVersionCode('');
      setRelTitle('');
      setRelMinOs('');
      setRelDesc('');
      setRelArtifacts({});
      loadData();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Publish error');
    } finally {
      setUploadingRel(false);
    }
  };

  if (isAuthenticated === false) {
    return <LoginPage />;
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col md:flex-row">
      <AdminSidebar
        currentTab="releases"
        appCount={apps.length}
        releaseCount={releases.length}
        onLogout={async () => {
          await fetch('/api/auth/logout', { method: 'POST' });
          window.location.href = '/login';
        }}
      />

      <main className="flex-1 p-6 md:p-10 overflow-y-auto max-w-5xl">
        <header className="flex items-center justify-between pb-6 mb-8 border-b border-zinc-800/80">
          <div>
            <h2 className="text-xl font-bold tracking-tight">Releases &amp; Publishing</h2>
            <p className="text-xs text-zinc-400">Publish new app versions across iOS, Android, Windows, macOS, and Linux.</p>
          </div>
        </header>

        <div className="space-y-8">
          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6 shadow-xl">
            <h3 className="text-sm font-semibold text-zinc-100 mb-4">Publish New Version</h3>
            <form onSubmit={handlePublishRelease} className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Select App *</label>
                  <select
                    value={relApp}
                    onChange={(e) => setRelApp(e.target.value)}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  >
                    {apps.map((a) => (
                      <option key={a.slug} value={a.slug}>
                        {a.name} ({a.slug})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Version String *</label>
                  <input
                    required
                    value={relVersion}
                    onChange={(e) => setRelVersion(e.target.value)}
                    placeholder="1.0.0"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Version Code (integer for Android/iOS)</label>
                  <input
                    type="number"
                    value={relVersionCode}
                    onChange={(e) => setRelVersionCode(e.target.value)}
                    placeholder="100"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Release Title</label>
                  <input
                    value={relTitle}
                    onChange={(e) => setRelTitle(e.target.value)}
                    placeholder="Initial Stable Release"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Minimum OS Version</label>
                  <input
                    value={relMinOs}
                    onChange={(e) => setRelMinOs(e.target.value)}
                    placeholder="14.0"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-zinc-400">Release Notes / Description</label>
                <textarea
                  rows={3}
                  value={relDesc}
                  onChange={(e) => setRelDesc(e.target.value)}
                  placeholder="What's new in this version..."
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-zinc-300">Target Platforms &amp; Artifacts</label>
                <div className="flex flex-wrap gap-2 mb-4">
                  {(['ios', 'android', 'windows', 'macos', 'linux'] as const).map((p) => {
                    const active = relPlatforms.includes(p);
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => {
                          if (active) {
                            if (relPlatforms.length > 1) setRelPlatforms(relPlatforms.filter((x) => x !== p));
                          } else {
                            setRelPlatforms([...relPlatforms, p]);
                          }
                        }}
                        className={`rounded-xl px-3 py-1.5 text-xs font-medium capitalize border cursor-pointer transition ${
                          active
                            ? 'bg-indigo-600/20 border-indigo-500/50 text-indigo-300'
                            : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:bg-zinc-900'
                        }`}
                      >
                        {p}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-3">
                  {relPlatforms.map((p) => {
                    const art = relArtifacts[p] || { externalUrl: '', file: null };
                    return (
                      <div key={p} className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-3">
                        <h4 className="text-xs font-semibold text-zinc-200 capitalize">{p} Artifact</h4>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-[11px] text-zinc-400">Upload Binary File</label>
                            <input
                              type="file"
                              onChange={(e) => {
                                const f = e.target.files?.[0] || null;
                                setRelArtifacts({ ...relArtifacts, [p]: { ...art, file: f } });
                              }}
                              className="w-full text-xs text-zinc-400 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-800 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-zinc-200 hover:file:bg-zinc-700 cursor-pointer"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] text-zinc-400">Or External Download URL</label>
                            <input
                              type="url"
                              value={art.externalUrl}
                              onChange={(e) => {
                                const val = e.target.value;
                                setRelArtifacts({ ...relArtifacts, [p]: { ...art, externalUrl: val } });
                              }}
                              placeholder="https://..."
                              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <button
                  type="submit"
                  disabled={uploadingRel}
                  className="rounded-lg bg-indigo-600 px-5 py-2.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
                >
                  {uploadingRel ? 'Publishing...' : 'Publish Release'}
                </button>
              </div>
            </form>
          </div>

          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6 shadow-xl">
            <h3 className="text-sm font-semibold text-zinc-100 mb-4">Existing Releases ({releases.length})</h3>
            <div className="space-y-3">
              {releases.map((rel) => (
                <div key={rel.id} className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 p-3.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-zinc-100">{rel.app_slug}</span>
                      <span className="rounded-md bg-indigo-600/20 border border-indigo-500/30 px-2 py-0.5 text-[10px] text-indigo-300 font-semibold uppercase">
                        {rel.platform}
                      </span>
                      <span className="text-xs text-zinc-400">v{rel.version}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-500">{rel.file_name} &bull; {new Date(rel.created_at).toLocaleDateString()}</p>
                  </div>
                  <button
                    onClick={async () => {
                      if (!confirm(`Delete release ID ${rel.id}?`)) return;
                      const r = await fetch(`/api/admin/releases/${rel.id}`, { method: 'DELETE' });
                      if (r.ok) {
                        notify('Release deleted');
                        loadData();
                      } else {
                        notify('Failed to delete release');
                      }
                    }}
                    className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {releases.length === 0 && <p className="text-xs text-zinc-500 italic">No releases published yet.</p>}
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
