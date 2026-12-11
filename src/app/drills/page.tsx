import { DRILLS } from "@/lib/drills";
import { DrillRunner } from "@/components/DrillRunner";

export const metadata = { title: "国試ドリル | 国試トレーナー" };

export default function DrillsPage() {
  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">国試ドリル</h1>
      <DrillRunner seedDrills={DRILLS} />
    </div>
  );
}
