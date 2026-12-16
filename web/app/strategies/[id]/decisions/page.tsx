import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EmptyState, Panel } from "@/components/panel";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatPrice, formatRatio, formatWhole } from "@/lib/format";
import { loadData } from "@/lib/load";
import { findStrategy } from "@/lib/strategies";
import { wasRecordedLate } from "@/lib/timing";

export const metadata: Metadata = { title: "決定紀錄" };

type Props = { params: Promise<{ id: string }> };

// See the note in ../layout.tsx: the whole page depends on the address.
export const instant = false;

export default async function DecisionsPage({ params }: Props) {
  const strategy = findStrategy((await params).id);
  if (strategy === undefined) notFound();
  const { decisions, prices } = loadData(strategy);
  const tradingDays = prices.map((row) => row.date);
  const late = new Set(
    decisions
      .filter((row) => wasRecordedLate(row, tradingDays))
      .map((row) => row.asOf),
  );
  const newestFirst = [...decisions].reverse();

  return (
    <>
      <Panel
        title="決定紀錄"
        aside={
          <span className="num">
            {decisions.length} 筆，{late.size} 筆在收盤後才寫
          </span>
        }
      >
        {newestFirst.length === 0 ? (
          <EmptyState title="還沒有決定紀錄">
            每個交易日收盤後，程式會寫下隔天收盤要持有還是空手，然後提交到 git。
          </EmptyState>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>資料日</TableHead>
                <TableHead>寫下的時間</TableHead>
                <TableHead className="text-right">收盤價</TableHead>
                <TableHead className="text-right">成交量（股）</TableHead>
                <TableHead className="text-right">倍數</TableHead>
                <TableHead>觸發</TableHead>
                <TableHead>下一個收盤的計畫</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="num">
              {newestFirst.map((row) => (
                <TableRow key={row.asOf}>
                  <TableCell>{row.asOf}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {row.recordedAt.replace("T", " ").slice(0, 16)}
                    {late.has(row.asOf) && (
                      <Badge className="ml-2 border-down/40 bg-down/15 font-sans text-down">
                        收盤後才寫
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatPrice(row.close)}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatWhole(row.volume)}
                  </TableCell>
                  <TableCell
                    className={
                      row.hit ? "text-right text-signal" : "text-right"
                    }
                  >
                    {row.volumeRatio === null
                      ? "—"
                      : formatRatio(row.volumeRatio)}
                  </TableCell>
                  <TableCell>
                    {row.hit ? (
                      <Badge className="border-signal/40 bg-signal/15 font-sans text-signal">
                        觸發
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="font-sans">
                    {row.holdAfterNextClose ? (
                      "持有"
                    ) : (
                      <Badge variant="outline">空手</Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>
      <p className="text-xs leading-relaxed text-muted-foreground">
        每一列應該在下一個收盤（13:30）之前寫下並提交到
        git。檔案只會新增，不會修改。標了「收盤後才寫」的那幾列是排程延遲造成的：寫下的時候結果已經知道，所以不能當作事前的決定。時間是台北時間。
      </p>
    </>
  );
}
