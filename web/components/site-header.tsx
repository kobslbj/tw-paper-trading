import { NavLinks } from "@/components/nav-links";
import { ThemeToggle } from "@/components/theme-toggle";
import type { IsoDate } from "@/lib/types";

export function SiteHeader({ dataThrough }: { dataThrough: IsoDate | null }) {
  return (
    <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-11 max-w-[1400px] items-center gap-2 overflow-x-auto px-4 md:gap-4">
        <div className="flex shrink-0 items-baseline gap-2">
          <span className="num text-sm font-semibold">0050</span>
          <span className="hidden text-sm text-muted-foreground md:inline">
            量能規則模擬交易
          </span>
        </div>
        <NavLinks />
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
