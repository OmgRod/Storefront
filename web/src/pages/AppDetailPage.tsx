import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  Package,
  Smartphone,
  Play,
  X,
} from 'lucide-react';
import { isYouTubeUrl, renderYoutubeEmbeds, parseYouTubeTrailers } from '../utils/youtube';

interface ReleaseItem {
  id: number;
  app_slug: string;
  platform: 'ios' | 'android' | 'windows' | 'macos' | 'linux';
  version: string;
  version_code: number | null;
  title: string;
  description: string;
  min_os_version: string | null;
  file_name: string;
  file_size: string;
  sha256: string;
  external_url: string | null;
  created_at: string;
}

type LinuxFormat = 'zip' | 'deb' | 'appimage' | 'flatpak';

interface LinuxFormatInfo {
  id: number;
  format: LinuxFormat;
  fileName: string;
  version: string;
  fileSize: string;
  sha256: string;
  status: string;
  arch: string | null;
  url: string;
}

interface LinuxInfo {
  packageName: string;
  arch: string;
  aptRepoUrl: string;
  formats: Partial<Record<LinuxFormat, LinuxFormatInfo | null>>;
  flatpak: { bundleUrl: string; refUrl: string; installUrl: string } | null;
}

interface AppDetailData {
  store: {
    baseUrl: string;
    name: string;
    bucketName?: string;
    altstoreUrl: string;
    fdroidUrl: string;
  };
  app: {
    slug: string;
    name: string;
    developerName: string;
    subtitle: string;
    description: string;
    iconUrl: string;
    tintColor: string;
    screenshotUrls: string[];
    youtubeTrailers: string[];
    ios: { bundleIdentifier: string } | null;
    android: {
      packageName: string;
      categories: string[];
      license: string | null;
      sourceCodeUrl: string | null;
    } | null;
    windows: { bin: string | null; scoopManifestUrl: string } | null;
    macos: { caskToken: string; appName: string | null; homebrewCaskUrl: string } | null;
    linux: LinuxInfo | null;
  };
  releases: ReleaseItem[];
}

function formatBytes(bytes: string | number): string {
  const n = Number(bytes);
  if (!Number.isFinite(n)) return '-';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i} className="font-semibold text-zinc-100">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={i} className="rounded bg-zinc-800 px-1 py-0.5 text-xs text-indigo-300">{part.slice(1, -1)}</code>;
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      return (
        <a key={i} href={linkMatch[2]} target="_blank" rel="noreferrer" className="text-indigo-400 underline hover:text-indigo-300">
          {linkMatch[1]}
        </a>
      );
    }
    return part;
  });
}

function MarkdownNotes({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  return (
    <div className="space-y-1.5 text-sm text-zinc-300">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        const heading = trimmed.match(/^(#{1,3})\s+(.*)$/);
        if (heading) {
          return (
            <div key={idx} className="font-semibold text-zinc-100 pt-1">
              {renderInlineMarkdown(heading[2])}
            </div>
          );
        }
        const bullet = trimmed.match(/^[-*+]\s+(.*)$/);
        if (bullet) {
          return (
            <div key={idx} className="flex gap-2 pl-1">
              <span className="text-zinc-500">&bull;</span>
              <span>{renderInlineMarkdown(bullet[1])}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineMarkdown(trimmed)}</p>;
      })}
    </div>
  );
}

function TruncatedDescription({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const lines = text.replace(/\r\n/g, '\n').split('\n').filter(Boolean);
  const isLong = text.length > 250 || lines.length > 3;

  return (
    <div className="border-t border-zinc-800/80 pt-5 mt-5">
      <div className={`text-sm text-zinc-300 leading-relaxed transition-all ${!expanded && isLong ? 'line-clamp-3 overflow-hidden max-h-[4.5rem]' : ''}`}>
        <MarkdownNotes content={text} />
      </div>
      {isLong && (
        <button
          onClick={() => setExpanded(!expanded)}
          className="mt-2 text-xs font-semibold text-indigo-400 hover:text-indigo-300 cursor-pointer inline-flex items-center gap-1"
        >
          {expanded ? 'View less...' : 'View more...'}
        </button>
      )}
    </div>
  );
}

function TruncatedNotes({ content }: { content: string }) {
  const [expanded, setExpanded] = useState(false);
  const lines = content.replace(/\r\n/g, '\n').split('\n').filter(Boolean);
  const isLong = lines.length > 3 || content.length > 200;

  return (
    <div className="mt-3 border-t border-zinc-800/70 pt-3">
      <div className={`transition-all ${!expanded && isLong ? 'line-clamp-3 overflow-hidden max-h-[4.5rem]' : ''}`}>
        <MarkdownNotes content={content} />
      </div>
      {isLong && (
        <button
          onClick={() => setExpanded(!expanded)}
          className="mt-2 text-xs font-semibold text-indigo-400 hover:text-indigo-300 cursor-pointer inline-flex items-center gap-1"
        >
          {expanded ? 'View less...' : 'View more...'}
        </button>
      )}
    </div>
  );
}

const PLATFORM_LABELS: Record<string, string> = {
  ios: 'iOS',
  android: 'Android',
  windows: 'Windows',
  macos: 'macOS',
  linux: 'Linux',
};

const PLATFORM_COLORS: Record<string, string> = {
  ios: 'border-blue-500/30 bg-blue-500/10 text-blue-300',
  android: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  windows: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
  macos: 'border-purple-500/30 bg-purple-500/10 text-purple-300',
  linux: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
};

const LINUX_FORMAT_LABELS: Record<LinuxFormat, { label: string; hint: string; icon: string }> = {
  zip: { label: 'ZIP (portable)', hint: 'Unzip and run the included executable.', icon: '🗜️' },
  deb: { label: 'Debian / Ubuntu', hint: 'sudo apt install ./file.deb', icon: '📦' },
  appimage: { label: 'AppImage', hint: 'chmod +x and run directly.', icon: '🧩' },
  flatpak: { label: 'Flatpak', hint: 'Sandboxed install from this store.', icon: '🫧' },
};

export default function AppDetailPage({ slug }: { slug: string }) {
  const [data, setData] = useState<AppDetailData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [platformFilter, setPlatformFilter] = useState<string>('all');
  const [copied, setCopied] = useState<string | null>(null);
  const [activeScreenshot, setActiveScreenshot] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/public/apps/${encodeURIComponent(slug)}`)
      .then(async (r) => {
        if (!r.ok) {
          throw new Error('App not found');
        }
        return r.json();
      })
      .then((d: AppDetailData) => {
        setData(d);
        document.title = `${d.app.name} — ${d.store.name}`;
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load app'));
  }, [slug]);

  const copyText = async (key: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(key);
    setTimeout(() => setCopied(null), 1800);
  };

  if (error) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <p className="text-lg font-semibold text-red-400">{error}</p>
          <a
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Store
          </a>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-400 flex items-center justify-center p-6 text-sm">
        Loading app details...
      </div>
    );
  }

  const { app, store, releases } = data;
  const filteredReleases =
    platformFilter === 'all' ? releases : releases.filter((r) => r.platform === platformFilter);

  const trailers = parseYouTubeTrailers(app.youtubeTrailers || []);

  // Group filtered releases by version
  const releaseGroups = Object.values(
    filteredReleases.reduce<
      Record<
        string,
        {
          version: string;
          title: string;
          description: string;
          created_at: string;
          items: ReleaseItem[];
        }
      >
    >((acc, r) => {
      const key = r.version;
      if (!acc[key]) {
        acc[key] = {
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
  );

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-5xl px-5 py-8">
        <div className="mb-6 flex items-center justify-between">
          <a
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to {store.name}
          </a>
          <a
            href="/docs"
            className="text-xs text-zinc-400 hover:text-zinc-200"
          >
            Docs
          </a>
        </div>

        {/* App Header */}
        <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6 mb-8 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            {app.iconUrl ? (
              <img
                src={app.iconUrl}
                alt={app.name}
                className="h-20 w-20 rounded-2xl border border-zinc-800 bg-zinc-950 object-cover shrink-0 shadow-md"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-950 text-zinc-500 shrink-0">
                <Smartphone className="h-8 w-8" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{app.name}</h1>
              <p className="text-sm text-zinc-400 mt-0.5">{app.developerName}</p>
              {app.subtitle && <p className="mt-2 text-sm text-zinc-300">{app.subtitle}</p>}
            </div>
          </div>

          {app.description && <TruncatedDescription text={app.description} />}

          {/* Metadata pills */}
          <div className="mt-5 flex flex-wrap gap-2 text-xs">
            {app.ios && (
              <span className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-zinc-300">
                iOS Bundle: <code className="text-blue-300">{app.ios.bundleIdentifier}</code>
              </span>
            )}
            {app.android && (
              <span className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-zinc-300">
                Android Package: <code className="text-emerald-300">{app.android.packageName}</code>
              </span>
            )}
            {app.android?.license && (
              <span className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-zinc-300">
                License: {app.android.license}
              </span>
            )}
            {app.android?.sourceCodeUrl && (
              <a
                href={app.android.sourceCodeUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-indigo-300 hover:bg-zinc-900"
              >
                Source Code <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </section>

        {/* YouTube Trailers & Screenshots Media Showcase */}
        {(trailers.length > 0 || app.screenshotUrls.length > 0) && (
          <section className="mb-8 space-y-6">
            {trailers.length > 0 && (
              <div>
                <h2 className="text-base font-semibold mb-3 flex items-center gap-2">
                  <Play className="h-4 w-4 text-rose-500 fill-rose-500" /> Trailers &amp; Videos
                </h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  {trailers.map((tr, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl border border-zinc-800 bg-zinc-900/80 overflow-hidden aspect-video shadow-xl"
                    >
                      <iframe
                        className="w-full h-full"
                        src={tr.embedUrl}
                        title={`${app.name} trailer ${idx + 1}`}
                        frameBorder="0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        loading="lazy"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {app.screenshotUrls.length > 0 && (
              <div>
                <h2 className="text-base font-semibold mb-3">Screenshots (Click to expand)</h2>
                <div className="flex gap-4 overflow-x-auto pb-3 pt-1 scrollbar-thin">
                  {app.screenshotUrls.map((url, idx) => (
                    <img
                      key={idx}
                      src={url}
                      alt={`${app.name} screenshot ${idx + 1}`}
                      onClick={() => setActiveScreenshot(url)}
                      className="h-72 rounded-2xl border border-zinc-800/80 bg-zinc-900 object-cover shrink-0 shadow-lg hover:border-indigo-500/50 hover:scale-[1.01] transition-all cursor-pointer"
                    />
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Package Manager Quick Install */}
        {(app.windows || app.macos || app.linux) && (
          <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5 mb-8 space-y-3 shadow-xl">
            <h2 className="text-base font-semibold">Package Manager Install</h2>
            {app.windows && (
              <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2">
                <span className="text-xs font-medium text-sky-300 shrink-0">Windows (Scoop):</span>
                <code className="flex-1 overflow-x-auto text-xs text-zinc-300 whitespace-nowrap">
                  scoop bucket add {store.bucketName || 'storefront'} {store.baseUrl}/scoop/bucket.git; scoop install {store.bucketName || 'storefront'}/{app.slug}
                </code>
                <button
                  onClick={() =>
                    copyText(
                      'scoop',
                      `scoop bucket add ${store.bucketName || 'storefront'} ${store.baseUrl}/scoop/bucket.git; scoop install ${store.bucketName || 'storefront'}/${app.slug}`
                    )
                  }
                  className="shrink-0 inline-flex items-center gap-1 rounded bg-zinc-800 px-2 py-1 text-xs text-zinc-200 hover:bg-zinc-700 cursor-pointer"
                >
                  {copied === 'scoop' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  {copied === 'scoop' ? 'Copied' : 'Copy'}
                </button>
              </div>
            )}
            {app.macos && (
              <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2">
                <span className="text-xs font-medium text-purple-300 shrink-0">macOS (Homebrew):</span>
                <code className="flex-1 overflow-x-auto text-xs text-zinc-300 whitespace-nowrap">
                  curl -fsSL {store.baseUrl}/homebrew/install/{app.macos.caskToken}.sh | bash
                </code>
                <button
                  onClick={() =>
                    copyText(
                      'brew',
                      `curl -fsSL ${store.baseUrl}/homebrew/install/${app.macos!.caskToken}.sh | bash`
                    )
                  }
                  className="shrink-0 inline-flex items-center gap-1 rounded bg-zinc-800 px-2 py-1 text-xs text-zinc-200 hover:bg-zinc-700 cursor-pointer"
                >
                  {copied === 'brew' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  {copied === 'brew' ? 'Copied' : 'Copy'}
                </button>
              </div>
            )}
            {app.linux && (
              <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2">
                <span className="text-xs font-medium text-amber-300 shrink-0">Linux (APT):</span>
                <code className="flex-1 overflow-x-auto text-xs text-zinc-300 whitespace-nowrap">
                  {`curl -fsSL ${store.baseUrl}/apt/setup.sh | sudo bash && sudo apt install -y ${app.linux.packageName}`}
                </code>
                <button
                  onClick={() =>
                    copyText(
                      'apt',
                      `curl -fsSL ${store.baseUrl}/apt/setup.sh | sudo bash && sudo apt install -y ${app.linux!.packageName}`
                    )
                  }
                  className="shrink-0 inline-flex items-center gap-1 rounded bg-zinc-800 px-2 py-1 text-xs text-zinc-200 hover:bg-zinc-700 cursor-pointer"
                >
                  {copied === 'apt' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  {copied === 'apt' ? 'Copied' : 'Copy'}
                </button>
              </div>
            )}
            {app.linux?.flatpak && (
              <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2">
                <span className="text-xs font-medium text-amber-300 shrink-0">Linux (Flatpak):</span>
                <code className="flex-1 overflow-x-auto text-xs text-zinc-300 whitespace-nowrap">
                  {`curl -fsSL ${app.linux.flatpak.installUrl} | bash`}
                </code>
                <button
                  onClick={() =>
                    copyText('flatpak', `curl -fsSL ${app.linux!.flatpak!.installUrl} | bash`)
                  }
                  className="shrink-0 inline-flex items-center gap-1 rounded bg-zinc-800 px-2 py-1 text-xs text-zinc-200 hover:bg-zinc-700 cursor-pointer"
                >
                  {copied === 'flatpak' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  {copied === 'flatpak' ? 'Copied' : 'Copy'}
                </button>
              </div>
            )}
          </section>
        )}

        {/* Linux Formats */}
        {app.linux && Object.values(app.linux.formats).some((f) => f && f.status === 'ready') && (
          <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5 mb-8 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <h2 className="text-base font-semibold">Linux Downloads</h2>
              <span className="text-xs text-zinc-500">
                Every Linux upload is converted into all of these formats automatically.
              </span>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {(Object.keys(LINUX_FORMAT_LABELS) as LinuxFormat[]).map((format) => {
                const build = app.linux?.formats[format];
                if (!build || build.status !== 'ready') return null;
                const info = LINUX_FORMAT_LABELS[format];
                return (
                  <div
                    key={format}
                    className="flex items-start justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-medium text-zinc-100">
                        <span>{info.icon}</span>
                        {info.label}
                      </div>
                      <p className="mt-1 text-xs text-zinc-400">{info.hint}</p>
                      <p className="mt-1 text-[11px] text-zinc-500 break-all">
                        {build.fileName} &bull; {formatBytes(build.fileSize)}
                      </p>
                    </div>
                    <a
                      href={build.url}
                      className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/25 transition"
                    >
                      <Download className="h-3.5 w-3.5" /> Get
                    </a>
                  </div>
                );
              })}
            </div>
            {app.linux.flatpak && (
              <p className="mt-3 text-xs text-zinc-500">
                Flatpak ref:{' '}
                <a
                  href={app.linux.flatpak.refUrl}
                  className="text-indigo-300 hover:text-indigo-200 underline break-all"
                >
                  {app.linux.flatpak.refUrl}
                </a>
              </p>
            )}
          </section>
        )}

        {/* All Releases Grouped by Version */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Package className="h-4 w-4 text-indigo-400" />
              Releases ({releaseGroups.length} versions)
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {['all', 'ios', 'android', 'windows', 'macos', 'linux'].map((p) => (
                <button
                  key={p}
                  onClick={() => setPlatformFilter(p)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                    platformFilter === p
                      ? 'bg-indigo-600 text-white'
                      : 'border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {p === 'all' ? 'All Platforms' : PLATFORM_LABELS[p]}
                </button>
              ))}
            </div>
          </div>

          {releaseGroups.length === 0 ? (
            <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-8 text-center text-sm text-zinc-400">
              No releases found for this filter.
            </div>
          ) : (
            <div className="space-y-4">
              {releaseGroups.map((group) => (
                <div
                  key={group.version}
                  className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5 shadow-xl space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-3">
                    <div className="flex items-center gap-2.5">
                      <span className="rounded-full bg-indigo-500/20 border border-indigo-500/40 px-3 py-0.5 text-xs font-semibold text-indigo-300">
                        {group.title}
                      </span>
                      <span className="text-xs text-zinc-400">v{group.version}</span>
                    </div>
                    <span className="text-xs text-zinc-500">
                      {new Date(group.created_at).toLocaleString()}
                    </span>
                  </div>

                  {group.description && <TruncatedNotes content={group.description} />}

                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 pt-2">
                    {group.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3"
                      >
                        <div className="min-w-0">
                          <span
                            className={`inline-block rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              PLATFORM_COLORS[item.platform] || 'border-zinc-700 bg-zinc-800 text-zinc-300'
                            }`}
                          >
                            {PLATFORM_LABELS[item.platform] || item.platform}
                          </span>
                          <p className="mt-1 text-xs font-mono text-zinc-300 truncate">{item.file_name}</p>
                          <p className="text-[11px] text-zinc-500">{formatBytes(item.file_size)}</p>
                        </div>
                        <a
                          href={`/api/public/releases/${item.id}/download`}
                          className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 transition"
                        >
                          <Download className="h-3 w-3" /> Get
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Screenshot Lightbox Modal */}
      {activeScreenshot && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4 backdrop-blur-md cursor-pointer"
          onClick={() => setActiveScreenshot(null)}
        >
          <div
            className="relative max-w-6xl max-h-[92vh] overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setActiveScreenshot(null)}
              className="absolute top-4 right-4 z-10 rounded-full bg-zinc-900/80 border border-zinc-700 p-2 text-zinc-300 hover:text-white hover:bg-zinc-800 cursor-pointer shadow-lg transition"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={activeScreenshot}
              alt="Enlarged screenshot detail"
              className="max-h-[85vh] max-w-full rounded-xl object-contain mx-auto"
            />
          </div>
        </div>
      )}
    </div>
  );
}
