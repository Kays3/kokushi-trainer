import Image from "next/image";
import { DRILLS } from "@/lib/drills";
import { DrillRunner } from "@/components/DrillRunner";
import { ArtCredit } from "@/components/ArtCredit";
import { FadeUp } from "@/components/Motion";
import { ART } from "@/lib/art";

export const metadata = { title: "国試ドリル | 国試トレーナー" };

export default function DrillsPage() {
  return (
    <div>
      <FadeUp className="relative mb-5 overflow-hidden rounded-2xl border border-amber-100 bg-amber-50/40">
        {/* A page of 『解体新書』 as a faint paper texture behind the title. */}
        <Image src={ART.text.src} alt="" fill preload sizes="(max-width: 1024px) 100vw, 1024px" className="object-cover opacity-25 mix-blend-multiply" />
        <div className="relative flex items-end justify-between gap-4 px-5 py-6">
          <div>
            <h1 className="text-2xl font-bold">国試ドリル</h1>
            <p className="mt-1 text-sm text-slate-600">5択のオリジナル問題。選択肢ごとの解説つき。</p>
          </div>
          <Image src={ART.title.src} alt={ART.title.alt} width={44} height={66} className="hidden rounded-sm opacity-85 sm:block" />
        </div>
      </FadeUp>
      <DrillRunner seedDrills={DRILLS} />
      <ArtCredit art={ART.text} className="mt-8" />
    </div>
  );
}
