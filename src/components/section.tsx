import Link from "next/link";

import { ChevronRight } from "./icons";

export function SectionHeading({
  title,
  href,
  linkLabel = "Lihat semua",
}: {
  title: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <h2 className="font-serif text-xl font-normal tracking-tight md:text-2xl">{title}</h2>
      {href && (
        <Link
          href={href}
          className="flex shrink-0 items-center gap-0.5 text-sm text-ink-soft underline-offset-4 hover:underline"
        >
          {linkLabel}
          <ChevronRight className="size-3.5" />
        </Link>
      )}
    </div>
  );
}

export function Container({
  children,
  className = "",
  width = "max-w-6xl",
}: {
  children: React.ReactNode;
  className?: string;
  /** Max-width class; passed separately so it never competes with a default in `className`. */
  width?: string;
}) {
  return <div className={`mx-auto w-full px-4 md:px-6 ${width} ${className}`}>{children}</div>;
}
