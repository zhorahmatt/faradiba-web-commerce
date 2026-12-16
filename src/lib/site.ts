/** Public site origin for canonical URLs, Open Graph and the sitemap. */
export function siteUrl(): URL {
  const raw = process.env.SITE_URL;
  try {
    return new URL(raw || "http://localhost:3000");
  } catch {
    return new URL("http://localhost:3000");
  }
}

export const SITE_NAME = "Faradiba";
