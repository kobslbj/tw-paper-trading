import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import { SITE } from "@/lib/site";
import type { IsoDate } from "@/lib/types";

/** The bar at the top. It names the site and nothing else: strategies are listed on the overview page. */
export function SiteHeader({ dataThrough }: { dataThrough: IsoDate | null }) {
  return (
    <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-4 px-4">
        <Link href="/" className="shrink-0 text-sm font-semibold">
          {SITE.name}
        </Link>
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
