"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { CartTabIcon } from "./cart-link";
import { GridIcon, HomeIcon, SearchIcon } from "./icons";

const items = (branch: string) => [
  { href: `/${branch}`, label: "Beranda", icon: HomeIcon, exact: true },
  { href: `/${branch}/kategori`, label: "Kategori", icon: GridIcon, exact: false },
  { href: `/${branch}/cari`, label: "Cari", icon: SearchIcon, exact: false },
];

function isActive(pathname: string, href: string, exact: boolean) {
  return exact ? pathname === href : pathname.startsWith(href);
}

/** Bottom tab bar on phones. */
export function BottomNav({ branch }: { branch: string }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Navigasi utama"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {items(branch).map(({ href, label, icon: Icon, exact }) => {
          const active = isActive(pathname, href, exact);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-1 py-2.5 text-[11px] ${
                  active ? "font-medium text-ink" : "text-muted"
                }`}
              >
                <Icon className="size-[22px]" />
                {label}
              </Link>
            </li>
          );
        })}
        <li>
          <Link
            href={`/${branch}/keranjang`}
            aria-current={pathname.startsWith(`/${branch}/keranjang`) ? "page" : undefined}
            className={`flex flex-col items-center gap-1 py-2.5 text-[11px] ${
              pathname.startsWith(`/${branch}/keranjang`) ? "font-medium text-ink" : "text-muted"
            }`}
          >
            <CartTabIcon branch={branch} className="size-[22px]" />
            Keranjang
          </Link>
        </li>
      </ul>
    </nav>
  );
}

/** Inline links in the header from tablet width up. */
export function HeaderLinks({ branch }: { branch: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Navigasi utama" className="hidden items-center gap-6 md:flex">
      {items(branch).map(({ href, label, exact }) => (
        <Link
          key={href}
          href={href}
          aria-current={isActive(pathname, href, exact) ? "page" : undefined}
          className="text-sm text-ink-soft hover:text-ink aria-[current]:text-ink aria-[current]:underline aria-[current]:underline-offset-8"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
