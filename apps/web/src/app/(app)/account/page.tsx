import { requireContext } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { AccountForms } from "./forms";
import { Pharmacies, type PharmacyRow } from "./pharmacies";
import { AvatarUploader } from "@/components/avatar-uploader";
import { Card, CardBody, CardHeader } from "@/components/ui/card";

export const metadata = { title: "My account" };

export default async function AccountPage() {
  const ctx = await requireContext();
  const supabase = await getServerSupabase();
  const [{ data: profile }, { data: roleRows }, { data: ownerRows }] = await Promise.all([
    supabase.from("profiles").select("full_name, phone, email").eq("id", ctx.user.id).single(),
    supabase.from("user_roles").select("org_id, roles(name)").eq("user_id", ctx.user.id),
    supabase.from("memberships").select("org_id").eq("is_owner", true).eq("status", "active").in("org_id", ctx.orgs.map((o) => o.id)),
  ]);
  const pharmacies: PharmacyRow[] = ctx.orgs.map((o) => ({
    id: o.id,
    name: o.name,
    isOwner: o.is_owner,
    owners: (ownerRows ?? []).filter((r) => r.org_id === o.id).length || 1,
    roles: [...new Set((roleRows ?? []).filter((r) => r.org_id === o.id).map((r) => (r.roles as unknown as { name: string } | null)?.name).filter(Boolean) as string[])],
  }));
  return (
    <div className="max-w-2xl">
      <PageHeader title="My account" description={profile?.email} />
      <div className="space-y-4">
        <Card>
          <CardHeader title="Profile photo" description="Shown to colleagues in your pharmacies (staff list, receipts history, approvals). Only people in your pharmacies can see it." />
          <CardBody>
            <AvatarUploader userId={ctx.user.id} name={ctx.user.fullName} src={ctx.user.avatarUrl} />
          </CardBody>
        </Card>
        <Pharmacies rows={pharmacies} activeId={ctx.org.id} />
        <AccountForms fullName={profile?.full_name ?? ""} phone={profile?.phone ?? ""} />
      </div>
    </div>
  );
}
