import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A bordered box with a small title bar. Every block on the page sits in one. */
export function Panel({
  title,
  aside,
  className,
  children,
}: {
  title: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("rounded-md border bg-card", className)}>
      <header className="flex h-9 items-center justify-between gap-3 border-b px-3">
        <h2 className="text-xs font-medium tracking-wide text-muted-foreground">
          {title}
        </h2>
        {aside && <div className="text-xs text-muted-foreground">{aside}</div>}
      </header>
      {children}
    </section>
  );
}

/** What a panel shows when its data has no rows yet. */
export function EmptyState({
  title,
  children,
  className,
}: {
  title: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-1.5 px-6 py-10 text-center",
        className,
      )}
    >
      <p className="text-sm font-medium">{title}</p>
      {children && (
        <p className="max-w-md text-xs leading-relaxed text-muted-foreground">
          {children}
        </p>
      )}
    </div>
  );
}
