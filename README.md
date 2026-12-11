# kokushi-trainer

A practice trainer for the Japanese National Medical Licensing Examination (医師国家試験), written for physicians whose Japanese is at JLPT N2–N1 level and who trained in another system (USMLE, for example). The interface is in Japanese. English glosses appear when you ask for them: tap a dotted term, or switch on **EN** in the header.

The app uses no flashcard decks. You take a history from a simulated patient, answer exam-style questions, and the errors you make come back as short exercises mixed into later sessions.

> This is a study tool built on simulated cases. It is not clinical guidance. The seed content was written with care and checked against current Japanese guidelines, but it has not had formal peer review. Please open an issue if you find an error.

## Status

| Module | State |
|---|---|
| 1. 問診 voice trainer | MVP |
| 3. 国試-style drills | MVP: 24 original seed items covering all 16 areas (a 5-item くも膜下出血 variant set in 神経 with per-option notes and sources), shuffled options, a 復習 list of missed items, timed mode, and model-generated items |
| 4. Micro-exercises | MVP: five exercise types on a hidden spacing schedule, mixed into sessions |
| 2. 診察 trainer (animated body, heart and lung audio) | Not started. The interview has a text-only exam panel for now |
| 5. Images (ECG, CXR, CT, endoscopy, skin) | Not started. The schema already holds attribution for Commons images and ids for SVG schematics |
| 6. 古文 reading strand | Not started |

## How it works

**問診.** You pick a patient by chief complaint; the diagnosis stays hidden. You speak Japanese as the doctor (Web Speech API, or Whisper if configured) and the patient answers by voice. A separate coach call reviews each of your turns. When the phrasing is wrong or clearly unnatural, it shows one short correction under your line (献血 → 採血, 「どのぐらいにしてますか」 → 「どのくらい続いていますか」). Vitals, exam findings, labs and imaging come straight from the case file when you open them, so the model never generates them. When you finish, the 振り返り shows the diagnosis, whether yours matched, the key findings, the essential history topics you missed, phrases worth keeping and your mistakes. A 2–3 minute exercise set built from that session follows.

**Patient role and leakage.** The patient prompt receives only the persona and the scripted history. The diagnosis, findings, labs and teaching points are left out of the prompt entirely, so the patient cannot reveal them, and it is told not to invent anything outside the script. One test checks that no accepted diagnosis term appears anywhere in what the patient sees. A second checks that the prompt omits findings and lab values. This is a stronger guarantee than putting the whole case in the prompt and asking the model to keep quiet. It also means the patient cannot answer questions the script does not cover; it says it doesn't know.

**国試 drills.** Five-choice items in the exam's 一般 and 臨床 formats, including 「2つ選べ」 items. Explanations are in Japanese with English notes. Every item is original; none is copied from a real exam. With an API key you can generate further original items per area. They are checked against the same schema and stored locally.

**Micro-exercises.** There are five types: fix the phrase, quick reply (8 seconds), fill the gap, explain to the patient, and spot the clue. They come from three sources: your own corrections, the essential topics you missed, and seed items in each case. They appear after an interview, between drill questions (one after every three), and in 今日の練習. Scheduling is a simple Leitner scheme with intervals of 10 min, 1, 3, 7, 16 and 35 days. A wrong answer puts the item back in the first box, and items you keep missing are weighted to come back first. The schedule never appears in the UI.

**Grading.** Fill-the-gap and spot-the-clue are graded locally, with Japanese normalization: katakana/hiragana and full/half-width are treated as equal. Free-speech answers (fix the phrase, quick reply, explain) go to Claude when a key is set. Otherwise they fall back to rule-based grading by character-bigram similarity and topic cues. The rule-based grader is cruder; expect it to miss some valid paraphrases.

**Offline mode.** Without an API key the whole app still runs. A keyword router answers from the scripted history, a small list of common learner errors drives corrections, and grading uses the local rules. This mode works for trying the app and for development; the conversation is noticeably more rigid.

## Setup

Requirements: Node.js 22 or later, and Chrome, Edge or Safari for speech recognition.

```bash
git clone https://github.com/Kays3/kokushi-trainer.git
```

```bash
cd kokushi-trainer && npm install
```

```bash
cp .env.example .env.local
```

Add your Anthropic API key to `.env.local` as `ANTHROPIC_API_KEY`. The key is read on the server only and never reaches the browser. Leave it empty to use offline mode.

```bash
npm run dev
```

Open http://localhost:3000 and allow microphone access when the browser asks.

### Voice options

- **Speech-to-text.** The default is the browser's Web Speech API (ja-JP). In Chrome and Edge this sends audio to the browser vendor's speech service. For a local alternative, run an OpenAI-compatible Whisper server (for example [speaches](https://github.com/speaches-ai/speaches), which uses faster-whisper), set `WHISPER_URL`, and choose Whisper under 設定. `WHISPER_URL` could also point at a paid hosted API; that is a cost decision the app does not make for you.
- **Patient voice.** The default is the browser's Japanese voice. On macOS, installing the enhanced Kyoko or Otoya voice (System Settings → Accessibility → Spoken Content) sounds far better than the compact default. For a more natural voice at no cost, run a local [VOICEVOX](https://voicevox.hiroshiba.jp/) engine and set `VOICEVOX_URL`. Each VOICEVOX character has its own terms of use, and shared audio needs a credit line such as `VOICEVOX:ずんだもん`. Speaker ids differ between engine versions; check `GET /speakers`.

No paid speech service is configured. Neural TTS from Google, Azure or OpenAI, or hosted Whisper, would be an explicit opt-in.

### Claude API usage

Calls use `claude-opus-5-5` by default (set `CLAUDE_MODEL` to override) and go through structured outputs:

| Call | When | Effort |
|---|---|---|
| Patient reply | every doctor turn | low |
| Phrase coach | every doctor turn, in parallel with the patient | low |
| 振り返り narrative | once per interview | medium |
| Exercise grading | free-speech exercises only | low |
| Drill generation | on request | high |

System prompts are marked for prompt caching. Server-side refusal fallback (`fallbacks: "default"`) is on, so a rare policy decline is retried on the default fallback model rather than failing; remove it in `src/lib/claude/server.ts` if you would rather not. Cost depends on how long you talk. A 15-turn interview makes about 31 calls, most of them short.

## Data and privacy

Progress, mistake history, interview transcripts and generated drill items stay in the browser's IndexedDB. Nothing is stored on a server. Clearing site data resets progress. With a key configured, what you say in the interview and your exercise answers are sent to the Claude API to produce replies and grades.

## Case format

Each case is a JSON file in `src/data/cases/`. All of them are validated by the Zod schema in `src/lib/cases/schema.ts`:

- `id`, `area` (one of the 16 areas), `chiefComplaint` {ja, en}
- `hiddenDiagnosis` {ja, en, accepted[]}: `accepted` lists synonyms that count as correct
- `persona`: age, sex, occupation, speechStyle, openingLine, demeanor
- `history`: patient-voice answers for onset, duration, character, location, radiation, severity, timing, aggravating, relieving, associated, negatives, medications, allergies, pastHistory, familyHistory, social and, where relevant, gynecologic. The schema requires `gynecologic` for women aged 12–55.
- `vitals`, `examFindings[]` (region × maneuver 視診/聴診/打診/触診, with a `key` flag), `labs[]`, `imaging[]` (an optional `image` is either a Commons reference with author/license/source page, or a schematic id)
- `keyPhrases[]`, `essentialTopics[]`, `teachingPoints[]`
- `exerciseSeeds`: fixPhrase, quickReply, fillGap (with ＿＿), explain, spotClue

The ten seed cases are acute appendicitis (心窩部痛 → 右下腹部痛, 反跳痛, WBC 14,000, CRP 5.2), inferior STEMI, community-acquired pneumonia with A-DROP 3, NSAID ulcer bleeding, acute cholecystitis, a left ureteral stone, subarachnoid hemorrhage, Graves' disease, iron-deficiency anemia from fibroids, and a ruptured ectopic pregnancy.

To add a case, copy an existing JSON file, edit it, import it in `src/lib/cases/index.ts`, and run `npm test`.

## Repository layout

```
src/
  app/                 pages (/, /interview, /drills, /practice, /settings) and API routes
    api/patient        patient reply + phrase correction
    api/debrief        振り返り and follow-up exercises
    api/grade          micro-exercise grading
    api/drills/generate original drill items
    api/transcribe     optional Whisper proxy
    api/tts            optional VOICEVOX proxy
  components/          InterviewTrainer, DrillRunner, PracticeSession, ExerciseCard, Gloss, ...
  data/cases/*.json    seed cases
  data/drills.json     seed drill items
  lib/cases            case schema and loader
  lib/drills           drill schema, loader, grading
  lib/exercises        exercise types, builders, local grader
  lib/srs              hidden spacing schedule
  lib/interview        offline patient, offline coach, debrief logic
  lib/claude           Claude client (server only) and prompts
  lib/speech           speech recognition / synthesis hooks
  lib/storage          IndexedDB
tests/                 vitest: case schema, grading, schedule, interview logic
```

## Development

```bash
npm test
```

```bash
npm run lint && npm run typecheck && npm run build
```

The tests cover the case schema (including the leakage checks), the drill schema and grading, the local exercise grader, the spacing schedule and the interview logic. They do not call the Claude API, and they do not exercise the UI or speech in a browser.

## Known limitations

- Web Speech API accuracy on medical Japanese is uneven: kanji for rarer terms often come back wrong. Corrections are tuned to ignore recognition slips, but some false corrections will slip through.
- Offline mode answers only questions whose keywords it recognizes.
- The seed drill bank is small (20 items). Generated items are validated for structure, not for medical accuracy. Read them critically.
- The exam panel is text only until module 2 is built.

## Artwork

The decorative images are cropped, compressed copies of plates from 『解体新書』 (Sugita Genpaku, Maeno Ryōtaku and others, 1774). The work is in the public domain. Each image's caption in the app links to its Wikimedia Commons file page, and `src/lib/art.ts` records the same source:

- 筋篇図 (home page): [File:Chiikigakusaga_kaitaishinsho1-0032.jpg](https://commons.wikimedia.org/wiki/File:Chiikigakusaga_kaitaishinsho1-0032.jpg)
- 「解體圖」 from the frontispiece by Odano Naotake (header and drills): [File:KaitaiShinsho-Frontispiece.jpg](https://commons.wikimedia.org/wiki/File:KaitaiShinsho-Frontispiece.jpg)
- A text page used as a faint texture (drills): [File:Kaitaishinsho2-0038.jpg](https://commons.wikimedia.org/wiki/File:Kaitaishinsho2-0038.jpg)

Animations use `motion` and follow the operating system's reduce-motion setting.

## License

MIT. Seed cases and drill items are original content released under the same license.
