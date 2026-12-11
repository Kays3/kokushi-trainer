import Link from "next/link";
import { Gloss } from "@/components/Gloss";

const MODULES = [
  {
    href: "/practice",
    title: "今日の練習",
    en: "Today's practice",
    body: "自分の間違いから作られた1〜3分の短い練習。言い直し、即答、穴埋め、患者さんへの説明、手がかり探し。",
  },
  {
    href: "/interview",
    title: "問診",
    en: "Voice history-taking",
    body: "AIの患者さんに日本語で問診します。不自然な言い方はその場で1つだけ指摘し、最後に振り返りを表示します。",
  },
  {
    href: "/drills",
    title: "国試ドリル",
    en: "5-choice drills",
    body: "国試形式のオリジナル5択問題。分野別・時間制限つき。解説は日本語、英語メモつき。",
  },
];

export default function Home() {
  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-2xl font-bold">覚えるより、やってみる。</h1>
        <p className="mt-2 text-slate-600">
          暗記カードはありません。問診をして、問題を解いて、間違えたところが短い練習になって戻ってきます。
        </p>
      </section>
      <div className="grid gap-4 md:grid-cols-3">
        {MODULES.map((m) => (
          <Link key={m.href} href={m.href} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-sky-400">
            <h2 className="text-lg font-semibold text-sky-800">
              <Gloss ja={m.title} en={m.en} />
            </h2>
            <p className="mt-2 text-sm text-slate-600">{m.body}</p>
          </Link>
        ))}
      </div>
      <p className="text-sm text-slate-500">
        画面右上の「EN」で英語の注釈をまとめて表示できます。点線の下線がある語は、押すとその語だけ英語が出ます。
      </p>
    </div>
  );
}
