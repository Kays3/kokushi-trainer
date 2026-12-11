import { CASES } from "@/lib/cases";
import { DRILLS } from "@/lib/drills";
import { PracticeSession } from "@/components/PracticeSession";

export const metadata = { title: "今日の練習 | 国試トレーナー" };

export default function PracticePage() {
  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">今日の練習</h1>
      <p className="mb-4 text-sm text-slate-600">5分前後。自分の間違いが優先して出てきます。</p>
      <PracticeSession cases={CASES} drills={DRILLS} />
    </div>
  );
}
