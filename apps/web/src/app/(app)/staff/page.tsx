import Link from "next/link";
import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDate } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";
import { CreateLoginButton, InviteButton, MemberActions, ResetPin, RevokeInvite } from "./client";
import { Avatar } from "@/components/ui/avatar";
import { signAvatars } from "@/lib/avatars";

export const metadata = { title: "Staff" };

export default async function StaffPage() {
  const ctx = await requirePermission("staff.view");
  const supabase = await getServerSupabase();
  const canManage = ctx.can("staff.manage", null);
  const [{ data: staff, error }, { data: roles }, { data: invites }, { data: logins }] = await Promise.all([
    supabase.rpc("list_staff", { p_org: ctx.org.id }),
    supabase.from("roles").select("id, name, template_code").eq("org_id", ctx.org.id).order("name"),
    canManage ? supabase.from("staff_invitations").select("id, email, full_name, created_at, expires_at, branch_id").eq("org_id", ctx.org.id).eq("status", "pending").order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
    supabase.rpc("list_staff_logins", { p_org: ctx.org.id }),
  ]);
  const { data: orgRow } = await supabase.from("organisations").select("principal_owner_id").eq("id", ctx.org.id).maybeSingle();
  // The original owner can only be changed by themselves, never by a co-owner.
  const principal = orgRow?.principal_owner_id ?? null;
  const loginOf = new Map(((logins ?? []) as { user_id: string; login_email: string; locked_until: string | null }[]).map((l) => [l.user_id, l]));
  if (error) return <ErrorState message={error.message} />;
  const ids = (staff ?? []).map((s) => s.user_id);
  const { data: photoRows } = ids.length ? await supabase.from("profiles").select("id, avatar_path").in("id", ids) : { data: [] };
  const pathOf = new Map((photoRows ?? []).map((r) => [r.id, r.avatar_path as string | null]));
  const signed = await signAvatars([...pathOf.values()]);
  const photo = (id: string) => { const p = pathOf.get(id); return p ? signed.get(p) ?? null : null; };
  const allBranches = ctx.branches.map((b) => ({ id: b.id, name: b.name }));
  type Role = { role_id: string; role_name: string; branch_id: string | null; branch_name: string | null };
  return (
    <>
      <PageHeader title="Staff & permissions" description="Every person signs in with their own login: a staff login with a PIN, or their own email and password. Roles grant permissions organisation-wide or for one branch, and every sensitive action is checked on the server." actions={<>{ctx.canAnywhere("roles.manage") && <LinkButton href="/staff/roles">Roles & permissions</LinkButton>}{canManage && <CreateLoginButton roles={(roles ?? []).filter((r) => r.template_code !== "owner" || ctx.isOwner)} branches={allBranches} />}{canManage && <InviteButton roles={(roles ?? []).filter((r) => r.template_code !== "owner" || ctx.isOwner)} branches={allBranches} />}</>} />
      <Card className="mb-4" data-tour="staff-list">
        <DataTable rows={staff ?? []} rowKey={(s) => s.user_id} columns={[
          { key: "n", header: "Name", cell: (s) => <span className="flex items-center gap-3"><Avatar name={s.full_name || s.email} src={photo(s.user_id)} size="md" /><span><span className="font-medium">{s.full_name || s.email}</span>{s.is_owner && <Badge tone="forest" className="ml-2">{s.user_id === principal ? "Original owner" : "Owner"}</Badge>}{s.user_id === ctx.user.id && <span className="ml-2 text-xs text-muted">(you)</span>}<span className="block text-xs text-muted">{s.email}{loginOf.has(s.user_id) && <Badge tone="gold" className="ml-2">PIN login</Badge>}{loginOf.get(s.user_id)?.locked_until && <Badge tone="danger" className="ml-1">Locked</Badge>}</span></span></span> },
          { key: "r", header: "Roles", cell: (s) => <span className="flex flex-wrap gap-1">{(s.roles as unknown as Role[]).map((r, i) => <Badge key={i} tone="brand">{r.role_name}{r.branch_name ? ` · ${r.branch_name}` : " · all branches"}</Badge>)}</span> },
          { key: "j", header: "Joined", cell: (s) => fmtDate(s.joined_at, ctx.org.timezone) },
          { key: "s", header: "Status", cell: (s) => <StatusBadge status={s.status} /> },
          ...(canManage ? [{ key: "a", header: "", cell: (s: { user_id: string; is_owner: boolean; status: string; full_name: string; roles: unknown }) => (s.user_id !== ctx.user.id && s.user_id !== principal && (!s.is_owner || ctx.isOwner) ? <MemberActions userId={s.user_id} name={s.full_name} active={s.status === "active"} current={(s.roles as Role[]).map((r) => ({ role_id: r.role_id, branch_id: r.branch_id }))} roles={(roles ?? []).filter((r) => r.template_code !== "owner" || ctx.isOwner)} branches={allBranches} isOwner={s.is_owner} viewerIsOwner={ctx.isOwner} photoUrl={photo(s.user_id)} pinReset={loginOf.has(s.user_id) ? <ResetPin userId={s.user_id} name={s.full_name} locked={!!loginOf.get(s.user_id)?.locked_until} /> : null} /> : null) }] : []),
        ]} />
      </Card>
      {canManage && (invites ?? []).length > 0 && (
        <Card>
          <CardHeader title="Pending invitations" description="People join automatically when they sign up or sign in with the invited email." />
          <DataTable rows={invites ?? []} rowKey={(i) => i.id} columns={[
            { key: "e", header: "Email", cell: (i) => i.email }, { key: "n", header: "Name", cell: (i) => i.full_name },
            { key: "c", header: "Invited", cell: (i) => fmtDate(i.created_at, ctx.org.timezone) }, { key: "x", header: "Expires", cell: (i) => fmtDate(i.expires_at, ctx.org.timezone) },
            { key: "a", header: "", cell: (i) => <RevokeInvite id={i.id} /> },
          ]} />
        </Card>
      )}
      <p className="mt-3 text-xs text-muted">Removing a role or suspending a member takes effect on their next request. <Link href="/compliance/audit?q=staff" className="underline">View staff changes in the audit trail</Link>.</p>
    </>
  );
}
