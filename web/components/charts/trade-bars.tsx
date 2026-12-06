import { TONE_CLASS } from "@/components/stat";
import { formatSignedMoney, toneOf } from "@/lib/format";
import type { RoundTrip } from "@/lib/performance";
import { cn } from "@/lib/utils";

/** More bars than this would be too thin to read, so only the latest ones are drawn. */
export const MAX_BARS = 24;

/**
 * One bar per round trip, oldest on the left. Gains rise from the middle line
 * and losses hang below it. Plain HTML: with a handful of trades a time axis
 * would leave the bars as wide as a month.
 */
export function TradeBars({ trips }: { trips: RoundTrip[] }) {
  const shown = trips.slice(-MAX_BARS);
  const largest = Math.max(...shown.map((trip) => Math.abs(trip.pnl)), 1);
  return (
    <ol className="flex h-72 items-stretch gap-2 overflow-x-auto px-4 pt-4 pb-3">
      {shown.map((trip) => {
        const tone = toneOf(trip.pnl);
        const size = `${(Math.abs(trip.pnl) / largest) * 100}%`;
        const open = trip.exitDate === null;
        return (
          <li
            key={trip.entryDate}
            className="flex min-w-14 flex-1 flex-col items-center gap-2"
          >
            <span className={cn("num text-xs", TONE_CLASS[tone])}>
              {formatSignedMoney(trip.pnl)}
            </span>
            <div className="flex w-full max-w-24 flex-1 flex-col">
              <div className="flex flex-1 flex-col justify-end border-b">
                {tone === "up" && (
                  <div
                    className={cn(
                      "rounded-t-md bg-up",
                      open && "bg-up/40 outline-1 outline-up outline-dashed",
                    )}
                    style={{ height: size }}
                  />
                )}
              </div>
              <div className="flex-1">
                {tone === "down" && (
                  <div
                    className={cn(
                      "rounded-b-md bg-down",
                      open &&
                        "bg-down/40 outline-1 outline-down outline-dashed",
                    )}
                    style={{ height: size }}
                  />
                )}
              </div>
            </div>
            <span className="num text-xs whitespace-nowrap text-muted-foreground">
              {open ? "持有中" : trip.exitDate?.slice(5)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
