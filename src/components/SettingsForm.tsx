"use client";

import { useEffect, useState } from "react";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type SpeechSettings } from "@/lib/speech/settings";
import { useJapaneseVoices, useSpeak } from "@/lib/speech/hooks";

interface Config {
  claude: boolean;
  model: string | null;
  provider?: "openai" | "anthropic" | null;
  whisper: boolean;
  voicevox: boolean;
}

export function SettingsForm() {
  const [s, setS] = useState<SpeechSettings>(DEFAULT_SETTINGS);
  const [cfg, setCfg] = useState<Config | null>(null);
  const voices = useJapaneseVoices();
  const { speak } = useSpeak(s);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setS(loadSettings());
    fetch("/api/config").then((r) => r.json()).then(setCfg).catch(() => {});
  }, []);

  function update(patch: Partial<SpeechSettings>) {
    const next = { ...s, ...patch };
    setS(next);
    saveSettings(next);
  }

  return (
    <div className="max-w-xl space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 text-sm">
        <h2 className="mb-2 font-semibold">サーバー側の設定（.env）</h2>
        {cfg ? (
          <ul className="space-y-1">
            <li>AIモデル：{cfg.claude ? `有効（${cfg.provider === "openai" ? "OpenAI" : "Claude"}・${cfg.model}）` : "未設定。台本モード（オフライン）で動作します"}</li>
            <li>Whisper：{cfg.whisper ? "有効" : "未設定"}</li>
            <li>VOICEVOX：{cfg.voicevox ? "有効" : "未設定"}</li>
          </ul>
        ) : (
          <p>確認中…</p>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">音声認識</h2>
        <label className="flex items-center gap-2">
          <input type="radio" checked={s.stt === "browser"} onChange={() => update({ stt: "browser" })} />
          ブラウザ（Web Speech API）
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" checked={s.stt === "whisper"} disabled={!cfg?.whisper} onChange={() => update({ stt: "whisper" })} />
          Whisper（WHISPER_URL のサーバー）
        </label>
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">患者さんの声</h2>
        <label className="flex items-center gap-2">
          <input type="radio" checked={s.tts === "browser"} onChange={() => update({ tts: "browser" })} />
          ブラウザの日本語音声
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" checked={s.tts === "voicevox"} disabled={!cfg?.voicevox} onChange={() => update({ tts: "voicevox" })} />
          VOICEVOX（ローカル、無料。音声には「VOICEVOX:キャラクター名」のクレジットが必要）
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" checked={s.tts === "off"} onChange={() => update({ tts: "off" })} />
          読み上げなし
        </label>
        {s.tts === "browser" && (
          <div>
            <select
              value={s.voiceName ?? ""}
              onChange={(e) => update({ voiceName: e.target.value || null })}
              className="w-full rounded-lg border border-slate-300 px-2 py-1.5"
            >
              <option value="">自動（自然な声を優先）</option>
              {voices.map((v) => (
                <option key={v.name} value={v.name}>
                  {v.name}
                </option>
              ))}
            </select>
            {voices.length === 0 && <p className="mt-1 text-xs text-slate-500">日本語の音声が見つかりません。OSの設定で日本語音声を追加してください（macOS：Kyoko 拡張版 など）。</p>}
          </div>
        )}
        <label className="flex items-center gap-3">
          速さ
          <input type="range" min={0.7} max={1.3} step={0.05} value={s.rate} onChange={(e) => update({ rate: Number(e.target.value) })} />
          {s.rate.toFixed(2)}
        </label>
        <button type="button" className="rounded-lg border px-3 py-1.5" onClick={() => speak("昨日の夜からお腹が痛いんです。", "女性")}>
          ▶︎ 試しに聞く
        </button>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={s.glossDefault} onChange={(e) => update({ glossDefault: e.target.checked })} />
          英語の注釈を最初から表示する
        </label>
      </section>
    </div>
  );
}
