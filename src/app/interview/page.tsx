import { CASES } from "@/lib/cases";
import { InterviewTrainer } from "@/components/InterviewTrainer";

export const metadata = { title: "問診 | 国試トレーナー" };

export default function InterviewPage() {
  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">問診トレーニング</h1>
      <InterviewTrainer cases={CASES} />
    </div>
  );
}
