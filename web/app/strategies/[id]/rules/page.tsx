import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Panel } from "@/components/panel";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatMoney } from "@/lib/format";
import { findStrategy } from "@/lib/strategies";

export const metadata: Metadata = { title: "規則說明" };

const percent = (rate: number, digits: number) =>
  `${(rate * 100).toFixed(digits)}%`;

type Props = { params: Promise<{ id: string }> };

// See the note in ../layout.tsx: the whole page depends on the address.
export const instant = false;

export default async function RulesPage({ params }: Props) {
  const strategy = findStrategy((await params).id);
  if (strategy === undefined) notFound();
  const RULE = strategy.rule;
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Panel title="規則">
        <Body>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>平常持有 {RULE.stockNo}（元大台灣 50）。</li>
            <li>
              如果某一天的成交量，超過前 <N>{RULE.lookback}</N>{" "}
              個交易日平均成交量的 <N>{RULE.multiple}</N> 倍，就在
              <strong>隔天收盤</strong>賣出。
            </li>
            <li>
              空手 <N>{RULE.daysOut}</N>{" "}
              個交易日，然後在收盤買回。空手期間再次觸發，重新計算{" "}
              <N>{RULE.daysOut}</N> 天。
            </li>
          </ol>
          <p>
            三個數字（<N>{RULE.multiple}</N> 倍、<N>{RULE.lookback}</N> 天、
            <N>{RULE.daysOut}</N>{" "}
            天）在開始前就固定了。改了任何一個，紀錄就要重新開始。
          </p>
          <p>
            這是讀 Ernest Chan《Quantitative
            Trading》時做的練習。這條規則在回測中輸給一直持有，預期不會賺錢。這裡沒有任何投資建議。
          </p>
        </Body>
      </Panel>

      <Panel title="為什麼隔天才賣">
        <Body>
          <p>
            當天的成交量要收盤之後才知道，那時候已經不能用當天的收盤價賣出了。
          </p>
          <p>
            回測時如果假設「看到放量的當天就賣在收盤」，會用到下單時還不知道的資訊，這叫
            look-ahead bias。在同一份資料上，偷看的版本 Sharpe ratio 是{" "}
            <N>1.59</N>，誠實的版本只有 <N>0.92</N>。
          </p>
          <p>
            repo
            裡有一個測試會自動檢查這件事：把未來的資料砍掉或換成亂數，過去每一天的訊號和部位都不能改變。
          </p>
        </Body>
      </Panel>

      <Panel title="開始之前就知道的回測結果" aside="2015 到 2026 年，已扣費用">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead />
              <TableHead className="text-right">年化報酬</TableHead>
              <TableHead className="text-right">Sharpe ratio</TableHead>
              <TableHead className="text-right">最大 drawdown</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>一直持有 0050</TableCell>
              <TableCell className="num text-right">19.4%</TableCell>
              <TableCell className="num text-right">0.98</TableCell>
              <TableCell className="num text-right">−33.8%</TableCell>
            </TableRow>
            <TableRow>
              <TableCell>這條規則</TableCell>
              <TableCell className="num text-right">11.5%</TableCell>
              <TableCell className="num text-right">0.82</TableCell>
              <TableCell className="num text-right">−29.6%</TableCell>
            </TableRow>
          </TableBody>
        </Table>
        <Body className="border-t">
          <p>
            另外試了 120 組不同的參數。在前半段資料表現最好的那一組，到後半段
            Sharpe ratio 從 <N>1.58</N> 掉到 <N>0.44</N>。
          </p>
        </Body>
      </Panel>

      <Panel title="模擬帳戶">
        <Body>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              起始資金 NT$<N>{formatMoney(RULE.initialCash)}</N>，從{" "}
              <N>{RULE.startDate}</N> 之後的第一個交易日開始。
            </li>
            <li>所有交易以當天收盤價成交，只買賣整數股。</li>
            <li>
              手續費 <N>{percent(RULE.feeRate, 4)}</N>（不打折，每筆最低{" "}
              <N>{RULE.minFee}</N> 元），賣出另收{" "}
              <N>{percent(RULE.sellTaxRate, 1)}</N> 證交稅。
            </li>
            <li>持有的股數在除息日收到現金股利，所以報酬是含息的。</li>
            <li>同時記錄「第一天買進後一直持有」的結果，作為比較基準。</li>
          </ul>
        </Body>
      </Panel>

      <Panel title="已知的簡化" className="lg:col-span-2">
        <Body>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              現金股利在除息日當天算進帳戶，實際上要幾週後才會發放。沒有扣股利的二代健保補充保費。
            </li>
            <li>假設一定能成交在收盤價。實際下單會有價差，也可能買不到。</li>
            <li>資金沒有利息。</li>
            <li>
              證交所的開放資料只提供最近一個交易日。如果某天程式沒有執行，那一天的資料就會缺，之後的均量會算錯。
            </li>
          </ul>
        </Body>
      </Panel>
    </div>
  );
}

function Body({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`space-y-3 px-4 py-3 text-sm leading-relaxed ${className ?? ""}`}
    >
      {children}
    </div>
  );
}

function N({ children }: { children: ReactNode }) {
  return <span className="num">{children}</span>;
}
