import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { type NavLink, NavLinks } from "@/components/nav-links";
import { SITE } from "@/lib/site";
import { findStrategy, STRATEGIES } from "@/lib/strategies";

type Props = { params: Promise<{ id: string }> };

// Everything on this page depends on which strategy the address names, so
// there is no part of it that could be shown before the address is known.
// This tells Next.js not to warn about that. Each strategy's page is still
// built ahead of time by generateStaticParams() in layout.tsx.
export const instant = false;

/** One set of pages is built for each strategy in lib/strategies.ts. */
export function generateStaticParams() {
  return STRATEGIES.map((strategy) => ({ id: strategy.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const strategy = findStrategy((await params).id);
  if (strategy === undefined) return {};
  return {
    title: {
      default: `${strategy.name} · ${SITE.name}`,
      template: `%s · ${strategy.name} · ${SITE.name}`,
    },
    description: strategy.summary,
  };
}

export default async function StrategyLayout({
  params,
  children,
}: Props & { children: ReactNode }) {
  const strategy = findStrategy((await params).id);
  if (strategy === undefined) notFound();

  const base = `/strategies/${strategy.id}`;
  const tabs: NavLink[] = [
    { href: base, label: "概況", match: "exact" },
    { href: `${base}/performance`, label: "績效", match: "exact" },
    { href: `${base}/signals`, label: "訊號", match: "exact" },
    { href: `${base}/decisions`, label: "決定紀錄", match: "exact" },
    { href: `${base}/rules`, label: "規則說明", match: "exact" },
  ];

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="flex flex-col gap-1.5">
          <Link
            href="/"
            className="inline-flex w-fit items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            全部策略
          </Link>
          <h1 className="text-xl leading-tight font-medium tracking-tight">
            {strategy.name}
          </h1>
        </div>
        <div className="-mx-1 max-w-full overflow-x-auto px-1">
          <NavLinks links={tabs} label={`${strategy.name} 的頁面`} />
        </div>
      </div>
      {children}
    </>
  );
}
