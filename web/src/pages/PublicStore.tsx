import { useEffect, useState } from 'react';
import { Copy, Check, Download, ExternalLink, Lock, QrCode, Smartphone, Terminal, X } from 'lucide-react';

interface ReleaseSummary {
  id: number;
  version: string;
  created_at: string;
}

interface CatalogApp {
  slug: string;
  name: string;
  developerName: string;
  subtitle: string;
  description: string;
  iconUrl: string;
  tintColor: string;
  ios: { bundleIdentifier: string; latest: ReleaseSummary | null } | null;
  android: { packageName: string; latest: ReleaseSummary | null } | null;
  windows: { bin: string | null; scoopManifestUrl: string; latest: ReleaseSummary | null } | null;
  macos: { caskToken: string; appName: string | null; homebrewCaskUrl: string; latest: ReleaseSummary | null } | null;
  linux: { packageName: string; arch: string; aptRepoUrl: string; latest: ReleaseSummary | null } | null;
}

interface NewsItem {
  id: number;
  identifier: string;
  title: string;
  caption: string;
  date: string;
  tint_color: string | null;
  image_url: string | null;
  url: string | null;
  app_slug: string | null;
}

interface CatalogData {
  store: {
    baseUrl: string;
    name: string;
    bucketName?: string;
    subtitle: string;
    description: string;
    iconUrl: string;
    altstoreUrl: string;
    fdroidUrl: string;
    scoopUrl?: string;
    aptUrl?: string;
  };
  apps: CatalogApp[];
  news?: NewsItem[];
}

export default function PublicStore() {
  const [catalog, setCatalog] = useState<CatalogData | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [selectedApp, setSelectedApp] = useState<CatalogApp | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  useEffect(() => {
    fetch('/api/public/catalog')
      .then((r) => r.json())
      .then((data: CatalogData) => {
        setCatalog(data);
        document.title = data.store.name;
      })
      .catch(console.error);

    fetch('/api/auth/me')
      .then((r) => {
        if (r.ok) setLoggedIn(true);
      })
      .catch(() => {});
  }, []);

  const copyText = async (key: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(key);
    setTimeout(() => setCopied(null), 1800);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setLoginError(data.error || 'Invalid credentials');
      return;
    }
    window.location.href = '/admin';
  };

  const store = catalog?.store;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-5xl px-5 py-6">
        <header className="flex items-center justify-between border-b border-zinc-800/80 pb-5">
          <div className="flex items-center gap-3">
            {store?.iconUrl ? (
              <img
                src={store.iconUrl}
                alt=""
                className="h-9 w-9 rounded-xl border border-zinc-800 object-cover bg-zinc-900"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-400">
                <Smartphone className="h-4 w-4" />
              </div>
            )}
            <span className="text-lg font-semibold tracking-tight">{store?.name ?? 'Storefront'}</span>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="/docs"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white transition"
            >
              Docs
            </a>
            {loggedIn ? (
              <a
                href="/admin"
                className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800 transition"
              >
                Dashboard
              </a>
            ) : (
              <button
                onClick={() => setLoginOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-sm font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white transition cursor-pointer"
              >
                <Lock className="h-3.5 w-3.5" />
                Login
              </button>
            )}
          </div>
        </header>

        <section className="py-10">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {store?.name ?? 'App Distribution'}
          </h1>
          <p className="mt-2 max-w-2xl text-zinc-400">
            {store?.description || store?.subtitle || 'Self-hosted releases for iOS, Android, Windows, macOS, and Linux.'}
          </p>
        </section>

        <section className="grid gap-4 md:grid-cols-2 mb-12">
          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5">
            <h2 className="text-base font-semibold">iOS — AltStore &amp; SideStore</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Add this source URL in AltStore, SideStore, Feather, or TrollApps.
            </p>
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2">
              <code className="flex-1 truncate text-xs text-indigo-300">
                {store?.altstoreUrl ?? 'Loading...'}
              </code>
              <button
                onClick={() => store && copyText('alt', store.altstoreUrl)}
                className="inline-flex items-center gap-1 rounded-md bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-700 cursor-pointer"
              >
                {copied === 'alt' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied === 'alt' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <a
                href={store ? `altstore://source?url=${encodeURIComponent(store.altstoreUrl)}` : '#'}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 transition"
              >
                Add to AltStore <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href={store ? `sidestore://source?url=${encodeURIComponent(store.altstoreUrl)}` : '#'}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700 transition"
              >
                Add to SideStore <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5">
            <h2 className="text-base font-semibold">Android — F-Droid</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Add this repository URL in F-Droid or scan the QR code.
            </p>
            <div className="mt-4 flex items-center gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2">
                  <code className="flex-1 truncate text-xs text-emerald-300">
                    {store?.fdroidUrl ?? 'Loading...'}
                  </code>
                  <button
                    onClick={() => store && copyText('fdroid', store.fdroidUrl)}
                    className="inline-flex items-center gap-1 rounded-md bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-700 cursor-pointer"
                  >
                    {copied === 'fdroid' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied === 'fdroid' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a
                    href={store ? `fdroidrepos://${store.fdroidUrl.replace(/^https?:\/\//, '')}` : '#'}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 transition"
                  >
                    Open in F-Droid <ExternalLink className="h-3 w-3" />
                  </a>
                  <button
                    onClick={() => setQrOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700 cursor-pointer"
                  >
                    <QrCode className="h-3.5 w-3.5" /> Enlarge QR
                  </button>
                </div>
              </div>

              <button
                onClick={() => setQrOpen(true)}
                title="Click to enlarge QR code"
                className="h-18 w-18 shrink-0 rounded-xl border border-zinc-700 bg-white p-1.5 transition hover:scale-105 cursor-pointer"
              >
                <img src="/api/public/fdroid-qr.svg" alt="F-Droid QR" className="h-full w-full" />
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5">
            <h2 className="text-base font-semibold">Windows — Scoop</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Add this Git-backed Scoop bucket to install and auto-update Windows apps.
            </p>
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2">
              <code className="flex-1 truncate text-xs text-sky-300">
                {store ? `scoop bucket add ${store.bucketName || 'storefront'} ${store.baseUrl}/scoop/bucket.git` : 'Loading...'}
              </code>
              <button
                onClick={() =>
                  store && copyText('scoop', `scoop bucket add ${store.bucketName || 'storefront'} ${store.baseUrl}/scoop/bucket.git`)
                }
                className="inline-flex items-center gap-1 rounded-md bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-700 cursor-pointer"
              >
                {copied === 'scoop' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied === 'scoop' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="mt-3 text-xs text-zinc-400">
              Then run <code className="text-zinc-200">scoop install {store?.bucketName || 'storefront'}/&lt;app&gt;</code> for any Windows-enabled app below.
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5">
            <h2 className="text-base font-semibold">macOS — Homebrew</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Install macOS casks in one line using Homebrew.
            </p>
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2">
              <code className="flex-1 truncate text-xs text-purple-300">
                {store ? `${store.baseUrl}/homebrew` : 'Loading...'}
              </code>
              <button
                onClick={() => store && copyText('homebrew', `${store.baseUrl}/homebrew`)}
                className="inline-flex items-center gap-1 rounded-md bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-700 cursor-pointer"
              >
                {copied === 'homebrew' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied === 'homebrew' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="mt-3 text-xs text-zinc-400">
              Run <code className="text-zinc-200">curl -fsSL {store?.baseUrl}/homebrew/install/&lt;token&gt;.sh | bash</code> or click <span className="text-zinc-200 font-medium">Install / Download</span> on any app below.
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5">
            <h2 className="text-base font-semibold">Linux — APT</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Add this APT repository to install Debian/Ubuntu packages.
            </p>
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2">
              <code className="flex-1 truncate text-xs text-amber-300">
                {store ? `curl -fsSL ${store.baseUrl}/apt/setup.sh | sudo bash` : 'Loading...'}
              </code>
              <button
                onClick={() =>
                  store &&
                  copyText('apt', `curl -fsSL ${store.baseUrl}/apt/setup.sh | sudo bash`)
                }
                className="inline-flex items-center gap-1 rounded-md bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-700 cursor-pointer"
              >
                {copied === 'apt' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied === 'apt' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="mt-3 text-xs text-zinc-400">
              Then run <code className="text-zinc-200">sudo apt install &lt;package&gt;</code> for any Linux-enabled app below.
            </p>
          </div>
        </section>

        {catalog?.news && catalog.news.length > 0 && (
          <section className="mb-12">
            <h2 className="mb-4 text-lg font-semibold">News &amp; Announcements</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {catalog.news.map((item) => (
                <div
                  key={item.id}
                  onClick={() => {
                    window.location.href = `/news/${encodeURIComponent(item.identifier)}`;
                  }}
                  className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 overflow-hidden flex flex-col cursor-pointer transition hover:border-zinc-600"
                >
                  {item.image_url && (
                    <img src={item.image_url} alt="" className="h-36 w-full object-cover bg-zinc-950" />
                  )}
                  <div className="p-4 flex-1 flex flex-col">
                    <div className="text-[11px] text-zinc-500 mb-1">{item.date}</div>
                    <h3 className="font-semibold text-sm text-zinc-100">{item.title}</h3>
                    <p className="mt-1 text-xs text-zinc-400 flex-1">{item.caption}</p>
                    <div className="mt-3 flex gap-3 items-center" onClick={(e) => e.stopPropagation()}>
                      {item.app_slug && (
                        <a
                          href={`/apps/${encodeURIComponent(item.app_slug)}`}
                          className="text-xs font-medium text-indigo-400 hover:underline"
                        >
                          View App
                        </a>
                      )}
                      <a
                        href={`/news/${encodeURIComponent(item.identifier)}`}
                        className="text-xs font-medium text-zinc-300 hover:underline"
                      >
                        Read Details →
                      </a>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section>
          <h2 className="mb-4 text-lg font-semibold">Available Apps</h2>
          {!catalog ? (
            <p className="text-sm text-zinc-500">Loading apps...</p>
          ) : catalog.apps.length === 0 ? (
            <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-8 text-center text-sm text-zinc-400">
              No apps registered yet.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {catalog.apps.map((app) => (
                <article
                  key={app.slug}
                  onClick={() => {
                    window.location.href = `/apps/${encodeURIComponent(app.slug)}`;
                  }}
                  className="flex flex-col rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5 transition hover:border-zinc-600 cursor-pointer"
                >
                  <div className="flex items-center gap-3.5">
                    <img
                      src={app.iconUrl || ''}
                      alt=""
                      className="h-13 w-13 rounded-xl border border-zinc-800 bg-zinc-950 object-cover"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.visibility = 'hidden';
                      }}
                    />
                    <div className="min-w-0">
                      <h3 className="truncate font-semibold">{app.name}</h3>
                      <p className="truncate text-xs text-zinc-400">{app.developerName}</p>
                    </div>
                  </div>
                  <p className="mt-3 flex-1 text-sm text-zinc-400 line-clamp-3">
                    {app.subtitle || app.description}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {app.ios && (
                      <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-0.5 text-xs font-medium text-blue-300">
                        iOS {app.ios.latest ? `v${app.ios.latest.version}` : 'No releases'}
                      </span>
                    )}
                    {app.android && (
                      <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                        Android {app.android.latest ? `v${app.android.latest.version}` : 'No releases'}
                      </span>
                    )}
                    {app.windows && (
                      <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-xs font-medium text-sky-300">
                        Windows {app.windows.latest ? `v${app.windows.latest.version}` : 'No releases'}
                      </span>
                    )}
                    {app.macos && (
                      <span className="rounded-full border border-purple-500/30 bg-purple-500/10 px-2.5 py-0.5 text-xs font-medium text-purple-300">
                        macOS {app.macos.latest ? `v${app.macos.latest.version}` : 'No releases'}
                      </span>
                    )}
                    {app.linux && (
                      <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-300">
                        Linux {app.linux.latest ? `v${app.linux.latest.version}` : 'No releases'}
                      </span>
                    )}
                  </div>
                  {(app.ios?.latest || app.android?.latest || app.windows?.latest || app.macos?.latest || app.linux?.latest) && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedApp(app);
                      }}
                      className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800/80 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition cursor-pointer"
                    >
                      <Terminal className="h-3.5 w-3.5" />
                      Install / Download
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {selectedApp && (
        <div
          onClick={() => setSelectedApp(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-semibold">{selectedApp.name}</h3>
                <p className="text-xs text-zinc-400">Install via package manager or direct download</p>
              </div>
              <button onClick={() => setSelectedApp(null)} className="text-zinc-400 hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              {selectedApp.windows?.latest && (
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-semibold text-sky-300">Windows (Scoop) — v{selectedApp.windows.latest.version}</span>
                    <a
                      href={`/api/public/releases/${selectedApp.windows.latest.id}/download`}
                      className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-sky-500"
                    >
                      <Download className="h-3 w-3" /> Download
                    </a>
                  </div>
                  <div className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2">
                    <code className="flex-1 overflow-x-auto text-xs text-zinc-300 whitespace-nowrap">
                      scoop bucket add {store?.bucketName || 'storefront'} {store?.baseUrl}/scoop/bucket.git; scoop install {store?.bucketName || 'storefront'}/{selectedApp.slug}
                    </code>
                    <button
                      onClick={() =>
                        copyText(
                          'win-cmd',
                          `scoop bucket add ${store?.bucketName || 'storefront'} ${store?.baseUrl}/scoop/bucket.git; scoop install ${store?.bucketName || 'storefront'}/${selectedApp.slug}`
                        )
                      }
                      className="shrink-0 rounded bg-zinc-800 px-2 py-1 text-xs text-zinc-200 hover:bg-zinc-700 cursor-pointer"
                    >
                      {copied === 'win-cmd' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              )}

              {selectedApp.macos?.latest && (
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-semibold text-purple-300">macOS (Homebrew) — v{selectedApp.macos.latest.version}</span>
                    <a
                      href={`/api/public/releases/${selectedApp.macos.latest.id}/download`}
                      className="inline-flex items-center gap-1 rounded-lg bg-purple-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-purple-500"
                    >
                      <Download className="h-3 w-3" /> Download
                    </a>
                  </div>
                  <div className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2">
                    <code className="flex-1 overflow-x-auto text-xs text-zinc-300 whitespace-nowrap">
                      curl -fsSL {store?.baseUrl}/homebrew/install/{selectedApp.macos.caskToken}.sh | bash
                    </code>
                    <button
                      onClick={() =>
                        copyText(
                          'mac-cmd',
                          `curl -fsSL ${store?.baseUrl}/homebrew/install/${selectedApp.macos!.caskToken}.sh | bash`
                        )
                      }
                      className="shrink-0 rounded bg-zinc-800 px-2 py-1 text-xs text-zinc-200 hover:bg-zinc-700 cursor-pointer"
                    >
                      {copied === 'mac-cmd' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              )}

              {selectedApp.linux?.latest && (
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-semibold text-amber-300">Linux (APT) — v{selectedApp.linux.latest.version}</span>
                    <a
                      href={`/api/public/releases/${selectedApp.linux.latest.id}/download`}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-500"
                    >
                      <Download className="h-3 w-3" /> Download .deb
                    </a>
                  </div>
                  <div className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2">
                    <code className="flex-1 overflow-x-auto text-xs text-zinc-300 whitespace-nowrap">
                      {`echo "deb [trusted=yes] ${selectedApp.linux.aptRepoUrl} stable main" | sudo tee /etc/apt/sources.list.d/storefront.list && sudo apt update && sudo apt install -y ${selectedApp.linux.packageName}`}
                    </code>
                    <button
                      onClick={() =>
                        copyText(
                          'linux-cmd',
                          `echo "deb [trusted=yes] ${selectedApp.linux!.aptRepoUrl} stable main" | sudo tee /etc/apt/sources.list.d/storefront.list && sudo apt update && sudo apt install -y ${selectedApp.linux!.packageName}`
                        )
                      }
                      className="shrink-0 rounded bg-zinc-800 px-2 py-1 text-xs text-zinc-200 hover:bg-zinc-700 cursor-pointer"
                    >
                      {copied === 'linux-cmd' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              )}

              {(selectedApp.ios?.latest || selectedApp.android?.latest) && (
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 flex flex-wrap gap-2">
                  {selectedApp.ios?.latest && (
                    <a
                      href={`/api/public/releases/${selectedApp.ios.latest.id}/download`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
                    >
                      <Download className="h-3.5 w-3.5" /> Download iOS IPA (v{selectedApp.ios.latest.version})
                    </a>
                  )}
                  {selectedApp.android?.latest && (
                    <a
                      href={`/api/public/releases/${selectedApp.android.latest.id}/download`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
                    >
                      <Download className="h-3.5 w-3.5" /> Download Android APK (v{selectedApp.android.latest.version})
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {qrOpen && (
        <div
          onClick={() => setQrOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl border border-zinc-800 bg-zinc-900 p-6 text-center shadow-2xl"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold">Scan in F-Droid</h3>
              <button onClick={() => setQrOpen(false)} className="text-zinc-400 hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mx-auto w-56 rounded-xl bg-white p-3">
              <img src="/api/public/fdroid-qr.svg" alt="F-Droid Repo QR" className="h-full w-full" />
            </div>
            <p className="mt-3 text-xs text-zinc-400">
              F-Droid &rarr; Settings &rarr; Repositories &rarr; + &rarr; Scan QR
            </p>
          </div>
        </div>
      )}

      {loginOpen && (
        <div
          onClick={() => setLoginOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Admin Login</h3>
              <button onClick={() => setLoginOpen(false)} className="text-zinc-400 hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-400">Username</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-400">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
              {loginError && <p className="text-xs text-red-400">{loginError}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLoginOpen(false)}
                  className="rounded-lg border border-zinc-800 bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
