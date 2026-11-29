import { PERMISSIONS } from "@pharmaxis/core";
import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { RoleMatrix } from "./role-matrix";

export const metadata = { title: "Roles & permissions" };

export default async function RolesPage() {
  const ctx = await requirePermission("staff.view");
  const supabase = await getServerSupabase();
  const { data: roles } = await supabase.from("roles").select("id, name, description, is_system, template_code, role_permissions(permission_code)").eq("org_id", ctx.org.id).order("name");
  return (
    <>
      <PageHeader title="Roles & permissions" description="Owner is fixed. Other roles started from templates and can be adjusted. Changes apply to everyone with the role." breadcrumbs={[{ label: "Staff", href: "/staff" }, { label: "Roles" }]} />
      <RoleMatrix
        canEdit={ctx.can("roles.manage", null)}
        permissions={Object.entries(PERMISSIONS).map(([code, p]) => ({ code, ...p }))}
        roles={(roles ?? []).map((r) => ({ id: r.id, name: r.name, description: r.description ?? "", is_system: r.is_system, permissions: (r.role_permissions as { permission_code: string }[]).map((x) => x.permission_code) }))}
      />
    </>
  );
}
