import { Upload } from 'lucide-react';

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
  notify: boolean;
}

interface AppItem {
  slug: string;
  name: string;
}

export function NewsTab({
  news,
  apps,
  newsTitle,
  setNewsTitle,
  newsCaption,
  setNewsCaption,
  newsIdentifier,
  setNewsIdentifier,
  newsDate,
  setNewsDate,
  newsTint,
  setNewsTint,
  newsImage,
  setNewsImage,
  newsUrl,
  setNewsUrl,
  newsAppSlug,
  setNewsAppSlug,
  newsNotify,
  setNewsNotify,
  uploadImage,
  notify,
  loadAll,
}: {
  news: NewsItem[];
  apps: AppItem[];
  newsTitle: string;
  setNewsTitle: (s: string) => void;
  newsCaption: string;
  setNewsCaption: (s: string) => void;
  newsIdentifier: string;
  setNewsIdentifier: (s: string) => void;
  newsDate: string;
  setNewsDate: (s: string) => void;
  newsTint: string;
  setNewsTint: (s: string) => void;
  newsImage: string;
  setNewsImage: (s: string) => void;
  newsUrl: string;
  setNewsUrl: (s: string) => void;
  newsAppSlug: string;
  setNewsAppSlug: (s: string) => void;
  newsNotify: boolean;
  setNewsNotify: (b: boolean) => void;
  uploadImage: (f: File) => Promise<string>;
  notify: (msg: string) => void;
  loadAll: () => void;
}) {
  return (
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
  );
}
