"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export type NavLink = {
  href: string;
  label: string;
  /** "exact" lights up on this address only. "section" also covers the pages below it. */
  match: "exact" | "section";
};

const isCurrent = (pathname: string, link: NavLink) =>
  pathname === link.href ||
  (link.match === "section" && pathname.startsWith(`${link.href}/`));

/** A row of pill links. The one for the page being viewed is filled in. */
export function NavLinks({
  links,
  label,
}: {
  links: NavLink[];
  /** What a screen reader calls this group of links. */
  label: string;
}) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="flex items-center gap-1">
      {links.map((link) => {
        const current = isCurrent(pathname, link);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:bg-foreground/8 hover:text-foreground",
              current && "bg-foreground/10 text-foreground",
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
