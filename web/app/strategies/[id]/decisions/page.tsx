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

export const metadata: Metadata = { title: "決定紀錄" };

type Props = { params: Promise<{ id: string }> };

// See the note in ../layout.tsx: the whole page depends on the address.
export const instant = false;

export default async function DecisionsPage({ params }: Props) {
  const strategy = findStrategy((await params).id);
  if (strategy === undefined) notFound();
  const { decisions } = loadData(strategy);
  const newestFirst = [...decisions].reverse();

  return (
    <>
      <Panel
        title="決定紀錄"
        aside={<span className="num">{decisions.length} 筆，最新的在上面</span>}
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
        每一列都是在結果發生之前寫下、並提交到 git
        的。檔案只會新增，不會修改，所以提交紀錄可以證明決定沒有事後更動。時間是台北時間。
      </p>
    </>
  );
}
