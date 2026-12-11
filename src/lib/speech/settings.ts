"use client";

export type SttProvider = "browser" | "whisper";
export type TtsProvider = "browser" | "voicevox" | "off";

export interface SpeechSettings {
  stt: SttProvider;
  tts: TtsProvider;
  /** Preferred browser voice name, if any. */
  voiceName: string | null;
  rate: number;
  /** Show English glosses by default. */
  glossDefault: boolean;
}

const KEY = "kokushi.settings.v1";
export const DEFAULT_SETTINGS: SpeechSettings = {
  stt: "browser",
  tts: "browser",
  voiceName: null,
  rate: 1,
  glossDefault: false,
};

export function loadSettings(): SpeechSettings {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(s: SpeechSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private mode etc.: settings just won't persist */
  }
}
