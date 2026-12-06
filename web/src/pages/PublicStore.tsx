import { useEffect, useState } from 'react';
import { Copy, Check, ExternalLink, Lock, QrCode, Smartphone, X } from 'lucide-react';

interface ReleaseSummary {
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
}

interface CatalogData {
  store: {
    baseUrl: string;
    name: string;
    subtitle: string;
    description: string;
    iconUrl: string;
    altstoreUrl: string;
    fdroidUrl: string;
  };
  apps: CatalogApp[];
}

export default function PublicStore() {
  const [catalog, setCatalog] = useState<CatalogData | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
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
        </header>

        <section className="py-10">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {store?.name ?? 'App Distribution'}
          </h1>
          <p className="mt-2 max-w-2xl text-zinc-400">
            {store?.description || store?.subtitle || 'Self-hosted releases for iOS and Android.'}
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
        </section>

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
                  className="flex flex-col rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5 transition hover:border-zinc-700"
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
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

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
