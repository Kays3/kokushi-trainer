import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import "./globals.css";
import { GlossProvider, GlossToggle } from "@/components/Gloss";
import { MotionProvider } from "@/components/Motion";
import { ART } from "@/lib/art";

export const metadata: Metadata = {
  title: "国試トレーナー",
  description: "医師国家試験のための問診・国試ドリル練習アプリ",
};

const NAV = [
  { href: "/practice", label: "今日の練習" },
  { href: "/interview", label: "問診" },
  { href: "/drills", label: "国試ドリル" },
  { href: "/settings", label: "設定" },
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <MotionProvider>
        <GlossProvider>
          <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
            <nav className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-3">
              <Link href="/" className="group flex items-center gap-2 font-bold text-sky-800">
                <Image src={ART.title.src} alt="" width={18} height={27} className="rounded-sm opacity-80 transition group-hover:opacity-100" />
                国試トレーナー
              </Link>
              <div className="flex flex-1 gap-3 overflow-x-auto text-sm">
                {NAV.map((n) => (
                  <Link key={n.href} href={n.href} className="whitespace-nowrap text-slate-700 hover:text-sky-700">
                    {n.label}
                  </Link>
                ))}
              </div>
              <GlossToggle />
            </nav>
          </header>
          <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
          <footer className="border-t border-slate-200 py-4 text-center text-xs text-slate-500">
            学習用のシミュレーションです。実際の診療判断には使用しないでください。
          </footer>
        </GlossProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
