import type { HistoryTopic } from "@/lib/cases/schema";

/** Katakana → hiragana so that ミゾオチ and みぞおち compare equal. */
function kataToHira(s: string): string {
  return s.replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
}

/**
 * Normalize Japanese free text for comparison: NFKC (full/half width),
 * lower case, katakana→hiragana, drop whitespace and punctuation.
 */
export function normalizeJa(s: string): string {
  return kataToHira(s.normalize("NFKC").toLowerCase()).replace(
    /[\s。、，,．.・？?！!「」『』（）()［］\[\]〜~ー―\-…:：;；"'“”‘’]/g,
    "",
  );
}

function bigrams(s: string): string[] {
  if (s.length < 2) return s ? [s] : [];
  const out: string[] = [];
  for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2));
  return out;
}

/** Sørensen–Dice similarity on character bigrams of normalized text, 0–1. */
export function similarity(a: string, b: string): number {
  const A = bigrams(normalizeJa(a));
  const B = bigrams(normalizeJa(b));
  if (A.length === 0 || B.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const g of A) counts.set(g, (counts.get(g) ?? 0) + 1);
  let overlap = 0;
  for (const g of B) {
    const n = counts.get(g) ?? 0;
    if (n > 0) {
      overlap++;
      counts.set(g, n - 1);
    }
  }
  return (2 * overlap) / (A.length + B.length);
}

/**
 * Keyword cues for each history topic. Used by the offline patient and as a
 * fallback grader; the Claude-backed path does its own classification.
 * Order matters only for readability; detection returns every match.
 */
export const TOPIC_CUES: Record<HistoryTopic, RegExp> = {
  onset: /いつから|いつごろ|いつ頃|始ま|きっかけ|突然|急に|何をしている(とき|時)/,
  duration: /続いて|続きます|(どの|どれ)(くらい|ぐらい)(の期間|前|に|続)|何日|何時間|何週間|何か月|期間/,
  character: /どんな(痛|感じ|色|咳|便|痰)|どのような(痛|感じ|色)|性状|締め|刺す|ズキズキ|色は/,
  location: /どこ|場所|部位|どのあたり|どの辺|移り|移動/,
  radiation: /広が|響|放散|肩|あご|背中/,
  severity: /程度|段階|強さ|ひどさ|どのくらい(痛|強|苦し)|どれくらい(痛|強)|歩くと|息切れ/,
  timing: /以前にも|前にも|初めて|繰り返|波|時間帯|経過|だんだん|同じような/,
  aggravating: /悪くな|ひどくな|強くな|増悪|動くと|食事と|食後|息を吸うと|咳をすると|暑/,
  relieving: /楽にな|和ら|ましにな|姿勢|治ま|おさま/,
  associated: /吐き気|嘔吐|吐い|熱|寒気|冷や汗|冷汗|食欲|下痢|便|尿|おしっこ|咳|痰|息苦し|動悸|体重|しびれ|めまい|ふらつ|ほかに.*症状|他に.*症状|震え/,
  negatives: /血を吐|吐血|血便|黒い便|けが|頭を打/,
  medications: /薬|飲んで(い|ら)|内服|服用|痛み止め|サプリ/,
  allergies: /アレルギー/,
  pastHistory: /既往|持病|手術|入院|健診|検診|ワクチン|今までに.*病気|これまでに.*病気|病気をした|大きな病気|性感染/,
  familyHistory: /家族|ご両親|お父|お母|親御|兄弟|姉妹|遺伝|血縁/,
  social: /タバコ|たばこ|喫煙|吸われ|吸います|お酒|飲酒|仕事|職業|同居|一緒に住|暮らし|旅行|ペット/,
  gynecologic: /生理|月経|妊娠|閉経|出産|避妊/,
};

export function detectTopics(utterance: string): HistoryTopic[] {
  const text = utterance.normalize("NFKC");
  return (Object.keys(TOPIC_CUES) as HistoryTopic[]).filter((t) => TOPIC_CUES[t].test(text));
}
