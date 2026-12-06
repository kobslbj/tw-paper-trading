import type { ReactNode } from "react";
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
  hint,
}: {
  label: string;
  value: string | null;
  tone?: Tone;
  /** Small grey text under the label, for example how the number is defined. */
  hint?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-2.5">
      <dt className="flex min-w-0 flex-col">
        <span className="text-muted-foreground">{label}</span>
        {hint && (
          <span className="text-xs text-muted-foreground/70">{hint}</span>
        )}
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
