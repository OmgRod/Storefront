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
