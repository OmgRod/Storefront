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
}

export function NewsCard({ item }: { item: NewsItem }) {
  return (
    <div
      onClick={() => {
        window.location.href = `/news/${encodeURIComponent(item.identifier)}`;
      }}
      className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 overflow-hidden flex flex-col cursor-pointer transition hover:border-zinc-600"
    >
      {item.image_url && (
        <img src={item.image_url} alt="" className="h-36 w-full object-cover bg-zinc-950" />
      )}
      <div className="p-4 flex-1 flex flex-col">
        <div className="text-[11px] text-zinc-500 mb-1">{item.date}</div>
        <h3 className="font-semibold text-sm text-zinc-100">{item.title}</h3>
        <p className="mt-1 text-xs text-zinc-400 flex-1">{item.caption}</p>
        <div className="mt-3 flex gap-3 items-center" onClick={(e) => e.stopPropagation()}>
          {item.app_slug && (
            <a
              href={`/apps/${encodeURIComponent(item.app_slug)}`}
              className="text-xs font-medium text-indigo-400 hover:underline"
            >
              View App
            </a>
          )}
          <a
            href={`/news/${encodeURIComponent(item.identifier)}`}
            className="text-xs font-medium text-zinc-300 hover:underline"
          >
            Read Details →
          </a>
        </div>
      </div>
    </div>
  );
}
