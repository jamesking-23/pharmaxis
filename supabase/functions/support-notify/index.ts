// Supabase Edge Function: emails about support requests.
//   POST { ticket_id }  with the caller's own access token (verify_jwt on).
// The caller must be able to see the ticket (checked by get_support_ticket as the caller).
// It looks at the latest message on the ticket:
//   - written by the reporter (or a brand-new request) → email the support team
//   - written by PharmAxis Support                     → email the reporter (unless their login is a staff
//                                                        system account, which has no real inbox)
// Emails carry the reference, title and a link only — never the description, messages or diagnostics.
// The Resend idempotency key is the ticket + message count, so repeated calls never send twice.
//
// Secrets (supabase secrets set …):
//   RESEND_API_KEY        email provider key (optional — without it nothing is sent and the call says so)
//   SUPPORT_NOTIFY_EMAIL  comma-separated support inbox(es); without it, PharmAxis staff with the
//                         support or admin role (public.platform_staff) are emailed
//   SUPPORT_FROM_EMAIL    verified sender (falls back to REPORT_FROM_EMAIL, then Resend's test sender)
//   APP_URL               web app base URL for links
import { createClient } from "jsr:@supabase/supabase-js@2";

const STAFF_EMAIL_DOMAIN = "pharmaxis.shop"; // keep in sync with packages/core/src/staff.ts
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function renderEmail(o: { heading: string; intro: string; reference: string; subject: string; org: string; link: string }) {
  const html = `<!doctype html><html><body style="margin:0;background:#F6F8FA;font-family:Inter,Segoe UI,Roboto,Arial,sans-serif;color:#0B2E24">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%">
<tr><td style="background:#0B2E24;color:#fff;padding:18px 22px;border-radius:12px 12px 0 0">
<div style="font-size:13px;opacity:.75">PharmAxis · Help &amp; Support</div>
<div style="font-size:20px;font-weight:700;margin-top:2px">${esc(o.heading)}</div></td></tr>
<tr><td style="background:#fff;padding:20px 22px;border:1px solid #E3E8EE;border-top:0;border-radius:0 0 12px 12px">
<p style="font-size:14px;margin:0 0 14px">${esc(o.intro)}</p>
<table cellpadding="0" cellspacing="0" style="font-size:14px;margin-bottom:16px">
<tr><td style="color:#64748B;padding:3px 14px 3px 0">Reference</td><td style="font-family:monospace;font-weight:700">${esc(o.reference)}</td></tr>
<tr><td style="color:#64748B;padding:3px 14px 3px 0">Title</td><td>${esc(o.subject)}</td></tr>
<tr><td style="color:#64748B;padding:3px 14px 3px 0">Pharmacy</td><td>${esc(o.org)}</td></tr></table>
<a href="${esc(o.link)}" style="display:inline-block;background:#1B6B4F;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600;font-size:14px">Open the request</a>
<p style="font-size:12px;color:#64748B;margin-top:18px">For privacy, the details stay in PharmAxis. Sign in to read and reply.</p>
</td></tr></table></td></tr></table></body></html>`;
  const text = `${o.heading}\n\n${o.intro}\nReference: ${o.reference}\nTitle: ${o.subject}\nPharmacy: ${o.org}\n\n${o.link}`;
  return { html, text };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return new Response("Unauthorized", { status: 401 });
  const body = await req.json().catch(() => ({}));
  const ticketId = String(body?.ticket_id ?? "");
  if (!UUID.test(ticketId)) return Response.json({ error: "ticket_id required" }, { status: 400 });

  const url = Deno.env.get("SUPABASE_URL")!;
  const asCaller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: view, error } = await asCaller.rpc("get_support_ticket", { p_ticket: ticketId });
  if (error || !view) return Response.json({ error: "not_found" }, { status: 404 });

  const t = view.ticket as Record<string, string>;
  const messages = (view.messages ?? []) as { from_support: boolean }[];
  const last = messages[messages.length - 1];
  const toSupport = !last || !last.from_support;
  if (toSupport && !view.is_reporter && !view.can_support) return Response.json({ sent: false, reason: "not_reporter" });
  if (!toSupport && !view.can_support) return Response.json({ sent: false, reason: "not_support" });

  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return Response.json({ sent: false, reason: "no_provider" });
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const appUrl = (Deno.env.get("APP_URL") ?? "https://pharmaxis-one.vercel.app").replace(/\/$/, "");

  let to: string[] = [];
  let link: string;
  if (toSupport) {
    to = (Deno.env.get("SUPPORT_NOTIFY_EMAIL") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    if (!to.length) {
      const { data: staff } = await admin.from("platform_staff").select("user_id").in("role", ["support", "admin"]);
      const ids = (staff ?? []).map((s) => s.user_id);
      if (ids.length) {
        const { data: profiles } = await admin.from("profiles").select("email").in("id", ids);
        to = (profiles ?? []).map((p) => p.email).filter(Boolean);
      }
    }
    link = `${appUrl}/help/requests/${ticketId}`;
  } else {
    const { data: reporter } = await admin.from("profiles").select("email").eq("id", t.created_by).maybeSingle();
    const email = reporter?.email ?? "";
    if (email && !email.toLowerCase().endsWith(`@${STAFF_EMAIL_DOMAIN}`)) to = [email];
    link = `${appUrl}/help/requests/${ticketId}`;
  }
  to = [...new Set(to.map((e) => e.toLowerCase()))].filter((e) => e.includes("@")).slice(0, 20);
  if (!to.length) return Response.json({ sent: false, reason: "no_recipient" });

  const isNew = messages.length === 0;
  const heading = toSupport ? (isNew ? `New support request ${t.reference}` : `Customer replied on ${t.reference}`) : `PharmAxis Support replied on ${t.reference}`;
  const intro = toSupport
    ? (isNew ? `${t.reporter_name || "A user"} sent a new ${t.kind === "question" ? "question" : "problem report"}.` : `${t.reporter_name || "The customer"} added a message.`)
    : "There is a new reply on your support request.";
  const mail = renderEmail({ heading, intro, reference: t.reference, subject: t.subject, org: t.org_name, link });
  const from = Deno.env.get("SUPPORT_FROM_EMAIL") ?? Deno.env.get("REPORT_FROM_EMAIL") ?? "PharmAxis Support <onboarding@resend.dev>";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": `support-${ticketId}-${messages.length}` },
    body: JSON.stringify({ from, to, subject: heading, html: mail.html, text: mail.text }),
  });
  if (!res.ok) return Response.json({ sent: false, reason: "provider_error", status: res.status }, { status: 502 });
  return Response.json({ sent: true, recipients: to.length });
});
