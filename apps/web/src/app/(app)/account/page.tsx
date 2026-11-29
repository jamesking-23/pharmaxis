import { requireContext } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { AccountForms } from "./forms";

export const metadata = { title: "My account" };

export default async function AccountPage() {
  const ctx = await requireContext();
  const { data: profile } = await (await getServerSupabase()).from("profiles").select("full_name, phone, email").eq("id", ctx.user.id).single();
  return (
    <div className="max-w-2xl">
      <PageHeader title="My account" description={profile?.email} />
      <AccountForms fullName={profile?.full_name ?? ""} phone={profile?.phone ?? ""} />
    </div>
  );
}
