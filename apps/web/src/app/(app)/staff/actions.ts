"use server";
import { inviteSchema, loginNameError, pinError } from "@pharmaxis/core";
import { callRpc, done, fail, type ActionState } from "@/lib/actions";
import { requireContext } from "@/lib/session";
import { getAdminAuthClient, getServerSupabase } from "@/lib/supabase/server";
import { SITE_URL } from "@/lib/env";
import { staffAuth } from "@/lib/staff-auth";
import { parseDbError } from "@pharmaxis/core";

export async function inviteStaff(input: { email: string; full_name: string; role_ids: string[]; branch_id: string | null }): Promise<ActionState> {
  const ctx = await requireContext();
  const p = inviteSchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]!.message);
  const r = await callRpc<string>("create_staff_invitation", { p_org: ctx.org.id, p_email: p.data.email, p_full_name: p.data.full_name, p_role_ids: p.data.role_ids, p_branch: p.data.branch_id ?? null });
  if (r.error) return fail(r.error);
  // The invitation is authorised and recorded above (RLS + permission check). The secret key is used
  // only to send the Supabase Auth invitation email, which has no user-level API.
  const adminAuth = getAdminAuthClient();
  if (!adminAuth) return done(`Invitation created. Email sending is not configured: ask ${p.data.email} to sign up at ${SITE_URL}/signup with this email address.`, ["/staff"]);
  const { error } = await adminAuth.inviteUserByEmail(p.data.email, { redirectTo: `${SITE_URL}/auth/callback?next=/reset-password`, data: { full_name: p.data.full_name } });
  if (error && !/already been registered|already registered/i.test(error.message)) return done(`Invitation recorded, but the email could not be sent (${error.message}). Ask them to sign up with this email.`, ["/staff"]);
  return done(error ? `${p.data.email} already has an account — they'll join when they next sign in.` : `Invitation emailed to ${p.data.email}`, ["/staff"]);
}

export async function revokeInvitation(id: string): Promise<ActionState> {
  const r = await callRpc("revoke_staff_invitation", { p_id: id });
  return r.error ? fail(r.error) : done("Invitation revoked", ["/staff"]);
}

export async function setMemberRoles(userId: string, assignments: { role_id: string; branch_id: string | null }[]): Promise<ActionState> {
  const ctx = await requireContext();
  if (assignments.length === 0) return fail("Assign at least one role (or suspend the member instead).");
  const r = await callRpc("set_member_roles", { p_org: ctx.org.id, p_user: userId, p_assignments: assignments });
  return r.error ? fail(r.error) : done("Roles updated", ["/staff"]);
}

export async function setMemberStatus(userId: string, active: boolean): Promise<ActionState> {
  const ctx = await requireContext();
  const r = await callRpc("set_member_status", { p_org: ctx.org.id, p_user: userId, p_status: active ? "active" : "suspended" });
  return r.error ? fail(r.error) : done(active ? "Access restored" : "Access suspended", ["/staff"]);
}

export async function saveRole(roleId: string | null, name: string, description: string, permissions: string[]): Promise<ActionState> {
  const ctx = await requireContext();
  if (name.trim().length < 2) return fail("Enter a role name");
  const supabase = await getServerSupabase();
  let id = roleId;
  if (!id) {
    const { data, error } = await supabase.from("roles").insert({ org_id: ctx.org.id, name: name.trim(), description }).select("id").single();
    if (error) return fail(error.code === "23505" ? "A role with this name exists." : error.message);
    id = data.id;
  } else {
    const { error } = await supabase.from("roles").update({ name: name.trim(), description }).eq("id", id);
    if (error) return fail(error.message);
    const { error: de } = await supabase.from("role_permissions").delete().eq("role_id", id);
    if (de) return fail(de.message);
  }
  if (permissions.length) {
    const { error } = await supabase.from("role_permissions").insert(permissions.map((p) => ({ role_id: id!, permission_code: p })));
    if (error) return fail(error.message);
  }
  return done(roleId ? "Role updated" : "Role created", ["/staff/roles", "/staff"]);
}

export async function removeMember(userId: string, reason: string): Promise<ActionState> {
  const ctx = await requireContext();
  const r = await callRpc("remove_member", { p_org: ctx.org.id, p_user: userId, p_reason: reason || null });
  return r.error ? fail(r.error) : done("Member removed. Their past records are kept.", ["/staff"]);
}

export async function makeOwner(userId: string, keepMyOwnership: boolean): Promise<ActionState> {
  const ctx = await requireContext();
  const r = await callRpc("transfer_ownership", { p_org: ctx.org.id, p_user: userId, p_keep_current_owner: keepMyOwnership });
  return r.error ? fail(r.error) : done(keepMyOwnership ? "Co-owner added" : "Ownership transferred. You are now an administrator.", ["/", "/staff"]);
}

/** Creates <login>@pharmaxis.shop with a PIN. Permission checks run in the database as this user. */
export async function createStaffLogin(input: { full_name: string; login_name: string; pin: string; role_id: string; branch_id: string | null }): Promise<ActionState & { email?: string }> {
  const ctx = await requireContext();
  if (input.full_name.trim().length < 2) return fail("Enter the staff member's full name.");
  const nameErr = loginNameError(input.login_name);
  if (nameErr) return fail(nameErr);
  const pinErr = pinError(input.pin);
  if (pinErr) return fail(pinErr);
  if (!input.role_id) return fail("Choose a role.");
  const supabase = await getServerSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return fail("Your session has expired. Please sign in again.");
  const r = await staffAuth<{ ok: boolean; email?: string; error?: string }>(
    { action: "create", org_id: ctx.org.id, full_name: input.full_name.trim(), login_name: input.login_name, pin: input.pin, role_ids: [input.role_id], branch_id: input.branch_id },
    session.access_token,
  );
  if (!r || !r.ok) return fail(r?.error ? parseDbError(r.error).message : "The staff login service is unavailable. Please try again.");
  return { ...done(`Staff login ${r.email} created`, ["/staff"]), email: r.email };
}

export async function checkLoginName(loginName: string): Promise<{ available: boolean | null }> {
  const ctx = await requireContext();
  if (loginNameError(loginName)) return { available: null };
  const r = await callRpc<boolean>("staff_login_available", { p_org: ctx.org.id, p_local: loginName });
  return { available: r.error ? null : Boolean(r.data) };
}

export async function resetStaffPin(userId: string, pin: string): Promise<ActionState> {
  const ctx = await requireContext();
  const pinErr = pinError(pin);
  if (pinErr) return fail(pinErr);
  const r = await callRpc("reset_staff_pin", { p_org: ctx.org.id, p_user: userId, p_pin: pin });
  return r.error ? fail(r.error) : done("PIN updated. Any lockout has been cleared.", ["/staff"]);
}

/** First free login for a full name: ivankayanja, or ivankayanja2, ivankayanja3… when taken. */
export async function suggestStaffLogin(fullName: string): Promise<{ login: string | null }> {
  const ctx = await requireContext();
  if (fullName.trim().length < 2) return { login: null };
  const r = await callRpc<string | null>("suggest_staff_login", { p_org: ctx.org.id, p_full_name: fullName });
  return { login: r.error ? null : (r.data ?? null) };
}
