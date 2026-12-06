"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/", label: "總覽" },
  { href: "/signals", label: "訊號" },
  { href: "/decisions", label: "決定紀錄" },
  { href: "/rules", label: "規則說明" },
] as const;

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav className="flex items-stretch gap-1 self-stretch">
      {LINKS.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          aria-current={pathname === link.href ? "page" : undefined}
          className={cn(
            "flex items-center border-b-2 border-transparent px-2.5 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
            pathname === link.href && "border-strategy text-foreground",
          )}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
