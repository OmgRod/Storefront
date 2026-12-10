import React from 'react';
import { Github, Twitter, MessageSquare, Globe } from 'lucide-react';

export interface SocialLink {
  label: string;
  url: string;
  icon?: 'github' | 'twitter' | 'discord' | 'telegram' | 'web';
}

export interface FooterProps {
  socials?: SocialLink[];
  storeName?: string;
}

export function Footer({
  socials = [
    { label: 'GitHub', url: 'https://github.com', icon: 'github' },
    { label: 'Discord', url: 'https://discord.com', icon: 'discord' },
  ],
  storeName = 'Storefront',
}: FooterProps) {
  return (
    <footer className="border-t border-zinc-800/80 bg-zinc-900/30 mt-auto">
      <div className="mx-auto max-w-5xl px-5 py-8 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-zinc-400">
        <div className="flex items-center gap-4 flex-wrap">
          <span>{storeName} &copy; {new Date().getFullYear()}</span>
          {socials.map((s, idx) => (
            <a
              key={idx}
              href={s.url}
              target="_blank"
              rel="noreferrer"
              className="hover:text-zinc-200 transition inline-flex items-center gap-1.5"
            >
              {s.icon === 'github' && <Github className="h-3.5 w-3.5" />}
              {s.icon === 'twitter' && <Twitter className="h-3.5 w-3.5" />}
              {s.icon === 'discord' && <MessageSquare className="h-3.5 w-3.5" />}
              {s.icon === 'web' && <Globe className="h-3.5 w-3.5" />}
              {s.label}
            </a>
          ))}
        </div>

        <div className="flex items-center gap-1.5 text-zinc-500">
          <span>Made with</span>
          <a
            href="https://github.com/OmgRod/Storefront"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-indigo-400 hover:text-indigo-300 transition underline decoration-indigo-500/30 hover:decoration-indigo-500"
          >
            Storefront
          </a>
        </div>
      </div>
    </footer>
  );
}
