import { useEffect, useState } from 'react';
import { ArrowLeft, ExternalLink, Smartphone, Newspaper } from 'lucide-react';

interface NewsItem {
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
  created_at: string;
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
    <div className="mt-4 space-y-2 text-sm text-zinc-300 border-t border-zinc-800/80 pt-4">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1.5" />;
        const heading = trimmed.match(/^(#{1,3})\s+(.*)$/);
        if (heading) {
          return (
            <div key={idx} className="font-semibold text-zinc-100 pt-2 text-base">
              {renderInlineMarkdown(heading[2])}
            </div>
          );
        }
        const bullet = trimmed.match(/^[-*+]\s+(.*)$/);
        if (bullet) {
          return (
            <div key={idx} className="flex gap-2 pl-1">
              <span className="text-indigo-400">&bull;</span>
              <span>{renderInlineMarkdown(bullet[1])}</span>
            </div>
          );
        }
        return <p key={idx} className="leading-relaxed">{renderInlineMarkdown(trimmed)}</p>;
      })}
    </div>
  );
}

interface NewsData {
  store: {
    baseUrl: string;
    name: string;
    iconUrl: string;
    altstoreUrl: string;
  };
  news: NewsItem;
}

export default function NewsDetailPage({ identifier }: { identifier: string }) {
  const [data, setData] = useState<NewsData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/public/news/${encodeURIComponent(identifier)}`)
      .then((r) => {
        if (!r.ok) throw new Error('News article not found');
        return r.json();
      })
      .then((res: NewsData) => {
        setData(res);
        document.title = `${res.news.title} — ${res.store.name}`;
      })
      .catch((err) => setError(err.message));
  }, [identifier]);

  if (error) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl border border-zinc-800 bg-zinc-900 p-8 text-center">
          <Newspaper className="mx-auto h-10 w-10 text-zinc-500 mb-3" />
          <h2 className="text-lg font-semibold mb-1">Article Not Found</h2>
          <p className="text-sm text-zinc-400 mb-6">{error}</p>
          <a
            href="/"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 transition"
          >
            <ArrowLeft className="h-4 w-4" /> Return to Store
          </a>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center">
        <p className="text-sm text-zinc-500 animate-pulse">Loading article...</p>
      </div>
    );
  }

  const { store, news } = data;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-3xl px-5 py-8">
        <header className="flex items-center justify-between border-b border-zinc-800/80 pb-5 mb-8">
          <div className="flex items-center gap-3">
            {store.iconUrl ? (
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
            <span className="text-lg font-semibold tracking-tight">{store.name}</span>
          </div>

          <a
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Store
          </a>
        </header>

        <article className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 overflow-hidden shadow-xl">
          {news.image_url && (
            <div className="w-full max-h-96 overflow-hidden bg-zinc-950 border-b border-zinc-800/80">
              <img src={news.image_url} alt="" className="w-full h-full object-cover" />
            </div>
          )}
          <div className="p-6 sm:p-8">
            <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium text-zinc-400 bg-zinc-800/60 px-2.5 py-1 rounded-md">
                  {news.date}
                </span>
                {news.tint_color && (
                  <span
                    className="inline-block h-3 w-3 rounded-full"
                    style={{ backgroundColor: news.tint_color }}
                    title={`Tint Color: ${news.tint_color}`}
                  />
                )}
              </div>
              {news.app_slug && (
                <a
                  href={`/apps/${encodeURIComponent(news.app_slug)}`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-400 bg-indigo-600/10 border border-indigo-500/20 px-3 py-1 rounded-full hover:bg-indigo-600/20 transition"
                >
                  <Smartphone className="h-3.5 w-3.5" /> Associated App: {news.app_slug}
                </a>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-100 mb-4">
              {news.title}
            </h1>

            <div className="prose prose-invert max-w-none text-zinc-300 text-base leading-relaxed whitespace-pre-wrap mb-4">
              {news.caption}
            </div>

            {news.content && <MarkdownNotes content={news.content} />}

            <div className="flex flex-wrap gap-3 pt-6 border-t border-zinc-800">
              {news.app_slug && (
                <a
                  href={`/apps/${encodeURIComponent(news.app_slug)}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 transition"
                >
                  <Smartphone className="h-4 w-4" /> View App Details
                </a>
              )}
              {store.altstoreUrl && (
                <>
                  <a
                    href={`altstore://source?url=${encodeURIComponent(store.altstoreUrl)}`}
                    className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-700 transition"
                  >
                    <ExternalLink className="h-4 w-4" /> Add Source to AltStore
                  </a>
                  <a
                    href={`sidestore://source?url=${encodeURIComponent(store.altstoreUrl)}`}
                    className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-700 transition"
                  >
                    <ExternalLink className="h-4 w-4" /> Add Source to SideStore
                  </a>
                </>
              )}
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
