// Creates the staff login used by the Android E2E flow (e2estaff@pharmaxis.shop, PIN 482915) through the
// local staff-auth Edge Function, exactly as an administrator would. Local Supabase only.
const API = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const KEY = process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
if (!/127\.0\.0\.1|localhost/.test(API)) throw new Error("local Supabase only");
const j = (r) => r.json();
const tok = await fetch(`${API}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: KEY, "content-type": "application/json" }, body: JSON.stringify({ email: "owner@demo.pharmaxis.local", password: "DemoPass2026!" }) }).then(j);
if (!tok.access_token) throw new Error(`owner sign-in failed: ${JSON.stringify(tok)}`);
const H = { apikey: KEY, authorization: `Bearer ${tok.access_token}`, "content-type": "application/json" };
const [m] = await fetch(`${API}/rest/v1/memberships?select=org_id&user_id=eq.${tok.user.id}&is_owner=eq.true`, { headers: H }).then(j);
const roles = await fetch(`${API}/rest/v1/roles?select=id,template_code&org_id=eq.${m.org_id}`, { headers: H }).then(j);
const cashier = roles.find((r) => r.template_code === "cashier");
for (let i = 0; i < 20; i++) {
  const res = await fetch(`${API}/functions/v1/staff-auth`, { method: "POST", headers: H, body: JSON.stringify({ action: "create", org_id: m.org_id, full_name: "Esther Staff", login_name: "e2estaff", pin: "482915", role_ids: [cashier.id], branch_id: null }) }).then(j).catch((e) => ({ ok: false, error: String(e) }));
  if (res.ok || /taken/.test(res.error ?? "")) { console.log("staff login ready", res.email ?? "e2estaff@pharmaxis.shop"); process.exit(0); }
  console.log("waiting for staff-auth…", res.error ?? res.message ?? res); await new Promise((r) => setTimeout(r, 3000));
}
throw new Error("could not create the E2E staff login");
