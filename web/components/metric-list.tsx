import type { ReactNode } from "react";
import { Explain } from "@/components/explain";
import { TONE_CLASS } from "@/components/stat";
import type { Tone } from "@/lib/format";
import { cn } from "@/lib/utils";

/** A column of label and number pairs separated by hairlines. Goes inside a Panel. */
export function MetricList({ children }: { children: ReactNode }) {
  return <dl className="divide-y text-sm">{children}</dl>;
}

/** `value` is null while the number cannot be worked out yet. */
export function MetricRow({
  label,
  value,
  tone = "flat",
  explain,
}: {
  label: string;
  value: string | null;
  tone?: Tone;
  /** Shown when the label is hovered or tapped. */
  explain?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-2.5">
      <dt className="min-w-0 text-muted-foreground">
        {explain ? <Explain term={label}>{explain}</Explain> : label}
      </dt>
      <dd
        className={cn(
          "num shrink-0",
          value === null ? "text-muted-foreground" : TONE_CLASS[tone],
        )}
      >
        {value ?? "—"}
      </dd>
    </div>
  );
}
