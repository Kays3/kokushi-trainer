"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { gloss } from "@/lib/glossary";
import { loadSettings } from "@/lib/speech/settings";

const GlossCtx = createContext<{ all: boolean; toggleAll: () => void }>({ all: false, toggleAll: () => {} });

export function GlossProvider({ children }: { children: ReactNode }) {
  const [all, setAll] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAll(loadSettings().glossDefault);
  }, []);
  return <GlossCtx.Provider value={{ all, toggleAll: () => setAll((v) => !v) }}>{children}</GlossCtx.Provider>;
}

export function useGlossAll() {
  return useContext(GlossCtx);
}

/**
 * Japanese text with an English gloss on demand: tap the term, or turn
 * on "EN" in the header to show every gloss.
 *
 * Inside a button or link, pass `plain`: the term then renders as a span
 * (a nested <button> is invalid HTML and breaks hydration). The gloss
 * still shows when EN is on, and as a tooltip.
 */
export function Gloss({ ja, en, className, plain }: { ja: string; en?: string; className?: string; plain?: boolean }) {
  const { all } = useContext(GlossCtx);
  const [open, setOpen] = useState(false);
  const text = en ?? gloss(ja);
  if (!text) return <span className={className}>{ja}</span>;
  if (plain) {
    return (
      <span className={`inline-flex flex-col items-start ${className ?? ""}`} title={text}>
        <span>{ja}</span>
        {all && <span className="text-xs font-normal opacity-70">{text}</span>}
      </span>
    );
  }
  const show = all || open;
  return (
    <button
      type="button"
      onClick={() => setOpen((v) => !v)}
      className={`inline-flex flex-col items-start text-left underline decoration-dotted decoration-slate-400 underline-offset-4 ${className ?? ""}`}
      aria-expanded={show}
      title={text}
    >
      <span>{ja}</span>
      {show && <span className="text-xs font-normal text-slate-500 no-underline">{text}</span>}
    </button>
  );
}

/** A block-level English note, hidden until asked for. */
export function EnNote({ children }: { children: ReactNode }) {
  const { all } = useContext(GlossCtx);
  const [open, setOpen] = useState(false);
  if (all || open) return <p className="mt-1 text-sm text-slate-500">{children}</p>;
  return (
    <button type="button" onClick={() => setOpen(true)} className="mt-1 text-xs text-sky-700 hover:underline">
      EN
    </button>
  );
}

export function GlossToggle() {
  const { all, toggleAll } = useContext(GlossCtx);
  return (
    <button
      type="button"
      onClick={toggleAll}
      className={`rounded-full border px-3 py-1 text-xs font-medium ${all ? "border-sky-600 bg-sky-600 text-white" : "border-slate-300 text-slate-600"}`}
      aria-pressed={all}
    >
      EN {all ? "ON" : "OFF"}
    </button>
  );
}
