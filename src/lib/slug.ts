/** URL slug: lower case ASCII, words joined by "-". "MUKENA SAHARA (M16)" → "mukena-sahara-m16". */
export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " dan ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

/** Returns `base`, or `base-2`, `base-3`… when taken. Adds the result to `taken`. */
export function uniqueSlug(base: string, taken: Set<string>, fallback = "item"): string {
  const root = base || fallback;
  let slug = root;
  for (let n = 2; taken.has(slug); n++) slug = `${root}-${n}`;
  taken.add(slug);
  return slug;
}
