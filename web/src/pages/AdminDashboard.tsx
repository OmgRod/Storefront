import { useEffect, useState } from 'react';
import {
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
  Gamepad2,
} from 'lucide-react';
import { OverviewTab } from '../components/admin/OverviewTab';
import { NewsTab } from '../components/admin/NewsTab';
import { AdminSidebar } from '../components/AdminSidebar';
import LoginPage from './LoginPage';

type Tab = 'overview' | 'apps' | 'releases' | 'news' | 'keys' | 'settings';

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
  youtubeTrailers?: string[];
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
  linux?: {
    enabled: boolean;
    packageName?: string;
    arch?: string;
    flatpakId?: string;
    flatpakRuntime?: string;
    flatpakRuntimeVersion?: string;
    flatpakSdk?: string;
    flatpakBranch?: string;
    executable?: string;
    summary?: string;
    debDepends?: string;
    categories?: string[];
    finishArgs?: string[];
  };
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
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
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
      content: string | null;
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
  const [newsContent, setNewsContent] = useState('');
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
  const [relVersion, setRelVersion] = useState('');
  const [relVersionCode, setRelVersionCode] = useState('');
  const [relTitle, setRelTitle] = useState('');
  const [relMinOs, setRelMinOs] = useState('');
  const [relDesc, setRelDesc] = useState('');
  const [uploadingRel, setUploadingRel] = useState(false);
  const [pushingItchItem, setPushingItchItem] = useState<ReleaseItem | null>(null);
  const [itchTargetInput, setItchTargetInput] = useState('');
  const [itchChannelInput, setItchChannelInput] = useState('');
  const [pushingItchLoading, setPushingItchLoading] = useState(false);

  const openItchModal = (item: ReleaseItem) => {
    setPushingItchItem(item);
    const foundApp = apps.find((a) => a.slug === item.app_slug);
    setItchTargetInput((foundApp as any)?.itch_target || '');
    let defChannel = item.platform;
    if (item.platform === 'macos') defChannel = 'osx';
    setItchChannelInput(defChannel);
  };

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
  const [cfgSocials, setCfgSocials] = useState<Array<{ label: string; url: string; icon?: 'github' | 'twitter' | 'discord' | 'telegram' | 'web' }>>([]);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const loadAll = async () => {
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
      setCfgSocials(cfg.config.socials || []);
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

  const editApp = (a: AppItem) => {
    setAppSlug(a.slug);
    setAppName(a.name);
    setAppDev(a.developerName);
    setAppIcon(a.iconUrl || '');
    setAppTint(a.tintColor || '');
    setAppSubtitle(a.subtitle || '');
    setAppDesc(a.description || '');
    setAppScreenshots((a.screenshotUrls || []).join('\n'));
    setAppYoutubeTrailers((a.youtubeTrailers || []).join('\n'));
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
    setLinuxFlatpakId(a.linux?.flatpakId || '');
    setLinuxExecutable(a.linux?.executable || '');
    setLinuxSummary(a.linux?.summary || '');
    setLinuxDebDepends(a.linux?.debDepends || '');
    setLinuxCategories((a.linux?.categories || ['Utility']).join(', '));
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

  const deleteKey = async (id: number) => {
    if (!window.confirm('Permanently delete this API key?')) return;
    const res = await fetch(`/api/admin/keys/${id}/destroy`, { method: 'DELETE' });
    if (res.ok) {
      notify('API key deleted');
      loadAll();
    } else {
      const data = await res.json().catch(() => ({}));
      notify(data.error || 'Failed to delete API key');
    }
  };

  const navItems: Array<{ id: Tab; label: string; icon: typeof LayoutGrid }> = [
    { id: 'overview', label: 'Overview', icon: LayoutGrid },
    { id: 'apps', label: 'Apps', icon: Package },
    { id: 'releases', label: 'Releases & Publish', icon: Rocket },
    { id: 'news', label: 'News', icon: Newspaper },
    { id: 'keys', label: 'API Keys', icon: Key },
    { id: 'settings', label: 'Store Settings', icon: Settings },
  ];

  if (isAuthenticated === null) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center text-zinc-400">
        <div className="animate-pulse">Loading...</div>
      </div>
    );
  }

  if (isAuthenticated === false) {
    return <LoginPage />;
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col md:flex-row">
      <AdminSidebar
        currentTab={tab}
        onSelectTab={setTab}
        appCount={apps.length}
        releaseCount={releases.length}
        onLogout={async () => {
          await fetch('/api/auth/logout', { method: 'POST' });
          setIsAuthenticated(false);
        }}
      />

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 p-6 lg:p-10 overflow-y-auto">
        <header className="mb-8 flex items-center justify-between border-b border-zinc-800/80 pb-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight capitalize text-zinc-100">
              {tab === 'overview'
                ? 'System Overview'
                : tab === 'apps'
                ? 'App Management'
                : tab === 'releases'
                ? 'Releases & Publishing'
                : tab === 'news'
                ? 'News & Announcements'
                : tab === 'keys'
                ? 'API Keys & CI Access'
                : 'Store Settings'}
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              {tab === 'overview'
                ? 'Monitor sync status, cron scheduler, and repositories health.'
                : tab === 'apps'
                ? 'Register and configure application metadata, platform support, and YouTube trailers.'
                : tab === 'releases'
                ? 'Upload, publish, manage versioned artifacts, and push to itch.io via Butler.'
                : tab === 'news'
                ? 'Publish announcements and push updates to AltStore and web store.'
                : tab === 'keys'
                ? 'Generate and manage scoped API tokens for GitHub Actions / CI workflows.'
                : 'Configure global store settings, metadata, and service integrations.'}
            </p>
          </div>
        </header>

        {tab === 'overview' && (
          <OverviewTab status={status} notify={notify} loadAll={loadAll} />
        )}

        {tab === 'apps' && (
          <div className="space-y-6">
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
                        placeholder="My App"
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-zinc-400">Developer Name *</label>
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
                  </div>
                </div>

                <div className="border-t border-zinc-800/80 pt-5">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-indigo-400 mb-3">2. Description, Screenshots &amp; YouTube Trailers</h4>
                  <div className="space-y-4">
                    <div>
                      <label className="mb-1 block text-xs text-zinc-400">Full Description</label>
                      <textarea
                        rows={3}
                        value={appDesc}
                        onChange={(e) => setAppDesc(e.target.value)}
                        placeholder="Detailed description for AltStore & F-Droid..."
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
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
                      <label className="mb-1 block text-xs text-zinc-400">YouTube Trailers (one URL or video ID per line)</label>
                      <textarea
                        rows={2}
                        value={appYoutubeTrailers}
                        onChange={(e) => setAppYoutubeTrailers(e.target.value)}
                        placeholder="https://www.youtube.com/watch?v=... or video ID"
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm font-mono text-zinc-200"
                      />
                      <p className="mt-1 text-[11px] text-zinc-500">Rendered as responsive video embeds on the public app detail page.</p>
                    </div>
                  </div>
                </div>

                <div className="border-t border-zinc-800/80 pt-5">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-indigo-400 mb-3">3. Platform Integration &amp; Config</h4>
                  <div className="grid gap-4 sm:grid-cols-2">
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

                    <div className="sm:col-span-2 grid gap-4 sm:grid-cols-3 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-4">
                      <div>
                        <label className="flex items-center gap-2 text-xs font-medium text-sky-300 mb-2">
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
                      <div className="space-y-2">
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
                      <div className="space-y-2">
                        <label className="flex items-center gap-2 text-xs font-medium text-amber-300">
                          <input
                            type="checkbox"
                            checked={linuxEnabled}
                            onChange={(e) => setLinuxEnabled(e.target.checked)}
                          />
                          Linux (DEB / AppImage / Flatpak)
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
                        <input
                          value={linuxFlatpakId}
                          onChange={(e) => setLinuxFlatpakId(e.target.value)}
                          placeholder="Flatpak ID (com.example.App)"
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs"
                        />
                        <input
                          value={linuxExecutable}
                          onChange={(e) => setLinuxExecutable(e.target.value)}
                          placeholder="executable inside ZIP"
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs"
                        />
                        <input
                          value={linuxSummary}
                          onChange={(e) => setLinuxSummary(e.target.value)}
                          placeholder="short summary"
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs"
                        />
                        <input
                          value={linuxCategories}
                          onChange={(e) => setLinuxCategories(e.target.value)}
                          placeholder="categories (Utility, Game)"
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="submit"
                    className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-medium text-white hover:bg-indigo-500 cursor-pointer shadow-lg shadow-indigo-600/20"
                  >
                    {appSlug ? 'Update App Definition' : 'Register App'}
                  </button>
                  <button
                    type="button"
                    onClick={resetAppForm}
                    className="rounded-lg border border-zinc-700 bg-zinc-800 px-5 py-2 text-xs font-medium hover:bg-zinc-700 cursor-pointer"
                  >
                    Reset Form
                  </button>
                </div>
              </form>
            </div>

            <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6 shadow-xl">
              <h3 className="mb-4 text-sm font-semibold text-zinc-100">Registered Apps ({apps.length})</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-zinc-800 text-xs text-zinc-400">
                    <tr>
                      <th className="py-2.5 pr-4">Slug</th>
                      <th className="py-2.5 pr-4">Name</th>
                      <th className="py-2.5 pr-4">iOS</th>
                      <th className="py-2.5 pr-4">Android</th>
                      <th className="py-2.5 pr-4">Trailers</th>
                      <th className="py-2.5">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60">
                    {apps.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-4 text-zinc-500">
                          No apps registered yet.
                        </td>
                      </tr>
                    ) : (
                      apps.map((a) => (
                        <tr key={a.slug}>
                          <td className="py-3 pr-4 font-mono text-xs text-indigo-300">{a.slug}</td>
                          <td className="py-3 pr-4 font-medium">{a.name}</td>
                          <td className="py-3 pr-4 text-xs text-zinc-400">{a.ios?.bundleIdentifier || '-'}</td>
                          <td className="py-3 pr-4 text-xs text-zinc-400">{a.android?.packageName || '-'}</td>
                          <td className="py-3 pr-4 text-xs text-zinc-400">
                            {a.youtubeTrailers?.length ? `${a.youtubeTrailers.length} trailer(s)` : '-'}
                          </td>
                          <td className="py-3 flex gap-2">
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

        {tab === 'releases' && (
          <div className="space-y-6">
            {/* Publish Release Section */}
            <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6 shadow-xl">
              <div className="flex items-center justify-between mb-4 border-b border-zinc-800/80 pb-3">
                <div className="flex items-center gap-2">
                  <Rocket className="h-4 w-4 text-indigo-400" />
                  <h3 className="text-sm font-semibold text-zinc-100">Publish New Release</h3>
                </div>
                <span className="text-xs text-zinc-400">Upload builds (.ipa, .apk, archives)</span>
              </div>
              <form onSubmit={handlePublishRelease} className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Target App</label>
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
                    rows={2}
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
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-300"
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="sm:col-span-2">
                  <button
                    disabled={uploadingRel}
                    type="submit"
                    className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer shadow-lg shadow-indigo-600/20"
                  >
                    {uploadingRel ? 'Uploading...' : 'Upload & Publish Release'}
                  </button>
                </div>
              </form>
            </div>

            {/* Releases List Section */}
            <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6 shadow-xl">
              <h3 className="mb-4 text-sm font-semibold text-zinc-100">Recent Releases (Grouped by Version)</h3>
              {pushingItchItem && (
                <div className="mb-6 rounded-2xl border border-rose-500/40 bg-zinc-950/95 p-5 space-y-4 shadow-xl">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-semibold text-rose-300">
                        Publish {pushingItchItem.app_slug} ({pushingItchItem.platform}) v{pushingItchItem.version} to itch.io
                      </h4>
                      <p className="text-xs text-zinc-400">
                        Upload release artifact directly to itch.io using Butler.
                      </p>
                    </div>
                    <button
                      onClick={() => setPushingItchItem(null)}
                      className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!itchTargetInput.trim()) {
                        notify('Enter itch.io project target (e.g. username/game)');
                        return;
                      }
                      setPushingItchLoading(true);
                      notify(`Pushing ${pushingItchItem.app_slug} to itch.io (${itchTargetInput}:${itchChannelInput})...`);
                      try {
                        const res = await fetch('/api/admin/butler/push', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            releaseId: pushingItchItem.id,
                            target: itchTargetInput.trim(),
                            channel: itchChannelInput.trim(),
                          }),
                        });
                        const data = await res.json().catch(() => ({}));
                        if (!res.ok) {
                          notify(data.error || 'Push failed');
                        } else {
                          notify(`Successfully pushed to ${data.target}:${data.channel}!`);
                          setPushingItchItem(null);
                        }
                      } catch {
                        notify('Failed to connect to server');
                      } finally {
                        setPushingItchLoading(false);
                      }
                    }}
                    className="space-y-3"
                  >
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs text-zinc-400">
                          itch.io Project Target <span className="text-rose-400">*</span>
                        </label>
                        <input
                          required
                          value={itchTargetInput}
                          onChange={(e) => setItchTargetInput(e.target.value)}
                          placeholder="e.g. omgrod/my-game"
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-zinc-400">
                          Channel <span className="text-rose-400">*</span>
                        </label>
                        <input
                          required
                          value={itchChannelInput}
                          onChange={(e) => setItchChannelInput(e.target.value)}
                          placeholder="e.g. windows, beta"
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
                        />
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {['windows', 'osx', 'linux', 'android', 'beta', 'experimental', 'universal'].map((ch) => (
                            <button
                              key={ch}
                              type="button"
                              onClick={() => setItchChannelInput(ch)}
                              className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300 hover:bg-zinc-700 cursor-pointer"
                            >
                              {ch}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`Unlink ${pushingItchItem.app_slug} from itch.io?`)) return;
                          const res = await fetch(`/api/admin/apps/${pushingItchItem.app_slug}/itch`, {
                            method: 'DELETE',
                          });
                          if (res.ok) {
                            notify('App unlinked from itch.io!');
                            setItchTargetInput('');
                            loadAll();
                          } else {
                            const data = await res.json().catch(() => ({}));
                            notify(data.error || 'Failed to unlink');
                          }
                        }}
                        className="rounded-lg border border-rose-900/40 bg-rose-950/30 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-900/40 cursor-pointer"
                      >
                        Unlink App from itch.io
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPushingItchItem(null)}
                          className="rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={pushingItchLoading}
                          className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
                        >
                          {pushingItchLoading ? 'Pushing via Butler...' : 'Upload to itch.io'}
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              )}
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
                      className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-zinc-100">{group.app_slug}</span>
                          <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-medium text-indigo-300">
                            v{group.version}
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5">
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
                              notify(`Deleted ${group.app_slug} v{group.version}`);
                              loadAll();
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-red-900/60 bg-red-950/40 px-2.5 py-1 text-xs text-red-300 hover:bg-red-900/50 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" /> Delete
                          </button>
                        </div>
                      </div>

                      {/* Artifacts badges with clean integrated itch.io action dropdown / menu */}
                      <div className="flex flex-wrap gap-2 pt-1 border-t border-zinc-800/80">
                        {group.items.map((item) => (
                          <div
                            key={item.id}
                            className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs"
                          >
                            <span className="font-semibold uppercase text-indigo-300">{item.platform}</span>
                            <span className="font-mono text-zinc-400 truncate max-w-[140px]">{item.file_name}</span>
                            <span className="text-zinc-500">({formatBytes(item.file_size)})</span>
                            <button
                              onClick={() => openItchModal(item)}
                              title="Publish via itch.io Butler"
                              className="ml-1 inline-flex items-center gap-1 rounded bg-rose-950/60 border border-rose-800/50 px-2 py-0.5 text-[10px] font-medium text-rose-300 hover:bg-rose-900/60 cursor-pointer"
                            >
                              <Gamepad2 className="h-3 w-3" /> itch.io
                            </button>
                            <button
                              onClick={() => deleteRelease(item.id)}
                              title="Delete this platform release"
                              className="text-zinc-500 hover:text-red-400 cursor-pointer ml-0.5"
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
          </div>
        )}

        {tab === 'news' && (
          <NewsTab
            news={news}
            apps={apps}
            newsTitle={newsTitle}
            setNewsTitle={setNewsTitle}
            newsCaption={newsCaption}
            setNewsCaption={setNewsCaption}
            newsContent={newsContent}
            setNewsContent={setNewsContent}
            newsIdentifier={newsIdentifier}
            setNewsIdentifier={setNewsIdentifier}
            newsDate={newsDate}
            setNewsDate={setNewsDate}
            newsTint={newsTint}
            setNewsTint={setNewsTint}
            newsImage={newsImage}
            setNewsImage={setNewsImage}
            newsUrl={newsUrl}
            setNewsUrl={setNewsUrl}
            newsAppSlug={newsAppSlug}
            setNewsAppSlug={setNewsAppSlug}
            newsNotify={newsNotify}
            setNewsNotify={setNewsNotify}
            uploadImage={uploadImage}
            notify={notify}
            loadAll={loadAll}
          />
        )}

        {tab === 'keys' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6 shadow-xl">
              <h3 className="mb-4 text-sm font-semibold text-zinc-100">Create CI API Key</h3>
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
              <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5 shadow-xl">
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

            <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6 shadow-xl">
              <h3 className="mb-4 text-sm font-semibold text-zinc-100">API Keys</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-zinc-800 text-xs text-zinc-400">
                    <tr>
                      <th className="py-2.5 pr-4">Name</th>
                      <th className="py-2.5 pr-4">Prefix</th>
                      <th className="py-2.5 pr-4">Apps</th>
                      <th className="py-2.5 pr-4">Platforms</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5">Action</th>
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
                          <td className="py-3 pr-4 font-medium">{k.name}</td>
                          <td className="py-3 pr-4 font-mono text-xs">{k.key_prefix}...</td>
                          <td className="py-3 pr-4 text-xs text-zinc-400">
                            {(k.allowed_app_slugs || []).join(', ')}
                          </td>
                          <td className="py-3 pr-4 text-xs text-zinc-400">
                            {(k.allowed_platforms || []).join(', ')}
                          </td>
                          <td className="py-3 pr-4">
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
                          <td className="py-3 flex items-center gap-2">
                            {!k.revoked_at && (
                              <button
                                onClick={() => revokeKey(k.id)}
                                className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                              >
                                Revoke
                              </button>
                            )}
                            <button
                              onClick={() => deleteKey(k.id)}
                              className="rounded-md border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-xs text-red-300 hover:bg-red-500/20 cursor-pointer"
                            >
                              Delete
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

        {tab === 'settings' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6 shadow-xl">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-semibold text-zinc-100">itch.io Butler Integration</h3>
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
                releases directly to itch.io.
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
        )}
      </main>

      {toast && (
        <div className="fixed right-5 bottom-5 z-50 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs font-medium text-white shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
