import Link from "next/link";
import { EmptyState } from "@/components/panel";

export default function NotFound() {
  return (
    <EmptyState title="找不到這一頁" className="flex-1">
      網址可能打錯了，或是這個策略已經改名。
      <Link href="/" className="underline underline-offset-2">
        回到總覽
      </Link>
    </EmptyState>
  );
}
