import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  Package,
  Smartphone,
} from 'lucide-react';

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
    <div className="mt-3 space-y-1.5 text-sm text-zinc-300 border-t border-zinc-800/70 pt-3">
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
        <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6 mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            {app.iconUrl ? (
              <img
                src={app.iconUrl}
                alt={app.name}
                className="h-20 w-20 rounded-2xl border border-zinc-800 bg-zinc-950 object-cover shrink-0"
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

          {app.description && (
            <p className="mt-5 whitespace-pre-line text-sm text-zinc-300 leading-relaxed border-t border-zinc-800/80 pt-5">
              {app.description}
            </p>
          )}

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

        {/* Screenshots */}
        {app.screenshotUrls.length > 0 && (
          <section className="mb-8">
            <h2 className="text-base font-semibold mb-3">Screenshots</h2>
            <div className="flex gap-3 overflow-x-auto pb-2">
              {app.screenshotUrls.map((url, idx) => (
                <img
                  key={idx}
                  src={url}
                  alt={`${app.name} screenshot ${idx + 1}`}
                  className="h-64 rounded-xl border border-zinc-800 bg-zinc-900 object-cover shrink-0"
                />
              ))}
            </div>
          </section>
        )}

        {/* Package Manager Quick Install */}
        {(app.windows || app.macos || app.linux) && (
          <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5 mb-8 space-y-3">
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
          <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5 mb-8">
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
                        {build.fileName} · {formatBytes(build.fileSize)}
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

        {/* All Releases */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Package className="h-4 w-4 text-indigo-400" />
              All Releases ({filteredReleases.length})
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
                  {p === 'all' ? 'All' : PLATFORM_LABELS[p]}
                </button>
              ))}
            </div>
          </div>

          {filteredReleases.length === 0 ? (
            <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-8 text-center text-sm text-zinc-400">
              No releases found for this filter.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredReleases.map((rel) => (
                <div
                  key={rel.id}
                  className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                            PLATFORM_COLORS[rel.platform] || 'border-zinc-700 bg-zinc-800 text-zinc-300'
                          }`}
                        >
                          {PLATFORM_LABELS[rel.platform] || rel.platform}
                        </span>
                        <span className="font-semibold text-zinc-100">
                          {rel.title || `v${rel.version}`}
                        </span>
                        <span className="text-xs text-zinc-400">v{rel.version}</span>
                        {rel.version_code !== null && (
                          <span className="text-xs text-zinc-500">(code {rel.version_code})</span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-zinc-400">
                        {new Date(rel.created_at).toLocaleString()} &bull; {rel.file_name} &bull;{' '}
                        {formatBytes(rel.file_size)}
                      </p>
                    </div>

                    <a
                      href={`/api/public/releases/${rel.id}/download`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500 transition shrink-0"
                    >
                      <Download className="h-3.5 w-3.5" /> Download
                    </a>
                  </div>

                  {rel.description && <MarkdownNotes content={rel.description} />}

                  <div className="mt-3 text-[11px] text-zinc-500 break-all">
                    SHA-256: <code>{rel.sha256}</code>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
