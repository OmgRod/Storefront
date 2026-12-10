import { useEffect, useState } from 'react';
import { AdminSidebar } from '../../components/AdminSidebar';
import LoginPage from '../LoginPage';
import { Newspaper, Trash2, Upload } from 'lucide-react';

export default function AdminNewsPage() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [news, setNews] = useState<any[]>([]);
  const [apps, setApps] = useState<any[]>([]);
  const [toast, setToast] = useState<string | null>(null);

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

    const [nw, ap] = await Promise.all([
      fetch('/api/admin/news').then((r) => r.json()),
      fetch('/api/admin/apps').then((r) => r.json()),
    ]);
    setNews(nw.news || []);
    setApps(ap.apps || []);
  };

  useEffect(() => {
    loadData();
  }, []);

  const uploadImage = async (file: File): Promise<string> => {
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/api/admin/uploads', { method: 'POST', body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Upload failed');
    return data.url;
  };

  const handleSaveNews = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/news', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: newsTitle,
        caption: newsCaption,
        content: newsContent,
        identifier: newsIdentifier.trim() || undefined,
        date: newsDate,
        tintColor: newsTint,
        imageUrl: newsImage,
        url: newsUrl,
        appSlug: newsAppSlug || undefined,
        notify: newsNotify,
      }),
    });
    if (res.ok) {
      notify('News item published');
      setNewsTitle('');
      setNewsCaption('');
      setNewsContent('');
      setNewsIdentifier('');
      setNewsTint('');
      setNewsImage('');
      setNewsUrl('');
      setNewsAppSlug('');
      setNewsNotify(false);
      loadData();
    } else {
      notify('Failed to publish news');
    }
  };

  if (isAuthenticated === false) {
    return <LoginPage />;
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col md:flex-row">
      <AdminSidebar
        currentTab="news"
        appCount={apps.length}
        onLogout={async () => {
          await fetch('/api/auth/logout', { method: 'POST' });
          window.location.href = '/login';
        }}
      />

      <main className="flex-1 p-6 md:p-10 overflow-y-auto max-w-5xl">
        <header className="flex items-center justify-between pb-6 mb-8 border-b border-zinc-800/80">
          <div>
            <h2 className="text-xl font-bold tracking-tight">News &amp; Announcements</h2>
            <p className="text-xs text-zinc-400">Publish store announcements, release notes, and updates.</p>
          </div>
        </header>

        <div className="space-y-8">
          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6 shadow-xl">
            <h3 className="text-sm font-semibold text-zinc-100 mb-4">Publish News Item</h3>
            <form onSubmit={handleSaveNews} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Title *</label>
                  <input
                    required
                    value={newsTitle}
                    onChange={(e) => setNewsTitle(e.target.value)}
                    placeholder="Announcement Title"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Identifier / Slug</label>
                  <input
                    value={newsIdentifier}
                    onChange={(e) => setNewsIdentifier(e.target.value)}
                    placeholder="my-announcement (optional)"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-zinc-400">Caption / Summary *</label>
                <input
                  required
                  value={newsCaption}
                  onChange={(e) => setNewsCaption(e.target.value)}
                  placeholder="Short summary..."
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-zinc-400">Content (Markdown supported)</label>
                <textarea
                  rows={4}
                  value={newsContent}
                  onChange={(e) => setNewsContent(e.target.value)}
                  placeholder="Full markdown article..."
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Date *</label>
                  <input
                    required
                    type="date"
                    value={newsDate}
                    onChange={(e) => setNewsDate(e.target.value)}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Associated App</label>
                  <select
                    value={newsAppSlug}
                    onChange={(e) => setNewsAppSlug(e.target.value)}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  >
                    <option value="">None (General News)</option>
                    {apps.map((a) => (
                      <option key={a.slug} value={a.slug}>{a.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Tint Color (hex)</label>
                  <input
                    value={newsTint}
                    onChange={(e) => setNewsTint(e.target.value)}
                    placeholder="#4F46E5"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-zinc-400">Banner Image URL</label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={newsImage}
                    onChange={(e) => setNewsImage(e.target.value)}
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
                          setNewsImage(url);
                          notify('Banner uploaded');
                        } catch (err: unknown) {
                          notify(err instanceof Error ? err.message : 'Upload failed');
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              <div>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-5 py-2.5 text-xs font-medium text-white hover:bg-indigo-500 cursor-pointer"
                >
                  Publish Announcement
                </button>
              </div>
            </form>
          </div>

          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6 shadow-xl">
            <h3 className="text-sm font-semibold text-zinc-100 mb-4">Published News ({news.length})</h3>
            <div className="space-y-3">
              {news.map((item) => (
                <div key={item.id} className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 p-3.5">
                  <div>
                    <h4 className="text-sm font-semibold text-zinc-100">{item.title}</h4>
                    <p className="text-[11px] text-zinc-400">{item.date} &bull; {item.caption}</p>
                  </div>
                  <button
                    onClick={async () => {
                      if (!confirm(`Delete news item ${item.title}?`)) return;
                      const r = await fetch(`/api/admin/news/${item.id}`, { method: 'DELETE' });
                      if (r.ok) {
                        notify('News deleted');
                        loadData();
                      } else {
                        notify('Failed to delete news');
                      }
                    }}
                    className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {news.length === 0 && <p className="text-xs text-zinc-500 italic">No news published yet.</p>}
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
