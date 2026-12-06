/**
 * Converts Markdown release notes into clean plain text for package managers
 * that do not render Markdown (e.g. AltStore, APT).
 */
export function stripMarkdown(input: string): string {
  if (!input) return '';
  return input
    .replace(/\r\n/g, '\n')
    // Remove code fences
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```[a-zA-Z0-9_-]*\n?/g, '').trim())
    // Images: ![alt](url) -> alt
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    // Links: [text](url) -> text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Headings: ### Title -> Title
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    // Blockquotes: > quote -> quote
    .replace(/^\s{0,3}>\s?/gm, '')
    // Bullet lists: - item or * item -> • item
    .replace(/^\s*[-*+]\s+/gm, '• ')
    // Bold / italic / strikethrough / inline code
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    // Collapse 3+ newlines
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
