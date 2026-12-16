import { formatRupiah } from "@/lib/format";

/** "Rp 69.000", or "Mulai Rp 140.000" when colours are priced differently. */
export function Price({
  min,
  max,
  className = "",
}: {
  min: number;
  max: number;
  className?: string;
}) {
  return (
    <span className={`tabular-nums ${className}`}>
      {min < max ? (
        <>
          <span className="font-normal text-muted">Mulai </span>
          {formatRupiah(min)}
        </>
      ) : (
        formatRupiah(min)
      )}
    </span>
  );
}
