import React from 'react';
import { Smartphone } from 'lucide-react';

interface PublicHeaderProps {
  storeName?: string;
  iconUrl?: string;
  loggedIn?: boolean;
}

export function PublicHeader({ storeName, iconUrl, loggedIn }: PublicHeaderProps) {
  return (
    <header className="flex items-center justify-between border-b border-zinc-800/80 pb-5">
      <a href="/" className="flex items-center gap-3 hover:opacity-90 transition">
        {iconUrl ? (
          <img
            src={iconUrl}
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
        <span className="text-lg font-semibold tracking-tight text-zinc-100">
          {storeName ?? 'Storefront'}
        </span>
      </a>

      <div className="flex items-center gap-2">
        <a
          href="/docs"
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white transition"
        >
          Docs
        </a>
        {loggedIn && (
          <a
            href="/admin"
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800 transition"
          >
            Dashboard
          </a>
        )}
      </div>
    </header>
  );
}
