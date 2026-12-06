import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Upload,
  Key,
  Package,
  LayoutGrid,
  Rocket,
  LogOut,
  ExternalLink,
  Copy,
  Trash2,
  Pencil,
  Settings,
  Newspaper,
} from 'lucide-react';

type Tab = 'overview' | 'apps' | 'publish' | 'releases' | 'news' | 'keys' | 'settings';

interface AdminStatus {
  config: { appCount: number; lastLoadedAt: string | null };
  altstore: { ready: boolean; lastUpdatedAt: string | null };
  fdroid: { running: boolean; lastUpdatedAt: string | null; lastError: string | null };
  scheduler?: {
    intervalMinutes: number;
    lastRunAt: string | null;
    lastError: string | null;
    running: boolean;
  };
}

interface AppItem {
  slug: string;
  name: string;
  developerName: string;
  subtitle: string;
  description: string;
  iconUrl: string;
  tintColor?: string;
  screenshotUrls?: string[];
  ios?: { enabled: boolean; bundleIdentifier: string };
  android?: {
    enabled: boolean;
    packageName: string;
    categories?: string[];
    license?: string;
    sourceCodeUrl?: string;
  };
  windows?: { enabled: boolean; bin?: string };
  macos?: { enabled: boolean; caskToken?: string; appName?: string };
  linux?: { enabled: boolean; packageName?: string; arch?: string };
}

interface ReleaseItem {
  id: number;
  app_slug: string;
  platform: string;
  version: string;
  version_code: number | null;
  title?: string;
  description?: string;
  min_os_version?: string | null;
  file_name: string;
  file_size: string;
  created_at: string;
}

interface ApiKeyItem {
  id: number;
  name: string;
  key_prefix: string;
  allowed_app_slugs: string[];
  allowed_platforms: string[];
  last_used_at: string | null;
  revoked_at: string | null;
}

function formatBytes(bytes: string | number) {
  const n = Number(bytes);
  if (!Number.isFinite(n)) return '-';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export default function AdminDashboard() {
  const [tab, setTab] = useState<Tab>('overview');
  const [toast, setToast] = useState<string | null>(null);
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [apps, setApps] = useState<AppItem[]>([]);
  const [releases, setReleases] = useState<ReleaseItem[]>([]);
  const [keys, setKeys] = useState<ApiKeyItem[]>([]);
  const [news, setNews] = useState<
    Array<{
      id: number;
      identifier: string;
      title: string;
      caption: string;
      date: string;
      tint_color: string | null;
      image_url: string | null;
      url: string | null;
      app_slug: string | null;
      notify: boolean;
    }>
  >([]);
  const [newsTitle, setNewsTitle] = useState('');
  const [newsCaption, setNewsCaption] = useState('');
  const [newsIdentifier, setNewsIdentifier] = useState('');
  const [newsDate, setNewsDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newsTint, setNewsTint] = useState('');
  const [newsImage, setNewsImage] = useState('');
  const [newsUrl, setNewsUrl] = useState('');
  const [newsAppSlug, setNewsAppSlug] = useState('');
  const [newsNotify, setNewsNotify] = useState(false);

  const [butlerConfigured, setButlerConfigured] = useState(false);
  const [butlerKeyInput, setButlerKeyInput] = useState('');

  // App form state
  const [appSlug, setAppSlug] = useState('');
  const [appName, setAppName] = useState('');
  const [appDev, setAppDev] = useState('');
  const [appIcon, setAppIcon] = useState('');
  const [appTint, setAppTint] = useState('');
  const [appSubtitle, setAppSubtitle] = useState('');
  const [appDesc, setAppDesc] = useState('');
  const [appScreenshots, setAppScreenshots] = useState('');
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

  // Publish release form state
  const [relApp, setRelApp] = useState('');
  const [relPlatforms, setRelPlatforms] = useState<Array<'ios' | 'android' | 'windows' | 'macos' | 'linux'>>(['ios']);
  const [relArtifacts, setRelArtifacts] = useState<Record<string, { externalUrl: string; file: File | null }>>({});
  const [editingGroup, setEditingGroup] = useState<{
    ids: number[];
    items: ReleaseItem[];
    app_slug: string;
    version: string;
    title: string;
    description: string;
  } | null>(null);
  const [replaceArtifacts, setReplaceArtifacts] = useState<
    Record<number, { externalUrl: string; file: File | null }>
  >({});
  const [relVersion, setRelVersion] = useState('');
  const [relVersionCode, setRelVersionCode] = useState('');
  const [relTitle, setRelTitle] = useState('');
  const [relMinOs, setRelMinOs] = useState('');
  const [relDesc, setRelDesc] = useState('');
  const [relFile, setRelFile] = useState<File | null>(null);
  const [uploadingRel, setUploadingRel] = useState(false);

  // API key form state
  const [keyName, setKeyName] = useState('');
  const [keyApps, setKeyApps] = useState('*');
  const [keyPlatforms, setKeyPlatforms] = useState<string[]>([
    'ios',
    'android',
    'windows',
    'macos',
    'linux',
  ]);
  const [newRawKey, setNewRawKey] = useState<string | null>(null);

  // Store settings state
  const [cfgBaseUrl, setCfgBaseUrl] = useState('');
  const [cfgName, setCfgName] = useState('');
  const [cfgSubtitle, setCfgSubtitle] = useState('');
  const [cfgDesc, setCfgDesc] = useState('');
  const [cfgIcon, setCfgIcon] = useState('');
  const [cfgHeader, setCfgHeader] = useState('');
  const [cfgTint, setCfgTint] = useState('');
  const [cfgAltId, setCfgAltId] = useState('');

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const loadAll = async () => {
    const authRes = await fetch('/api/auth/me');
    if (!authRes.ok) {
      window.location.href = '/';
      return;
    }

    const [st, ap, rel, ky, cfg, nw, bt] = await Promise.all([
      fetch('/api/admin/status').then((r) => r.json()),
      fetch('/api/admin/apps').then((r) => r.json()),
      fetch('/api/admin/releases').then((r) => r.json()),
      fetch('/api/admin/keys').then((r) => r.json()),
      fetch('/api/admin/config').then((r) => r.json()),
      fetch('/api/admin/news').then((r) => r.json()),
      fetch('/api/admin/butler/status').then((r) => r.json()),
    ]);

    setStatus(st);
    setApps(ap.apps || []);
    setNews(nw.news || []);
    setButlerConfigured(Boolean(bt.configured));
    if (ap.apps?.length && !relApp) setRelApp(ap.apps[0].slug);
    setReleases(rel.releases || []);
    setKeys(ky.keys || []);
    if (cfg.config) {
      setCfgBaseUrl(cfg.config.baseUrl || '');
      setCfgName(cfg.config.storeName || '');
      setCfgSubtitle(cfg.config.storeSubtitle || '');
      setCfgDesc(cfg.config.storeDescription || '');
      setCfgIcon(cfg.config.storeIconUrl || '');
      setCfgHeader(cfg.config.storeHeaderUrl || '');
      setCfgTint(cfg.config.tintColor || '');
      setCfgAltId(cfg.config.altstoreIdentifier || '');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const uploadImage = async (file: File): Promise<string> => {
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/api/admin/uploads', { method: 'POST', body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Upload failed');
    return data.url;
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
      }),
    });
    if (!res.ok) {
      notify('Failed to save app');
      return;
    }
    notify('App saved');
    resetAppForm();
    loadAll();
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
  };

  const editApp = (a: AppItem) => {
    setAppSlug(a.slug);
    setAppName(a.name);
    setAppDev(a.developerName);
    setAppIcon(a.iconUrl || '');
    setAppTint(a.tintColor || '');
    setAppSubtitle(a.subtitle || '');
    setAppDesc(a.description || '');
    setAppScreenshots((a.screenshotUrls || []).join('\n'));
    setIosBundle(a.ios?.bundleIdentifier || '');
    setAndroidPkg(a.android?.packageName || '');
    setAndroidCats((a.android?.categories || []).join(', '));
    setAndroidLicense(a.android?.license || '');
    setAndroidSource(a.android?.sourceCodeUrl || '');
    setWindowsEnabled(Boolean(a.windows?.enabled));
    setWindowsBin(a.windows?.bin || '');
    setMacosEnabled(Boolean(a.macos?.enabled));
    setMacosCaskToken(a.macos?.caskToken || '');
    setMacosAppName(a.macos?.appName || '');
    setLinuxEnabled(Boolean(a.linux?.enabled));
    setLinuxPackageName(a.linux?.packageName || '');
    setLinuxArch(a.linux?.arch || 'amd64');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const deleteApp = async (slug: string) => {
    const res = await fetch(`/api/admin/apps/${encodeURIComponent(slug)}`, { method: 'DELETE' });
    if (res.ok) {
      notify('App deleted');
      loadAll();
    }
  };

  const handlePublishRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!relApp || relPlatforms.length === 0) {
      notify('Select an app and at least one platform');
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
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          notify(`${p}: ${data.error || 'Upload failed'}`);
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
      loadAll();
    } finally {
      setUploadingRel(false);
    }
  };

  const handleSaveReleaseGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGroup) return;
    for (const id of editingGroup.ids) {
      const res = await fetch(`/api/admin/releases/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: editingGroup.version.trim(),
          title: editingGroup.title.trim(),
          description: editingGroup.description,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        notify(data.error || 'Failed to update release');
        return;
      }
    }
    notify('Release group updated!');
    setEditingGroup(null);
    loadAll();
  };

  const deleteRelease = async (id: number) => {
    const res = await fetch(`/api/admin/releases/${id}`, { method: 'DELETE' });
    if (res.ok) {
      notify('Release deleted');
      loadAll();
    } else {
      notify('Failed to delete release');
    }
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: keyName.trim(),
        allowedAppSlugs: keyApps.split(',').map((s) => s.trim()).filter(Boolean),
        allowedPlatforms: keyPlatforms,
      }),
    });
    if (!res.ok) {
      notify('Failed to create key');
      return;
    }
    const data = await res.json();
    setNewRawKey(data.rawKey);
    setKeyName('');
    loadAll();
  };

  const revokeKey = async (id: number) => {
    const res = await fetch(`/api/admin/keys/${id}`, { method: 'DELETE' });
    if (res.ok) {
      notify('API key revoked');
      loadAll();
    }
  };

  const navItems: Array<{ id: Tab; label: string; icon: typeof LayoutGrid }> = [
    { id: 'overview', label: 'Overview', icon: LayoutGrid },
    { id: 'apps', label: 'Apps', icon: Package },
    { id: 'publish', label: 'Publish Release', icon: Rocket },
    { id: 'releases', label: 'Releases', icon: RefreshCw },
    { id: 'news', label: 'News', icon: Newspaper },
    { id: 'keys', label: 'API Keys', icon: Key },
    { id: 'settings', label: 'Store Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-5xl px-5 py-6">
        <header className="flex items-center justify-between border-b border-zinc-800/80 pb-4">
          <h1 className="text-lg font-semibold tracking-tight">Storefront Admin</h1>
          <div className="flex items-center gap-2">
            <a
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
            >
              Public Store <ExternalLink className="h-3 w-3" />
            </a>
            <button
              onClick={async () => {
                await fetch('/api/auth/logout', { method: 'POST' });
                window.location.href = '/';
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 cursor-pointer"
            >
              <LogOut className="h-3 w-3" /> Logout
            </button>
          </div>
        </header>

        <nav className="mt-4 mb-7 flex gap-1 overflow-x-auto border-b border-zinc-800/80">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap transition cursor-pointer ${
                  active
                    ? 'border-indigo-500 text-white'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {tab === 'overview' && (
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
        )}

        {tab === 'apps' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6">
              <h2 className="mb-4 text-base font-semibold">Add / Edit App</h2>
              <form onSubmit={handleSaveApp} className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Slug (canonical ID)</label>
                  <input
                    required
                    value={appSlug}
                    onChange={(e) => setAppSlug(e.target.value)}
                    placeholder="my-app"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">App Name</label>
                  <input
                    required
                    value={appName}
                    onChange={(e) => setAppName(e.target.value)}
                    placeholder="My App"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Developer Name</label>
                  <input
                    required
                    value={appDev}
                    onChange={(e) => setAppDev(e.target.value)}
                    placeholder="OmgRod"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Icon URL</label>
                  <div className="flex gap-2">
                    <input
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
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Subtitle</label>
                  <input
                    value={appSubtitle}
                    onChange={(e) => setAppSubtitle(e.target.value)}
                    placeholder="Short tagline"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-zinc-400">Full Description</label>
                  <textarea
                    rows={3}
                    value={appDesc}
                    onChange={(e) => setAppDesc(e.target.value)}
                    placeholder="Detailed description for AltStore & F-Droid..."
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs text-zinc-400">Screenshot URLs (one per line)</label>
                    <label className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs font-medium hover:bg-zinc-700 cursor-pointer">
                      <Upload className="h-3 w-3" /> Upload Screenshot
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          try {
                            const url = await uploadImage(f);
                            setAppScreenshots((prev) => (prev.trim() ? `${prev.trim()}\n${url}` : url));
                            notify('Screenshot uploaded');
                          } catch (err: unknown) {
                            notify(err instanceof Error ? err.message : 'Upload failed');
                          }
                        }}
                      />
                    </label>
                  </div>
                  <textarea
                    rows={2}
                    value={appScreenshots}
                    onChange={(e) => setAppScreenshots(e.target.value)}
                    placeholder="https://.../screen1.png"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">iOS Bundle ID (blank = disabled)</label>
                  <input
                    value={iosBundle}
                    onChange={(e) => setIosBundle(e.target.value)}
                    placeholder="me.omgrod.myapp"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Android Package Name (blank = disabled)</label>
                  <input
                    value={androidPkg}
                    onChange={(e) => setAndroidPkg(e.target.value)}
                    placeholder="me.omgrod.myapp"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2 grid gap-3 sm:grid-cols-3 rounded-xl border border-zinc-800/80 bg-zinc-950/50 p-3">
                  <div>
                    <label className="flex items-center gap-2 text-xs font-medium text-sky-300 mb-1.5">
                      <input
                        type="checkbox"
                        checked={windowsEnabled}
                        onChange={(e) => setWindowsEnabled(e.target.checked)}
                      />
                      Windows (Scoop)
                    </label>
                    <input
                      value={windowsBin}
                      onChange={(e) => setWindowsBin(e.target.value)}
                      placeholder="bin (e.g. app.exe)"
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="flex items-center gap-2 text-xs font-medium text-purple-300">
                      <input
                        type="checkbox"
                        checked={macosEnabled}
                        onChange={(e) => setMacosEnabled(e.target.checked)}
                      />
                      macOS (Homebrew)
                    </label>
                    <input
                      value={macosCaskToken}
                      onChange={(e) => setMacosCaskToken(e.target.value)}
                      placeholder="cask token (default: slug)"
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      value={macosAppName}
                      onChange={(e) => setMacosAppName(e.target.value)}
                      placeholder="App.app name"
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="flex items-center gap-2 text-xs font-medium text-amber-300">
                      <input
                        type="checkbox"
                        checked={linuxEnabled}
                        onChange={(e) => setLinuxEnabled(e.target.checked)}
                      />
                      Linux (APT)
                    </label>
                    <input
                      value={linuxPackageName}
                      onChange={(e) => setLinuxPackageName(e.target.value)}
                      placeholder="pkg name (default: slug)"
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      value={linuxArch}
                      onChange={(e) => setLinuxArch(e.target.value)}
                      placeholder="arch (amd64, arm64, all)"
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">F-Droid Categories</label>
                  <input
                    value={androidCats}
                    onChange={(e) => setAndroidCats(e.target.value)}
                    placeholder="System, Utilities"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">License</label>
                  <input
                    value={androidLicense}
                    onChange={(e) => setAndroidLicense(e.target.value)}
                    placeholder="MIT"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-zinc-400">Source Code URL</label>
                  <input
                    type="url"
                    value={androidSource}
                    onChange={(e) => setAndroidSource(e.target.value)}
                    placeholder="https://github.com/..."
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2 flex gap-2">
                  <button
                    type="submit"
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 cursor-pointer"
                  >
                    Save App
                  </button>
                  <button
                    type="button"
                    onClick={resetAppForm}
                    className="rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2 text-xs font-medium hover:bg-zinc-700 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </form>
            </div>

            <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6">
              <h2 className="mb-4 text-base font-semibold">Registered Apps</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-zinc-800 text-xs text-zinc-400">
                    <tr>
                      <th className="py-2 pr-4">Slug</th>
                      <th className="py-2 pr-4">Name</th>
                      <th className="py-2 pr-4">iOS</th>
                      <th className="py-2 pr-4">Android</th>
                      <th className="py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60">
                    {apps.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-4 text-zinc-500">
                          No apps registered yet.
                        </td>
                      </tr>
                    ) : (
                      apps.map((a) => (
                        <tr key={a.slug}>
                          <td className="py-2.5 pr-4 font-mono text-xs">{a.slug}</td>
                          <td className="py-2.5 pr-4">{a.name}</td>
                          <td className="py-2.5 pr-4 text-xs text-zinc-400">{a.ios?.bundleIdentifier || '-'}</td>
                          <td className="py-2.5 pr-4 text-xs text-zinc-400">{a.android?.packageName || '-'}</td>
                          <td className="py-2.5 flex gap-2">
                            <button
                              onClick={() => editApp(a)}
                              className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs hover:bg-zinc-700 cursor-pointer"
                            >
                              <Pencil className="h-3 w-3" /> Edit
                            </button>
                            <button
                              onClick={() => deleteApp(a.slug)}
                              className="inline-flex items-center gap-1 rounded-md border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-xs text-red-300 hover:bg-red-500/20 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" /> Delete
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === 'publish' && (
          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6">
            <h2 className="mb-1 text-base font-semibold">Publish Release</h2>
            <p className="mb-5 text-xs text-zinc-400">Upload an .ipa or .apk directly from your browser.</p>
            <form onSubmit={handlePublishRelease} className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-zinc-400">App</label>
                <select
                  required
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
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs text-zinc-400">Platforms (select one or more)</label>
                <div className="flex flex-wrap gap-3 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2.5">
                  {(
                    [
                      { id: 'ios', label: 'iOS (.ipa)' },
                      { id: 'android', label: 'Android (.apk)' },
                      { id: 'windows', label: 'Windows (Scoop)' },
                      { id: 'macos', label: 'macOS (Homebrew)' },
                      { id: 'linux', label: 'Linux (APT)' },
                    ] as const
                  ).map((p) => {
                    const checked = relPlatforms.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className="inline-flex items-center gap-1.5 text-xs text-zinc-200 cursor-pointer select-none"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setRelPlatforms((prev) => (prev.includes(p.id) ? prev : [...prev, p.id]));
                            } else {
                              setRelPlatforms((prev) => prev.filter((x) => x !== p.id));
                            }
                          }}
                        />
                        {p.label}
                      </label>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Version</label>
                <input
                  required
                  value={relVersion}
                  onChange={(e) => setRelVersion(e.target.value)}
                  placeholder="1.4.2"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Android versionCode (optional)</label>
                <input
                  type="number"
                  min={0}
                  value={relVersionCode}
                  onChange={(e) => setRelVersionCode(e.target.value)}
                  placeholder="142"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Release Title</label>
                <input
                  value={relTitle}
                  onChange={(e) => setRelTitle(e.target.value)}
                  placeholder="v1.4.2"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Min iOS Version (optional)</label>
                <input
                  value={relMinOs}
                  onChange={(e) => setRelMinOs(e.target.value)}
                  placeholder="16.0"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-zinc-400">Release Notes / Changelog</label>
                <textarea
                  rows={3}
                  value={relDesc}
                  onChange={(e) => setRelDesc(e.target.value)}
                  placeholder="What's new in this release..."
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2 space-y-3">
                <label className="block text-xs text-zinc-400">
                  Artifacts per Selected Platform (provide External URL or File for each)
                </label>
                {relPlatforms.map((p) => {
                  const art = relArtifacts[p] || { externalUrl: '', file: null };
                  return (
                    <div key={p} className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 space-y-2">
                      <div className="text-xs font-semibold uppercase tracking-wide text-indigo-300">{p}</div>
                      <input
                        type="url"
                        value={art.externalUrl}
                        onChange={(e) =>
                          setRelArtifacts((prev) => ({
                            ...prev,
                            [p]: { ...art, externalUrl: e.target.value },
                          }))
                        }
                        placeholder={`External URL for ${p} (optional if file is selected)`}
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs"
                      />
                      <input
                        type="file"
                        accept=".ipa,.apk,.zip,.exe,.msi,.dmg,.pkg,.deb"
                        onChange={(e) =>
                          setRelArtifacts((prev) => ({
                            ...prev,
                            [p]: { ...art, file: e.target.files?.[0] ?? null },
                          }))
                        }
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs"
                      />
                    </div>
                  );
                })}
              </div>
              <div className="sm:col-span-2">
                <button
                  disabled={uploadingRel}
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
                >
                  {uploadingRel ? 'Uploading...' : 'Upload & Publish'}
                </button>
              </div>
            </form>
          </div>
        )}

        {tab === 'releases' && (
          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6">
            <h2 className="mb-4 text-base font-semibold">Recent Releases (Grouped by Version)</h2>
            {editingGroup && (
              <form
                onSubmit={handleSaveReleaseGroup}
                className="mb-6 rounded-xl border border-indigo-500/40 bg-zinc-950/80 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-indigo-300">
                    Editing {editingGroup.app_slug} v{editingGroup.version} ({editingGroup.ids.length} platform
                    {editingGroup.ids.length === 1 ? '' : 's'})
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingGroup(null)}
                    className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Version</label>
                    <input
                      required
                      value={editingGroup.version}
                      onChange={(e) => setEditingGroup({ ...editingGroup, version: e.target.value })}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Title</label>
                    <input
                      value={editingGroup.title}
                      onChange={(e) => setEditingGroup({ ...editingGroup, title: e.target.value })}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Release Notes (Markdown supported)</label>
                  <textarea
                    rows={4}
                    value={editingGroup.description}
                    onChange={(e) => setEditingGroup({ ...editingGroup, description: e.target.value })}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 cursor-pointer"
                >
                  Save Changes
                </button>
                <div className="border-t border-zinc-800 pt-3 space-y-2">
                  <p className="text-xs font-medium text-zinc-400">Replace Artifact File or External URL</p>
                  {editingGroup.items.map((item) => {
                    const rep = replaceArtifacts[item.id] || { externalUrl: '', file: null };
                    return (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900/70 p-2.5"
                      >
                        <span className="w-16 text-xs font-semibold uppercase text-indigo-300">
                          {item.platform}
                        </span>
                        <input
                          type="url"
                          value={rep.externalUrl}
                          onChange={(e) =>
                            setReplaceArtifacts((prev) => ({
                              ...prev,
                              [item.id]: { ...rep, externalUrl: e.target.value },
                            }))
                          }
                          placeholder="New external URL (optional)"
                          className="flex-1 min-w-[180px] rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs"
                        />
                        <input
                          type="file"
                          onChange={(e) =>
                            setReplaceArtifacts((prev) => ({
                              ...prev,
                              [item.id]: { ...rep, file: e.target.files?.[0] ?? null },
                            }))
                          }
                          className="text-xs text-zinc-300"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            if (!rep.file && !rep.externalUrl.trim()) {
                              notify('Select a file or enter an external URL');
                              return;
                            }
                            const fd = new FormData();
                            if (rep.externalUrl.trim()) fd.append('externalUrl', rep.externalUrl.trim());
                            if (rep.file) fd.append('file', rep.file);
                            notify(`Replacing ${item.platform} artifact...`);
                            const res = await fetch(`/api/admin/releases/${item.id}/artifact`, {
                              method: 'POST',
                              body: fd,
                            });
                            const data = await res.json().catch(() => ({}));
                            if (!res.ok) {
                              notify(data.error || 'Replace failed');
                              return;
                            }
                            notify(`${item.platform} artifact replaced!`);
                            setReplaceArtifacts((prev) => {
                              const next = { ...prev };
                              delete next[item.id];
                              return next;
                            });
                            loadAll();
                          }}
                          className="rounded bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-700 cursor-pointer"
                        >
                          Replace
                        </button>
                      </div>
                    );
                  })}
                </div>
              </form>
            )}
            {releases.length === 0 ? (
              <p className="py-4 text-sm text-zinc-500">No releases uploaded yet.</p>
            ) : (
              <div className="space-y-3">
                {Object.values(
                  releases.reduce<
                    Record<
                      string,
                      {
                        key: string;
                        app_slug: string;
                        version: string;
                        title: string;
                        description: string;
                        created_at: string;
                        items: ReleaseItem[];
                      }
                    >
                  >((acc, r) => {
                    const key = `${r.app_slug}::${r.version}`;
                    if (!acc[key]) {
                      acc[key] = {
                        key,
                        app_slug: r.app_slug,
                        version: r.version,
                        title: r.title || `v${r.version}`,
                        description: r.description || '',
                        created_at: r.created_at,
                        items: [],
                      };
                    }
                    acc[key].items.push(r);
                    if (!acc[key].description && r.description) {
                      acc[key].description = r.description;
                    }
                    if (new Date(r.created_at) > new Date(acc[key].created_at)) {
                      acc[key].created_at = r.created_at;
                    }
                    return acc;
                  }, {})
                ).map((group) => (
                  <div
                    key={group.key}
                    className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-zinc-100">{group.app_slug}</span>
                        <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-medium text-indigo-300">
                          v{group.version}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-xs text-zinc-400">
                          {new Date(group.created_at).toLocaleString()}
                        </span>
                        <button
                          onClick={() =>
                            setEditingGroup({
                              ids: group.items.map((i) => i.id),
                              items: group.items,
                              app_slug: group.app_slug,
                              version: group.version,
                              title: group.title,
                              description: group.description,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs text-zinc-200 hover:bg-zinc-700 cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" /> Edit
                        </button>
                        <button
                          onClick={async () => {
                            for (const item of group.items) {
                              await fetch(`/api/admin/releases/${item.id}`, { method: 'DELETE' });
                            }
                            notify(`Deleted ${group.app_slug} v${group.version}`);
                            loadAll();
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-red-900/60 bg-red-950/40 px-2.5 py-1 text-xs text-red-300 hover:bg-red-900/50 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" /> Delete
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {group.items.map((item) => (
                        <div
                          key={item.id}
                          className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs"
                        >
                          <span className="font-semibold uppercase text-zinc-200">{item.platform}</span>
                          <span className="font-mono text-zinc-400">{item.file_name}</span>
                          <span className="text-zinc-500">({formatBytes(item.file_size)})</span>
                          <button
                            onClick={async () => {
                              const target = window.prompt(
                                `Push ${item.app_slug} (${item.platform}) to itch.io?\nEnter target (user/game):`
                              );
                              if (!target) return;
                              notify(`Pushing to itch.io (${target})...`);
                              const res = await fetch('/api/admin/butler/push', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ releaseId: item.id, target }),
                              });
                              const data = await res.json().catch(() => ({}));
                              notify(res.ok ? `Pushed to ${data.target}:${data.channel}!` : data.error || 'Push failed');
                            }}
                            title="Push to itch.io via Butler"
                            className="rounded bg-rose-950/60 border border-rose-800/50 px-1.5 py-0.5 text-[10px] text-rose-300 hover:bg-rose-900/60 cursor-pointer"
                          >
                            itch.io
                          </button>
                          <button
                            onClick={() => deleteRelease(item.id)}
                            title="Delete this platform release"
                            className="text-zinc-500 hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'news' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6">
              <h2 className="mb-4 text-base font-semibold">Publish News (AltStore &amp; Web)</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await fetch('/api/admin/news', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      title: newsTitle,
                      caption: newsCaption,
                      identifier: newsIdentifier || undefined,
                      date: newsDate || undefined,
                      tintColor: newsTint || undefined,
                      imageUrl: newsImage || undefined,
                      url: newsUrl || undefined,
                      appSlug: newsAppSlug || undefined,
                      notify: newsNotify,
                    }),
                  });
                  const data = await res.json().catch(() => ({}));
                  if (!res.ok) {
                    notify(data.error || 'Failed to publish news');
                    return;
                  }
                  notify('News published!');
                  setNewsTitle('');
                  setNewsCaption('');
                  setNewsIdentifier('');
                  setNewsTint('');
                  setNewsImage('');
                  setNewsUrl('');
                  setNewsAppSlug('');
                  setNewsNotify(false);
                  loadAll();
                }}
                className="grid gap-4 sm:grid-cols-2"
              >
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Title *</label>
                  <input
                    required
                    value={newsTitle}
                    onChange={(e) => setNewsTitle(e.target.value)}
                    placeholder="v2.0 Out Now"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Date (ISO 8601)</label>
                  <input
                    value={newsDate}
                    onChange={(e) => setNewsDate(e.target.value)}
                    placeholder="2026-12-06"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-zinc-400">Caption (1-sentence summary) *</label>
                  <input
                    required
                    value={newsCaption}
                    onChange={(e) => setNewsCaption(e.target.value)}
                    placeholder="Added new bosses and desktop support."
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Identifier (unique, optional)</label>
                  <input
                    value={newsIdentifier}
                    onChange={(e) => setNewsIdentifier(e.target.value)}
                    placeholder="release-2-0"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Linked App (optional)</label>
                  <select
                    value={newsAppSlug}
                    onChange={(e) => setNewsAppSlug(e.target.value)}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  >
                    <option value="">None</option>
                    {apps.map((a) => (
                      <option key={a.slug} value={a.slug}>
                        {a.name} ({a.slug})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Image URL (3:2 banner, optional)</label>
                  <div className="flex gap-2">
                    <input
                      value={newsImage}
                      onChange={(e) => setNewsImage(e.target.value)}
                      placeholder="https://apps.omgrod.me/uploads/..."
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                    />
                    <label className="shrink-0 inline-flex items-center rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700 cursor-pointer">
                      Upload
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          try {
                            const url = await uploadImage(f);
                            setNewsImage(url);
                            notify('Image uploaded');
                          } catch {
                            notify('Image upload failed');
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Link URL (optional)</label>
                  <input
                    value={newsUrl}
                    onChange={(e) => setNewsUrl(e.target.value)}
                    placeholder="https://apps.omgrod.me/apps/..."
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Tint Color (hex, optional)</label>
                  <input
                    value={newsTint}
                    onChange={(e) => setNewsTint(e.target.value)}
                    placeholder="#4F46E5"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex items-center pt-5">
                  <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newsNotify}
                      onChange={(e) => setNewsNotify(e.target.checked)}
                    />
                    Send push notification in AltStore (`notify: true`)
                  </label>
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-500 cursor-pointer"
                  >
                    Publish News
                  </button>
                </div>
              </form>
            </div>

            <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6">
              <h2 className="mb-4 text-base font-semibold">Published News ({news.length})</h2>
              {news.length === 0 ? (
                <p className="text-sm text-zinc-500">No news items yet.</p>
              ) : (
                <div className="space-y-3">
                  {news.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-zinc-100">{item.title}</span>
                          <span className="text-xs text-zinc-500">{item.date}</span>
                        </div>
                        <p className="text-xs text-zinc-400 truncate">{item.caption}</p>
                      </div>
                      <button
                        onClick={async () => {
                          const r = await fetch(`/api/admin/news/${item.id}`, { method: 'DELETE' });
                          if (r.ok) {
                            notify('News deleted');
                            loadAll();
                          }
                        }}
                        className="rounded-md border border-red-900/60 bg-red-950/40 px-2.5 py-1 text-xs text-red-300 hover:bg-red-900/50 cursor-pointer shrink-0"
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'keys' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6">
              <h2 className="mb-4 text-base font-semibold">Create CI API Key</h2>
              <form onSubmit={handleCreateKey} className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Key Name</label>
                  <input
                    required
                    value={keyName}
                    onChange={(e) => setKeyName(e.target.value)}
                    placeholder="GitHub Actions"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Allowed Slugs</label>
                  <input
                    required
                    value={keyApps}
                    onChange={(e) => setKeyApps(e.target.value)}
                    placeholder="*"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-3">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs text-zinc-400">Allowed Platforms</label>
                    <div className="flex gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setKeyPlatforms(['ios', 'android', 'windows', 'macos', 'linux'])}
                        className="text-indigo-400 hover:underline cursor-pointer"
                      >
                        All
                      </button>
                      <button
                        type="button"
                        onClick={() => setKeyPlatforms(['ios', 'android'])}
                        className="text-indigo-400 hover:underline cursor-pointer"
                      >
                        Mobile
                      </button>
                      <button
                        type="button"
                        onClick={() => setKeyPlatforms(['windows', 'macos', 'linux'])}
                        className="text-indigo-400 hover:underline cursor-pointer"
                      >
                        Desktop
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-3 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2.5">
                    {(
                      [
                        { id: 'ios', label: 'iOS (.ipa)' },
                        { id: 'android', label: 'Android (.apk)' },
                        { id: 'windows', label: 'Windows (Scoop)' },
                        { id: 'macos', label: 'macOS (Homebrew)' },
                        { id: 'linux', label: 'Linux (APT)' },
                      ] as const
                    ).map((p) => {
                      const checked = keyPlatforms.includes(p.id);
                      return (
                        <label
                          key={p.id}
                          className="inline-flex items-center gap-1.5 text-xs text-zinc-200 cursor-pointer select-none"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setKeyPlatforms((prev) => (prev.includes(p.id) ? prev : [...prev, p.id]));
                              } else {
                                setKeyPlatforms((prev) => prev.filter((x) => x !== p.id));
                              }
                            }}
                          />
                          {p.label}
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 cursor-pointer"
                  >
                    Generate Key
                  </button>
                </div>
              </form>
            </div>

            {newRawKey && (
              <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5">
                <p className="text-sm font-semibold text-emerald-300">
                  API Key Created (copy now — shown only once)
                </p>
                <div className="mt-2 flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2">
                  <code className="flex-1 truncate text-xs text-emerald-200">{newRawKey}</code>
                  <button
                    onClick={async () => {
                      await navigator.clipboard.writeText(newRawKey);
                      notify('API key copied');
                    }}
                    className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-500 cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </button>
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6">
              <h2 className="mb-4 text-base font-semibold">API Keys</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-zinc-800 text-xs text-zinc-400">
                    <tr>
                      <th className="py-2 pr-4">Name</th>
                      <th className="py-2 pr-4">Prefix</th>
                      <th className="py-2 pr-4">Apps</th>
                      <th className="py-2 pr-4">Platforms</th>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60">
                    {keys.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-4 text-zinc-500">
                          No API keys created yet.
                        </td>
                      </tr>
                    ) : (
                      keys.map((k) => (
                        <tr key={k.id}>
                          <td className="py-2.5 pr-4">{k.name}</td>
                          <td className="py-2.5 pr-4 font-mono text-xs">{k.key_prefix}...</td>
                          <td className="py-2.5 pr-4 text-xs text-zinc-400">
                            {(k.allowed_app_slugs || []).join(', ')}
                          </td>
                          <td className="py-2.5 pr-4 text-xs text-zinc-400">
                            {(k.allowed_platforms || []).join(', ')}
                          </td>
                          <td className="py-2.5 pr-4">
                            {k.revoked_at ? (
                              <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-xs text-red-300">
                                Revoked
                              </span>
                            ) : (
                              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-300">
                                Active
                              </span>
                            )}
                          </td>
                          <td className="py-2.5">
                            {!k.revoked_at && (
                              <button
                                onClick={() => revokeKey(k.id)}
                                className="rounded-md border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-xs text-red-300 hover:bg-red-500/20 cursor-pointer"
                              >
                                Revoke
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === 'settings' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-base font-semibold">itch.io Butler Integration</h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    butlerConfigured
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {butlerConfigured ? 'Configured' : 'Not Configured'}
                </span>
              </div>
              <p className="text-xs text-zinc-400 mb-4">
                Enter your itch.io Butler API key (from{' '}
                <code className="text-zinc-300">https://itch.io/user/settings/api-keys</code>) to push
                releases directly to itch.io from the Releases tab.
              </p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await fetch('/api/admin/butler/config', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ apiKey: butlerKeyInput }),
                  });
                  if (res.ok) {
                    notify('itch.io Butler API key saved!');
                    setButlerKeyInput('');
                    loadAll();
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

            <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6">
              <h2 className="mb-1 text-base font-semibold">Store Settings</h2>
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
                  }),
                });
                notify(res.ok ? 'Store settings saved' : 'Failed to save settings');
                loadAll();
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
        )}
      </div>

      {toast && (
        <div className="fixed right-5 bottom-5 z-50 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs font-medium text-white shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
