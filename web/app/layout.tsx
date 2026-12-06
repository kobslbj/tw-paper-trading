import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/site-header";
import { ThemeProvider } from "@/components/theme-provider";
import { loadData } from "@/lib/load";
import { SITE } from "@/lib/site";
import { STRATEGIES } from "@/lib/strategies";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: SITE.name, template: `%s · ${SITE.name}` },
  description: SITE.description,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const all = STRATEGIES.map(loadData);
  const isDemo = all.some((data) => data.isDemo);
  // The newest price date of any strategy.
  const dataThrough =
    all
      .flatMap((data) => data.prices.at(-1)?.date ?? [])
      .sort()
      .at(-1) ?? null;
  return (
    <html
      lang="zh-Hant"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col">
        <ThemeProvider>
          <SiteHeader dataThrough={dataThrough} />
          {isDemo && (
            <p className="border-b border-signal/40 bg-signal/10 px-4 py-1.5 text-center text-xs text-signal">
              示範資料。這一頁畫的是 DATA_DIR 指到的假資料，不是真正的模擬帳戶。
            </p>
          )}
          <main className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col gap-4 px-4 py-5">
            {children}
          </main>
          <footer className="border-t">
            <div className="mx-auto flex max-w-[1400px] flex-wrap justify-between gap-x-6 gap-y-1 px-4 py-3 text-xs text-muted-foreground">
              <span>讀書練習的公開紀錄，不是投資建議。</span>
              <span>
                價量資料來自臺灣證券交易所開放資料。
                <a
                  className="underline underline-offset-2 hover:text-foreground"
                  href={SITE.repo}
                >
                  原始碼
                </a>
              </span>
            </div>
          </footer>
        </ThemeProvider>
      </body>
    </html>
  );
}
