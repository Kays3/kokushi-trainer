"use client";

import { motion } from "motion/react";

export function MicButton({
  listening,
  disabled,
  onStart,
  onStop,
  size = "lg",
}: {
  listening: boolean;
  disabled?: boolean;
  onStart: () => void;
  onStop: () => void;
  size?: "lg" | "sm";
}) {
  const dim = size === "lg" ? "h-16 w-16" : "h-11 w-11";
  return (
    <div className="relative inline-flex">
      {listening && (
        <motion.span
          className={`absolute inset-0 rounded-full bg-rose-400`}
          initial={{ scale: 1, opacity: 0.5 }}
          animate={{ scale: 1.6, opacity: 0 }}
          transition={{ duration: 1.1, repeat: Infinity }}
        />
      )}
      <button
        type="button"
        disabled={disabled}
        onClick={listening ? onStop : onStart}
        aria-label={listening ? "録音停止" : "話す"}
        className={`relative ${dim} rounded-full text-white shadow-md transition disabled:opacity-40 ${listening ? "bg-rose-600" : "bg-sky-700 hover:bg-sky-800"}`}
      >
        <svg viewBox="0 0 24 24" className="mx-auto h-1/2 w-1/2" fill="currentColor" aria-hidden>
          {listening ? (
            <rect x="6" y="6" width="12" height="12" rx="2" />
          ) : (
            <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" />
          )}
        </svg>
      </button>
    </div>
  );
}
