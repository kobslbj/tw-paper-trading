import { ArrowLeft } from "lucide-react";
import Link from "next/link";

/** The small link above a page title that goes back to the list of strategies. */
export function BackToOverview() {
  return (
    <Link
      href="/"
      className="inline-flex w-fit items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-3.5" aria-hidden />
      全部策略
    </Link>
  );
}
