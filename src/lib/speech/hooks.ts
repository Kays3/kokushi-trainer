"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { loadSettings, type SpeechSettings } from "./settings";

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

export function useSettings(): SpeechSettings | null {
  const [s, setS] = useState<SpeechSettings | null>(null);
  useEffect(() => {
    // Read after mount: localStorage is browser-only.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setS(loadSettings());
  }, []);
  return s;
}

/* ------------------------------------------------------------------ */
/* Speech-to-text                                                      */
/* ------------------------------------------------------------------ */

interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

function getRecognitionCtor(): (new () => RecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => RecognitionLike; webkitSpeechRecognition?: new () => RecognitionLike };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Push-to-talk recognition. `browser` uses the Web Speech API (ja-JP);
 * `whisper` records audio and posts it to /api/transcribe.
 */
export function useSpeechInput(provider: "browser" | "whisper", onFinal: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [supported, setSupported] = useState(true);
  const recRef = useRef<RecognitionLike | null>(null);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const finalRef = useRef("");
  const onFinalRef = useRef(onFinal);
  useEffect(() => {
    onFinalRef.current = onFinal;
  }, [onFinal]);

  useEffect(() => {
    const ok =
      provider === "browser"
        ? getRecognitionCtor() !== null
        : typeof window !== "undefined" && typeof window.MediaRecorder !== "undefined";
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupported(ok);
  }, [provider]);

  const start = useCallback(async () => {
    setError(null);
    setInterim("");
    finalRef.current = "";
    if (provider === "browser") {
      const Ctor = getRecognitionCtor();
      if (!Ctor) return setError("このブラウザは音声認識に対応していません（Chrome / Edge / Safari を推奨）。");
      const rec = new Ctor();
      rec.lang = "ja-JP";
      rec.interimResults = true;
      rec.continuous = true;
      rec.onresult = (e) => {
        let fin = "";
        let tmp = "";
        for (let i = 0; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) fin += r[0].transcript;
          else tmp += r[0].transcript;
        }
        finalRef.current = fin;
        setInterim(fin + tmp);
      };
      rec.onerror = (e) => {
        if (e.error !== "no-speech" && e.error !== "aborted") setError(`音声認識エラー: ${e.error}`);
      };
      rec.onend = () => {
        setListening(false);
        const text = finalRef.current.trim();
        if (text) onFinalRef.current(text);
        setInterim("");
      };
      recRef.current = rec;
      rec.start();
      setListening(true);
    } else {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const chunks: Blob[] = [];
        const mr = new MediaRecorder(stream);
        mr.ondataavailable = (e) => chunks.push(e.data);
        mr.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          setListening(false);
          setInterim("文字起こし中…");
          const form = new FormData();
          form.append("file", new Blob(chunks, { type: mr.mimeType }), "speech.webm");
          try {
            const res = await fetch("/api/transcribe", { method: "POST", body: form });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error ?? "transcription failed");
            if (data.text) onFinalRef.current(data.text);
          } catch (err) {
            setError(err instanceof Error ? err.message : "transcription failed");
          } finally {
            setInterim("");
          }
        };
        mediaRef.current = mr;
        mr.start();
        setListening(true);
      } catch {
        setError("マイクを使用できません。ブラウザの許可を確認してください。");
      }
    }
  }, [provider]);

  const stop = useCallback(() => {
    recRef.current?.stop();
    if (mediaRef.current?.state === "recording") mediaRef.current.stop();
  }, []);

  useEffect(
    () => () => {
      recRef.current?.abort();
      if (mediaRef.current?.state === "recording") mediaRef.current.stop();
    },
    [],
  );

  return { listening, interim, error, supported, start, stop };
}

/* ------------------------------------------------------------------ */
/* Text-to-speech                                                      */
/* ------------------------------------------------------------------ */

/** Voices that usually sound natural for Japanese, best first. */
const PREFERRED = [/Kyoko.*(Enhanced|Premium)/i, /O-ren/i, /Otoya/i, /Google 日本語/, /Nanami/i, /Keita/i, /Kyoko/i, /Haruka/i, /Ichiro/i];

export function pickJapaneseVoice(voices: SpeechSynthesisVoice[], preferredName: string | null, sex?: "男性" | "女性") {
  const ja = voices.filter((v) => v.lang.toLowerCase().startsWith("ja"));
  if (preferredName) {
    const v = ja.find((x) => x.name === preferredName);
    if (v) return v;
  }
  const male = /Otoya|Keita|Ichiro|Hattori/i;
  const pool = sex === "男性" ? ja.filter((v) => male.test(v.name)) : sex === "女性" ? ja.filter((v) => !male.test(v.name)) : ja;
  const candidates = pool.length ? pool : ja;
  for (const re of PREFERRED) {
    const v = candidates.find((x) => re.test(x.name));
    if (v) return v;
  }
  return candidates[0] ?? null;
}

export function useJapaneseVoices() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const load = () => setVoices(window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("ja")));
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, []);
  return voices;
}

export function useSpeak(settings: SpeechSettings | null) {
  const [speaking, setSpeaking] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const speak = useCallback(
    async (text: string, sex?: "男性" | "女性") => {
      if (!settings || settings.tts === "off" || typeof window === "undefined") return;
      if (settings.tts === "voicevox") {
        try {
          const res = await fetch("/api/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text, sex: sex ?? "女性" }),
          });
          if (res.ok) {
            const url = URL.createObjectURL(await res.blob());
            audioRef.current?.pause();
            const a = new Audio(url);
            audioRef.current = a;
            a.playbackRate = settings.rate;
            a.onended = () => {
              setSpeaking(false);
              URL.revokeObjectURL(url);
            };
            setSpeaking(true);
            await a.play();
            return;
          }
        } catch {
          /* fall through to the browser voice */
        }
      }
      if (!("speechSynthesis" in window)) return;
      const synth = window.speechSynthesis;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "ja-JP";
      u.rate = settings.rate;
      const v = pickJapaneseVoice(synth.getVoices(), settings.voiceName, sex);
      if (v) u.voice = v;
      u.onstart = () => setSpeaking(true);
      u.onend = () => setSpeaking(false);
      u.onerror = () => setSpeaking(false);
      synth.speak(u);
    },
    [settings],
  );

  const cancel = useCallback(() => {
    audioRef.current?.pause();
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  return { speak, cancel, speaking };
}
