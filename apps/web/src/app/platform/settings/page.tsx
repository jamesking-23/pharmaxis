import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { getServerSupabase } from "@/lib/supabase/server";
import { requirePlatformAdmin } from "@/lib/platform";
import { SettingsForm } from "../client";

export const metadata = { title: "Settings" };

export default async function PlatformSettingsPage() {
  await requirePlatformAdmin();
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("platform_get_settings");
  if (error) throw new Error(error.message);
  const s = (data ?? {}) as { trial_days?: number; offline_grace_hours?: number; payment_instructions?: string | null };
  return (
    <>
      <PageHeader title="Settings" description="Rules that apply to every pharmacy." />
      <Card className="max-w-3xl">
        <CardBody>
          <SettingsForm trialDays={s.trial_days ?? 14} grace={s.offline_grace_hours ?? 72} instructions={s.payment_instructions ?? ""} />
        </CardBody>
      </Card>
    </>
  );
}
