import React from 'react';
import { LayoutGrid, Package, Rocket, Newspaper, Key, Settings, ExternalLink, LogOut } from 'lucide-react';

export type AdminTab = 'overview' | 'apps' | 'releases' | 'news' | 'keys' | 'settings';

interface AdminSidebarProps {
  currentTab: AdminTab;
  onSelectTab?: (tab: AdminTab) => void;
  appCount?: number;
  releaseCount?: number;
  onLogout: () => void;
}

export function AdminSidebar({
  currentTab,
  onSelectTab,
  appCount = 0,
  releaseCount = 0,
  onLogout,
}: AdminSidebarProps) {
  const navItems: Array<{ id: AdminTab; label: string; href: string; icon: typeof LayoutGrid }> = [
    { id: 'overview', label: 'Overview', href: '/admin', icon: LayoutGrid },
    { id: 'apps', label: 'Apps', href: '/admin/apps', icon: Package },
    { id: 'releases', label: 'Releases & Publish', href: '/admin/releases', icon: Rocket },
    { id: 'news', label: 'News', href: '/admin/news', icon: Newspaper },
    { id: 'keys', label: 'API Keys', href: '/admin/keys', icon: Key },
    { id: 'settings', label: 'Store Settings', href: '/admin/settings', icon: Settings },
  ];

  return (
    <aside className="w-full md:w-64 bg-zinc-900/50 border-b md:border-b-0 md:border-r border-zinc-800/80 p-5 flex flex-col justify-between shrink-0 md:h-screen md:sticky md:top-0 md:overflow-y-auto">
      <div>
        <div className="flex items-center gap-2.5 px-2 py-3 mb-6 border-b border-zinc-800/80">
          <div className="h-8 w-8 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 font-bold text-xs tracking-wider">
            SF
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-zinc-100">Storefront Admin</h1>
            <p className="text-[11px] text-zinc-400">Management Panel</p>
          </div>
        </div>

        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = currentTab === item.id;
            return (
              <a
                key={item.id}
                href={item.href}
                onClick={(e) => {
                  if (onSelectTab) {
                    e.preventDefault();
                    onSelectTab(item.id);
                  }
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                  active
                    ? 'bg-indigo-600/15 border border-indigo-500/30 text-white font-semibold'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200 border border-transparent'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-indigo-400' : 'text-zinc-500'}`} />
                {item.label}
                {item.id === 'apps' && appCount > 0 && (
                  <span className="ml-auto rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] text-zinc-400">
                    {appCount}
                  </span>
                )}
                {item.id === 'releases' && releaseCount > 0 && (
                  <span className="ml-auto rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] text-zinc-400">
                    {releaseCount}
                  </span>
                )}
              </a>
            );
          })}
        </nav>
      </div>

      <div className="pt-6 mt-6 border-t border-zinc-800/80 space-y-2">
        <a
          href="/"
          target="_blank"
          rel="noreferrer"
          className="w-full flex items-center justify-between px-3 py-2 rounded-xl border border-zinc-800 bg-zinc-900/80 text-xs font-medium text-zinc-300 hover:bg-zinc-800 transition"
        >
          <span className="flex items-center gap-2">
            <ExternalLink className="h-3.5 w-3.5 text-zinc-400" /> Public Store
          </span>
          <span className="text-[10px] text-zinc-500">Live</span>
        </a>
        <button
          onClick={onLogout}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl border border-red-500/20 bg-red-500/10 text-xs font-medium text-red-400 hover:bg-red-500/20 transition cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" /> Logout
        </button>
      </div>
    </aside>
  );
}
