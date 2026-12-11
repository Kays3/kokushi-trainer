import Image from "next/image";
import Link from "next/link";
import { Gloss } from "@/components/Gloss";
import { ArtCredit } from "@/components/ArtCredit";
import { ArtReveal, FadeUp, Stagger, StaggerItem } from "@/components/Motion";
import { ART } from "@/lib/art";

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
    body: "国試形式のオリジナル5択問題。分野別・時間制限つき。選択肢ごとの解説と、間違えた問題の解き直しつき。",
  },
];

export default function Home() {
  return (
    <div className="space-y-8">
      <section className="grid items-center gap-6 md:grid-cols-[1fr_1.1fr]">
        <FadeUp>
          <h1 className="text-3xl font-bold tracking-tight">覚えるより、やってみる。</h1>
          <p className="mt-3 leading-relaxed text-slate-600">
            暗記カードはありません。問診をして、問題を解いて、間違えたところが短い練習になって戻ってきます。
          </p>
          <p className="mt-3 text-sm leading-relaxed text-slate-500">
            1771年に腑分けを見学した杉田玄白らは、オランダ語の解剖書『ターヘル・アナトミア』を3年あまりかけて訳し、1774年に『解体新書』として刊行しました。
          </p>
        </FadeUp>
        <figure>
          <div className="overflow-hidden rounded-2xl border border-amber-100 shadow-sm">
            <ArtReveal delay={0.1}>
              <Image src={ART.muscles.src} alt={ART.muscles.alt} sizes="(max-width: 768px) 100vw, 560px" preload className="h-auto w-full" />
            </ArtReveal>
          </div>
          <figcaption>
            <ArtCredit art={ART.muscles} className="mt-1.5" />
          </figcaption>
        </figure>
      </section>
      <Stagger className="grid gap-4 md:grid-cols-3" delay={0.35}>
        {MODULES.map((m) => (
          <StaggerItem key={m.href}>
            <Link href={m.href} className="block h-full rounded-2xl border border-slate-200 bg-white/90 p-5 shadow-sm transition hover:border-sky-400 hover:shadow-md">
              <h2 className="text-lg font-semibold text-sky-800">
                <Gloss ja={m.title} en={m.en} plain />
              </h2>
              <p className="mt-2 text-sm text-slate-600">{m.body}</p>
            </Link>
          </StaggerItem>
        ))}
      </Stagger>
      <p className="text-sm text-slate-500">
        画面右上の「EN」で英語の注釈をまとめて表示できます。点線の下線がある語は、押すとその語だけ英語が出ます。
      </p>
    </div>
  );
}
