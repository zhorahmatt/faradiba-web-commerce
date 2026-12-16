/**
 * Shown where a product has no photo yet (about half the catalog): a quiet arch motif
 * instead of an empty box, so a grid of unphotographed products still looks intentional.
 */
export function ImagePlaceholder({ label = "Foto menyusul" }: { label?: string }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-cream text-muted">
      <svg
        viewBox="0 0 48 64"
        aria-hidden="true"
        className="h-14 w-auto text-sand"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M4 62V26C4 13 13 4 24 4s20 9 20 22v36" />
        <path d="M12 62V28c0-8 5-15 12-15s12 7 12 15v34" />
      </svg>
      <span className="font-serif text-sm text-ink-soft/70">Faradiba</span>
      <span className="sr-only">{label}</span>
    </div>
  );
}
