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
    <nav className="flex items-center gap-1">
      {LINKS.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          aria-current={pathname === link.href ? "page" : undefined}
          className={cn(
            "rounded-full px-3.5 py-1.5 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:bg-foreground/8 hover:text-foreground",
            pathname === link.href && "bg-foreground/10 text-foreground",
          )}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
