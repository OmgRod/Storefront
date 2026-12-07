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

export function AppCard({ app, onSelect }: { app: CatalogApp; onSelect: (app: CatalogApp) => void }) {
  const latestRelease = app.ios?.latest || app.android?.latest || app.windows?.latest || app.macos?.latest || app.linux?.latest;

  return (
    <div
      onClick={() => onSelect(app)}
      className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-4 flex flex-col cursor-pointer transition hover:border-zinc-600 hover:bg-zinc-900"
    >
      <div className="flex items-start gap-3.5 mb-3">
        {app.iconUrl ? (
          <img
            src={app.iconUrl}
            alt=""
            className="h-12 w-12 rounded-xl border border-zinc-800 object-cover bg-zinc-950 flex-shrink-0"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />
        ) : (
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-400 flex-shrink-0 font-bold text-lg">
            {app.name.charAt(0)}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-sm text-zinc-100 truncate">{app.name}</h3>
          <p className="text-xs text-zinc-400 truncate">{app.developerName}</p>
          {latestRelease && (
            <span className="inline-block mt-1 text-[11px] font-medium text-indigo-400 bg-indigo-600/10 border border-indigo-500/20 px-2 py-0.5 rounded">
              v{latestRelease.version}
            </span>
          )}
        </div>
      </div>
      <p className="text-xs text-zinc-400 line-clamp-2 mb-4 flex-1">{app.subtitle || app.description}</p>
      <div className="flex items-center justify-between pt-3 border-t border-zinc-800/80 text-xs font-medium text-zinc-300">
        <span className="text-indigo-400 hover:underline">View & Install</span>
        <span className="text-zinc-500">
          {[
            app.ios ? 'iOS' : null,
            app.android ? 'Android' : null,
            app.windows ? 'Windows' : null,
            app.macos ? 'macOS' : null,
            app.linux ? 'Linux' : null,
          ]
            .filter(Boolean)
            .join(' • ')}
        </span>
      </div>
    </div>
  );
}
