import type { ReactNode } from "react";
import { Explain } from "@/components/explain";
import type { Tone } from "@/lib/format";
import { cn } from "@/lib/utils";

export const TONE_CLASS: Record<Tone, string> = {
  up: "text-up",
  down: "text-down",
  flat: "text-foreground",
};

/** One key number. `value` is null while there is nothing to show yet. */
export function Stat({
  label,
  value,
  tone = "flat",
  note,
  explain,
}: {
  label: string;
  /** Shown when the label is hovered or tapped. */
  explain?: string;
  value: string | null;
  tone?: Tone;
  note?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 bg-card px-4 py-4">
      <span className="text-xs text-muted-foreground">
        {explain ? <Explain term={label}>{explain}</Explain> : label}
      </span>
      <span
        className={cn(
          "num truncate text-2xl leading-tight font-medium tracking-tight",
          value === null ? "text-muted-foreground" : TONE_CLASS[tone],
        )}
      >
        {value ?? "—"}
      </span>
      <span className="num truncate text-xs text-muted-foreground">
        {note ?? " "}
      </span>
    </div>
  );
}

/** A row of tiles separated by hairlines. */
export function StatRow({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border md:grid-cols-3 xl:grid-cols-6">
      {children}
    </div>
  );
}
