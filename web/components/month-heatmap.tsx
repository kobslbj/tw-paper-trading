import { formatPercent } from "@/lib/format";
import type { YearReturns } from "@/lib/performance";
import { cn } from "@/lib/utils";

const MONTHS = Array.from({ length: 12 }, (_, i) =>
  String(i + 1).padStart(2, "0"),
);

/** A month this far from zero gets the strongest colour. */
const FULL_COLOUR_AT = 0.08;

/** Red for a gain and green for a loss, stronger the further the value is from zero. */
function Cell({ value, strong }: { value: number | null; strong?: boolean }) {
  if (value === null) {
    return <td className="p-0.5 text-center text-muted-foreground/40">·</td>;
  }
  const strength = Math.min(Math.abs(value) / FULL_COLOUR_AT, 1);
  const colour = value > 0 ? "var(--chart-up)" : "var(--chart-down)";
  return (
    <td className="p-0.5">
      <div
        className={cn(
          "rounded-md px-1.5 py-1.5 text-center whitespace-nowrap",
          strong && "font-medium",
        )}
        style={{
          background:
            value === 0
              ? "color-mix(in srgb, var(--foreground) 6%, transparent)"
              : `color-mix(in srgb, ${colour} ${Math.round(10 + strength * 45)}%, transparent)`,
        }}
      >
        {formatPercent(value, 1)}
      </div>
    </td>
  );
}

/**
 * Years down, months across, the whole year in the last column. Each year has
 * the paper account on the first line and buy-and-hold on the second.
 */
export function MonthHeatmap({
  account,
  buyAndHold,
}: {
  account: YearReturns[];
  buyAndHold: YearReturns[];
}) {
  return (
    <div className="overflow-x-auto px-3 py-3">
      <table className="num w-full min-w-[860px] table-fixed border-separate border-spacing-0 text-xs">
        <thead>
          <tr className="text-muted-foreground">
            <th className="w-28 px-1 pb-1.5 text-left font-normal">年</th>
            {MONTHS.map((month) => (
              <th key={month} className="pb-1.5 font-normal">
                {month}
              </th>
            ))}
            <th className="pb-1.5 font-normal">全年</th>
          </tr>
        </thead>
        <tbody>
          {account.map((row, i) => (
            <YearRows key={row.year} account={row} buyAndHold={buyAndHold[i]} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function YearRows({
  account,
  buyAndHold,
}: {
  account: YearReturns;
  buyAndHold: YearReturns | undefined;
}) {
  return (
    <>
      <tr>
        <th className="px-1 text-left font-normal whitespace-nowrap">
          {account.year} 模擬帳戶
        </th>
        {account.months.map((value, i) => (
          <Cell key={MONTHS[i]} value={value} />
        ))}
        <Cell value={account.total} strong />
      </tr>
      {buyAndHold && (
        <tr className="text-muted-foreground">
          <th className="px-1 pb-2 text-left font-normal whitespace-nowrap">
            {buyAndHold.year} 一直持有
          </th>
          {buyAndHold.months.map((value, i) => (
            <Cell key={MONTHS[i]} value={value} />
          ))}
          <Cell value={buyAndHold.total} />
        </tr>
      )}
    </>
  );
}
