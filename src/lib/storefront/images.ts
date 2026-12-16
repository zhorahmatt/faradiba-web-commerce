/**
 * Whether a photo can go through the Next.js image optimiser. Only the KodeOne host is
 * allowed (next.config.ts); anything else, or a missing KODEONE_BASE_URL, is shown as is
 * instead of failing the page.
 */
export function canOptimize(url: string): boolean {
  const base = process.env.KODEONE_BASE_URL;
  if (!base || !url) return false;
  try {
    const photo = new URL(url);
    return photo.host === new URL(base).host && photo.pathname.startsWith("/storage/");
  } catch {
    return false;
  }
}
