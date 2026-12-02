// Supabase Edge Function: staff system logins (<name>@pharmaxis.shop + 6-digit PIN).
//
// POST { action: "login", email, pin }
//   Public (no user JWT). Verifies the PIN in the database (verify_staff_pin: bcrypt, 5-try lockout,
//   audit trail), then issues a normal Supabase session for that user without sending any email
//   (admin generateLink → verifyOtp). Returns { ok, session, user } or { ok: false, code }.
//
// POST { action: "create", org_id, full_name, login_name, pin, role_ids, branch_id }
//   Requires the administrator's JWT (Authorization: Bearer …). Permission and validation run in
//   prepare_staff_account / provision_staff_account as that administrator (staff.manage). Only the
//   Auth user creation itself uses the service role, because Auth has no user-level API for it.
//
// Deployed with verify_jwt = false (login has no user JWT); "create" checks the JWT itself.
import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// Legacy anon key where available; otherwise the project's publishable key.
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? (() => {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}") as Record<string, string>;
    return keys.default ?? Object.values(keys)[0] ?? "";
  } catch {
    return "";
  }
})();

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const noSession = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = () => createClient(SUPABASE_URL, SERVICE_KEY, noSession);

function randomPassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(36));
  return btoa(String.fromCharCode(...bytes)); // 48 chars; never stored or shown anywhere
}

const str = (v: unknown, max = 200) => (typeof v === "string" ? v.slice(0, max) : "");

async function login(body: Record<string, unknown>) {
  const email = str(body.email, 80).trim().toLowerCase();
  const pin = str(body.pin, 12);
  if (!email || !pin) return json({ ok: false, code: "invalid" }, 400);
  const db = admin();
  const { data, error } = await db.rpc("verify_staff_pin", { p_email: email, p_pin: pin });
  if (error) return json({ ok: false, code: "error" }, 500);
  const result = data as { ok: boolean; code?: string; until?: string; remaining?: number; user_id?: string; full_name?: string };
  if (!result.ok) return json({ ok: false, code: result.code, until: result.until ?? null, remaining: result.remaining ?? null }, 401);

  const link = await db.auth.admin.generateLink({ type: "magiclink", email });
  const tokenHash = link.data?.properties?.hashed_token;
  if (link.error || !tokenHash) return json({ ok: false, code: "error" }, 500);
  const anon = createClient(SUPABASE_URL, ANON_KEY, noSession);
  const verified = await anon.auth.verifyOtp({ type: "magiclink", token_hash: tokenHash });
  const s = verified.data.session;
  if (verified.error || !s) return json({ ok: false, code: "error" }, 500);
  return json({
    ok: true,
    session: { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at, expires_in: s.expires_in, token_type: s.token_type },
    user: { id: result.user_id, email, full_name: result.full_name ?? "" },
  });
}

async function create(req: Request, body: Record<string, unknown>) {
  const authHeader = req.headers.get("authorization") ?? "";
  if (!/^Bearer\s+\S+/.test(authHeader)) return json({ ok: false, error: "not_authenticated" }, 401);
  const asAdmin = createClient(SUPABASE_URL, ANON_KEY, { ...noSession, global: { headers: { Authorization: authHeader } } });
  const { data: who } = await asAdmin.auth.getUser(authHeader.replace(/^Bearer\s+/, ""));
  if (!who.user) return json({ ok: false, error: "not_authenticated" }, 401);

  const roleIds = Array.isArray(body.role_ids) ? body.role_ids.filter((x): x is string => typeof x === "string").slice(0, 20) : [];
  const args = {
    p_org: str(body.org_id, 40),
    p_full_name: str(body.full_name, 120).trim(),
    p_role_ids: roleIds,
    p_branch: typeof body.branch_id === "string" && body.branch_id ? body.branch_id : null,
    p_pin: str(body.pin, 12),
  };
  const prepared = await asAdmin.rpc("prepare_staff_account", { ...args, p_local: str(body.login_name, 40) });
  if (prepared.error) return json({ ok: false, error: prepared.error.message }, 400);
  const email = prepared.data as string;

  const db = admin();
  const created = await db.auth.admin.createUser({
    email,
    password: randomPassword(),
    email_confirm: true, // no confirmation email is ever sent to the staff domain
    app_metadata: { system_account: true },
    user_metadata: { full_name: args.p_full_name },
  });
  if (created.error || !created.data.user) {
    const taken = /already|exists|registered/i.test(created.error?.message ?? "");
    return json({ ok: false, error: taken ? "login_name_taken" : "Could not create the login. Please try again." }, taken ? 409 : 500);
  }
  const userId = created.data.user.id;
  const provisioned = await asAdmin.rpc("provision_staff_account", { ...args, p_user: userId });
  if (provisioned.error) {
    await db.auth.admin.deleteUser(userId); // nothing else references the brand-new user yet
    return json({ ok: false, error: provisioned.error.message }, 400);
  }
  return json({ ok: true, email, user_id: userId });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }
  try {
    if (body.action === "login") return await login(body);
    if (body.action === "create") return await create(req, body);
    return json({ ok: false, error: "unknown_action" }, 400);
  } catch {
    return json({ ok: false, code: "error", error: "Unexpected error" }, 500);
  }
});
