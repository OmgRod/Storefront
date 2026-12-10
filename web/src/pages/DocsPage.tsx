import { ArrowLeft, BookOpen, Terminal, Upload, Key, Smartphone, Monitor } from 'lucide-react';
import { Footer } from '../components/Footer';

export default function DocsPage() {
  const origin = window.location.origin;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <div className="mx-auto max-w-4xl px-5 py-8 flex-1 w-full">
        <header className="flex items-center justify-between border-b border-zinc-800/80 pb-5 mb-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-400">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight">Storefront Documentation</h1>
              <p className="text-xs text-zinc-400">Guides for admins, CI/CD, and package managers</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Store
            </a>
            <a
              href="/admin"
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
            >
              Dashboard
            </a>
          </div>
        </header>

        <div className="space-y-8">
          <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-6">
            <div className="flex items-center gap-2 text-indigo-400 mb-2">
              <Smartphone className="h-4 w-4" />
              <h2 className="text-base font-semibold text-zinc-100">1. Creating &amp; Updating Apps</h2>
            </div>
            <p className="text-sm text-zinc-400 leading-relaxed">
              In the <a href="/admin" className="text-indigo-400 underline">Admin Dashboard</a> under the{' '}
              <strong className="text-zinc-200">Apps</strong> tab:
            </p>
            <ul className="mt-3 list-disc list-inside space-y-1.5 text-sm text-zinc-400">
              <li>
                <strong className="text-zinc-200">Slug:</strong> A unique lowercase identifier (e.g.{' '}
                <code className="text-zinc-200">my-app</code>). Used in URLs like{' '}
                <code className="text-zinc-200">/scoop/my-app.json</code>.
              </li>
              <li>
                <strong className="text-zinc-200">Mobile (iOS / Android):</strong> Enter an iOS Bundle ID to enable
                AltStore/SideStore, or an Android Package Name to enable F-Droid. Leave blank to disable.
              </li>
              <li>
                <strong className="text-zinc-200">Desktop (Windows / macOS / Linux):</strong> Check the platform box
                to enable Scoop, Homebrew Cask, APT, and Flatpak generation for that app. Linux apps also accept an
                optional Flatpak ID, executable name, summary, and package dependencies.
              </li>
              <li>
                <strong className="text-zinc-200">Editing:</strong> Click <strong className="text-zinc-200">Edit</strong>{' '}
                on any app card to load its fields into the form, make changes, and click{' '}
                <strong className="text-zinc-200">Update App</strong>.
              </li>
            </ul>
          </section>

          <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-6">
            <div className="flex items-center gap-2 text-emerald-400 mb-2">
              <Upload className="h-4 w-4" />
              <h2 className="text-base font-semibold text-zinc-100">2. Publishing Releases (File or External URL)</h2>
            </div>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Under <strong className="text-zinc-200">Publish Release</strong>, you can either upload a binary directly
              or link an external URL (such as a GitHub Release asset):
            </p>
            <ul className="mt-3 list-disc list-inside space-y-1.5 text-sm text-zinc-400">
              <li>
                <strong className="text-zinc-200">External URL:</strong> Storefront fetches the remote file once to
                compute its SHA-256 hash and file size. For iOS, Windows, macOS, and Linux, users are redirected
                directly to the external URL. For Android, the APK is cached in <code className="text-zinc-200">fdroid/repo</code>{' '}
                so F-Droid can sign and index it.
              </li>
              <li>
                <strong className="text-zinc-200">Direct Upload:</strong> Files are stored on your Storefront server
                and served via <code className="text-zinc-200">/api/public/releases/:id/download</code>.
              </li>
            </ul>
          </section>

          <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-6">
            <div className="flex items-center gap-2 text-amber-400 mb-2">
              <Upload className="h-4 w-4" />
              <h2 className="text-base font-semibold text-zinc-100">2b. Linux Formats &amp; Flatpak</h2>
            </div>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Upload any supported Linux artifact and Storefront produces all four formats automatically:
            </p>
            <ul className="mt-3 list-disc list-inside space-y-1.5 text-sm text-zinc-400">
              <li>
                <strong className="text-zinc-200">Normal form:</strong> a ZIP containing an executable and any libraries
                or assets alongside it in the same folder.
              </li>
              <li>
                <strong className="text-zinc-200">Other inputs:</strong> <code className="text-zinc-200">.deb</code>,{' '}
                <code className="text-zinc-200">.AppImage</code>, and <code className="text-zinc-200">.flatpak</code>{' '}
                uploads are unpacked, normalized, and rebuilt as ZIP, DEB, AppImage, and Flatpak.
              </li>
              <li>
                <strong className="text-zinc-200">Metadata:</strong> names, descriptions, icons, package IDs, and
                categories come from the app record in the database, with optional per-app overrides in the admin form.
              </li>
              <li>
                <strong className="text-zinc-200">Flatpak repository:</strong> generated apps are exported into a live
                OSTree repository served from <code className="text-zinc-200">/flatpak/repo/</code>, with a
                <code className="text-zinc-200"> .flatpakref</code> and install script per app.
              </li>
            </ul>
            <pre className="mt-3 rounded-lg bg-zinc-950 border border-zinc-800 p-3 text-xs text-zinc-300 overflow-x-auto">
              {`curl -fsSL ${origin}/flatpak/install/<app-slug>.sh | bash\n# or\nflatpak install ${origin}/flatpak/<app-slug>.flatpakref`}
            </pre>
          </section>

          <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-6">
            <div className="flex items-center gap-2 text-sky-400 mb-2">
              <Monitor className="h-4 w-4" />
              <h2 className="text-base font-semibold text-zinc-100">3. Package Manager Endpoints</h2>
            </div>
            <div className="mt-3 space-y-3 text-sm text-zinc-400">
              <div>
                <strong className="text-sky-300">Windows (Scoop):</strong>
                <pre className="mt-1 rounded-lg bg-zinc-950 border border-zinc-800 p-3 text-xs text-zinc-300 overflow-x-auto">
                  {`scoop bucket add storefront ${origin}/scoop/bucket.git\nscoop install storefront/<app-slug>`}
                </pre>
              </div>
              <div>
                <strong className="text-purple-300">macOS (Homebrew Cask):</strong>
                <pre className="mt-1 rounded-lg bg-zinc-950 border border-zinc-800 p-3 text-xs text-zinc-300 overflow-x-auto">
                  {`curl -fsSL ${origin}/homebrew/install/<cask-token>.sh | bash`}
                </pre>
              </div>
              <div>
                <strong className="text-amber-300">Linux (APT):</strong>
                <pre className="mt-1 rounded-lg bg-zinc-950 border border-zinc-800 p-3 text-xs text-zinc-300 overflow-x-auto">
                  {`curl -fsSL ${origin}/apt/setup.sh | sudo bash\nsudo apt install -y <package-name>`}
                </pre>
              </div>
              <div>
                <strong className="text-amber-300">Linux (Flatpak):</strong>
                <pre className="mt-1 rounded-lg bg-zinc-950 border border-zinc-800 p-3 text-xs text-zinc-300 overflow-x-auto">
                  {`curl -fsSL ${origin}/flatpak/install/<app-slug>.sh | bash`}
                </pre>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-6">
            <div className="flex items-center gap-2 text-amber-400 mb-2">
              <Key className="h-4 w-4" />
              <h2 className="text-base font-semibold text-zinc-100">4. CI/CD &amp; API Keys</h2>
            </div>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Generate scoped API keys under the <strong className="text-zinc-200">API Keys</strong> tab, then publish
              from CI using <code className="text-zinc-200">POST {origin}/api/v1/releases</code> with either{' '}
              <code className="text-zinc-200">multipart/form-data</code> or JSON (<code className="text-zinc-200">externalUrl</code>):
            </p>
            <pre className="mt-3 rounded-lg bg-zinc-950 border border-zinc-800 p-3 text-xs text-zinc-300 overflow-x-auto">
              {`curl -X POST ${origin}/api/v1/releases \\\n  -H "Authorization: Bearer <API_KEY>" \\\n  -H "Content-Type: application/json" \\\n  -d '{"appSlug":"my-app","platform":"windows","version":"1.0.0","externalUrl":"https://example.com/app.zip"}'`}
            </pre>
          </section>

          <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-6">
            <div className="flex items-center gap-2 text-zinc-300 mb-2">
              <Terminal className="h-4 w-4" />
              <h2 className="text-base font-semibold text-zinc-100">5. Repo Refresh &amp; Cron</h2>
            </div>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Scoop, Homebrew, and APT endpoints are generated live from the database. You can trigger a full refresh
              or configure an automatic cron interval from the <strong className="text-zinc-200">Overview</strong> tab
              in the Admin Dashboard.
            </p>
          </section>
        </div>
      </div>
      <Footer />
    </div>
  );
}
