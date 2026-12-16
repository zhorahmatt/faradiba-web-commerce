/** Interim wordmark until Faradiba's logo arrives. */
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span
      className={`font-serif text-[1.35rem] leading-none font-medium tracking-tight ${className}`}
    >
      Faradiba
    </span>
  );
}
