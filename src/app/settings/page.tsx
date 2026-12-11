import { SettingsForm } from "@/components/SettingsForm";

export const metadata = { title: "設定 | 国試トレーナー" };

export default function SettingsPage() {
  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">設定</h1>
      <SettingsForm />
    </div>
  );
}
