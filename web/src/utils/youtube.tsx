import type { ReactNode } from 'react';

const YOUTUBE_URL_REGEX =
  /(https?:\/\/(?:www\.)?(?:youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/|live\/)|youtu\.be\/)[A-Za-z0-9_-]{11}(?:\?[^\s]*)?)/g;

export function youtubeVideoId(url: string): string | null {
  const m = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/|live\/)([A-Za-z0-9_-]{11})|youtu\.be\/([A-Za-z0-9_-]{11}))/
  );
  return m ? (m[1] ?? m[2]) : null;
}

export function youtubeEmbedUrl(url: string): string {
  const id = youtubeVideoId(url);
  return id ? `https://www.youtube.com/embed/${id}` : url;
}

export function isYouTubeUrl(url: string): boolean {
  return youtubeVideoId(url) !== null;
}

export interface YouTubeTrailer {
  url: string;
  embedUrl: string;
  videoId: string;
}

export function parseYouTubeTrailers(urls: string[]): YouTubeTrailer[] {
  return urls
    .map((u) => {
      const videoId = youtubeVideoId(u);
      return videoId ? { url: u, embedUrl: youtubeEmbedUrl(u), videoId } : null;
    })
    .filter(Boolean) as YouTubeTrailer[];
}

/**
 * Generates Open Graph tags for YouTube trailers
 */
export function stripYoutubeUrlsFromText(text: string): string {
  if (!text) return '';
  const youtubeRegex =
    /(?:https?:\/\/(?:www\.)?(?:youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/)|youtu\.be\/)|img\.youtube\.com\/vi\/[A-Za-z0-9_-]+\/[a-zA-Z]+)[A-Za-z0-9_-]{11}(?:[?&][^\s]*)?/g;
  return text.replace(youtubeRegex, '');
}

/**
 * Generates Open Graph tags for YouTube trailers
 */
export interface OpenGraphTag {
  type: string;
  title: string;
  description: string;
  url: string;
  images?: string[];
}

/**
 * Creates Open Graph tags from YouTube trailer information
 */
export function generateYouTubeOGTags(
  appSlug: string,
  appTitle: string,
  appDescription: string,
  thumbnailUrl?: string
): OpenGraphTag {
  return {
    type: 'video.other',
    title: `${appTitle} - Trailer`,
    description: appDescription,
    url: `https://storefront.example.com/apps/${appSlug}`,
    images: thumbnailUrl ? [thumbnailUrl] : [],
  };
}

/**
 * Splits text on YouTube URLs and renders them as embeds; everything else is
 * returned as plain text nodes. Use this instead of raw text for descriptions
 * that may contain YouTube links on the web store.
 */
export function renderYoutubeEmbeds(text: string): ReactNode[] {
  const parts = text.split(YOUTUBE_URL_REGEX);
  return parts.map((part, i) => {
    if (!part) return null;
    if (isYouTubeUrl(part)) {
      const videoId = youtubeVideoId(part)!;
      return (
        <div
          key={`youtube-embed-${i}`}
          className="my-2 rounded-lg border border-zinc-800 bg-zinc-950 overflow-hidden aspect-video"
        >
          <iframe
            className="w-full h-full"
            src={youtubeEmbedUrl(part)}
            title="YouTube video"
            frameBorder="0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            loading="lazy"
          />
        </div>
      );
    }
    return part;
  });
}

