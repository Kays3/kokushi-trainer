import type { Artwork } from "@/lib/art";

/** Caption with the source file page, so every image carries its provenance. */
export function ArtCredit({ art, className }: { art: Artwork; className?: string }) {
  return (
    <p className={`text-[11px] leading-snug text-slate-500 ${className ?? ""}`}>
      {art.credit}・
      <a href={art.source} target="_blank" rel="noopener noreferrer" className="underline decoration-dotted underline-offset-2">
        Wikimedia Commons
      </a>
      （パブリックドメイン）
    </p>
  );
}
