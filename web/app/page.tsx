import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { TONE_CLASS } from "@/components/stat";
import { Badge } from "@/components/ui/badge";
import { formatPercent, formatWhole, type Tone, toneOf } from "@/lib/format";
import { loadPipeline, type Stage, stageLabel } from "@/lib/pipeline";
import { cn } from "@/lib/utils";

export default function OverviewPage() {
  const entries = loadPipeline();
  return (
    <>
      <div className="flex flex-col gap-2 pt-2">
        <h1 className="text-2xl leading-tight font-medium tracking-tight">
          策略驗證
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          先寫下規則和失敗條件，回測只跑一次，通過的才開始模擬交易。沒通過的留在這裡，不回頭調參數。
        </p>
      </div>

      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {entries.map((entry) => (
          <li key={entry.id}>
            <Link
              href={entry.href}
              className="group flex h-full flex-col rounded-2xl border bg-card transition-colors hover:border-foreground/30"
            >
              <div className="flex flex-1 flex-col gap-3 p-5">
                <div className="flex items-center justify-between gap-3">
                  <Badge variant="outline" className={STAGE_CLASS[entry.stage]}>
                    {stageLabel(entry.stage)}
                  </Badge>
                  <ArrowRight
                    className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
                    aria-hidden
                  />
                </div>
                <h2 className="text-xl leading-tight font-medium tracking-tight">
                  {entry.name}
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {entry.summary}
                </p>
              </div>
              <div className="grid grid-cols-2 border-t">
                <Figure
                  label="回測：比一直持有"
                  value={
                    entry.backtest === null
                      ? null
                      : formatPercent(entry.backtest.versusHold, 1)
                  }
                  tone={
                    entry.backtest === null
                      ? "flat"
                      : toneOf(entry.backtest.versusHold)
                  }
                  note={entry.backtest === null ? "數字有誤，待重算" : "年化"}
                />
                <Figure
                  className="border-l"
                  label="模擬交易"
                  value={
                    entry.paper === null
                      ? null
                      : formatPercent(entry.paper.totalReturn)
                  }
                  tone={
                    entry.paper === null
                      ? "flat"
                      : toneOf(entry.paper.totalReturn)
                  }
                  note={
                    entry.paper === null
                      ? "還沒開始"
                      : `${formatWhole(entry.paper.days)} 個交易日`
                  }
                />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

/** One number on a strategy's row, with what it measures above and a short note below. */
function Figure({
  label,
  value,
  tone,
  note,
  className,
}: {
  className?: string;
  label: string;
  value: string | null;
  tone: Tone;
  note: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1 px-5 py-4", className)}>
      <span className="text-xs text-muted-foreground">{label}</span>
      <span
        className={cn(
          "num text-2xl leading-tight font-medium tracking-tight",
          value === null ? "text-muted-foreground" : TONE_CLASS[tone],
        )}
      >
        {value ?? "—"}
      </span>
      <span className="num text-xs text-muted-foreground">{note}</span>
    </div>
  );
}

const STAGE_CLASS: Record<Stage, string> = {
  paper: "border-strategy/40 bg-strategy/15 text-strategy",
  passed: "border-foreground/30 text-foreground",
  failed: "text-muted-foreground",
  unjudged: "text-muted-foreground",
};
