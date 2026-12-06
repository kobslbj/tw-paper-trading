import Link from "next/link";
import { type NavLink, NavLinks } from "@/components/nav-links";
import { ThemeToggle } from "@/components/theme-toggle";
import { SITE } from "@/lib/site";
import { STRATEGIES } from "@/lib/strategies";
import type { IsoDate } from "@/lib/types";

const LINKS: NavLink[] = [
  { href: "/", label: "總覽", match: "exact" },
  ...STRATEGIES.map((strategy) => ({
    href: `/strategies/${strategy.id}`,
    label: strategy.name,
    match: "section" as const,
  })),
];

export function SiteHeader({ dataThrough }: { dataThrough: IsoDate | null }) {
  return (
    <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-2 overflow-x-auto px-4 md:gap-4">
        <Link href="/" className="shrink-0 text-sm font-semibold">
          {SITE.name}
        </Link>
        <NavLinks links={LINKS} label="主要頁面" />
        <div className="ml-auto flex shrink-0 items-center gap-3">
          <span className="hidden text-xs text-muted-foreground sm:inline">
            資料到{" "}
            <span className="num text-foreground">{dataThrough ?? "—"}</span>
          </span>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
