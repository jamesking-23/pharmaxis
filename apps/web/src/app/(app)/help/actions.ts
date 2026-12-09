"use server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { callRpc } from "@/lib/actions";
import { getServerSupabase } from "@/lib/supabase/server";
import { requireContext } from "@/lib/session";
import { APP_VERSION } from "@/lib/help";

/** Emails support (new request / customer reply) or the reporter (support reply) once the response is sent. Never blocks or fails the action. */
async function notifySupport(ticketId: string) {
  const supabase = await getServerSupabase();
  after(async () => {
    try { await supabase.functions.invoke("support-notify", { body: { ticket_id: ticketId } }); } catch { /* notifications are best-effort */ }
  });
}

type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

const diagnostics = z.object({
  platform: z.enum(["web", "android"]), app_version: z.string().max(40), build: z.string().max(40).optional(), route: z.string().max(200),
  module: z.string().max(40).optional(), page_title: z.string().max(200).optional(), user_agent: z.string().max(300).optional(),
  viewport: z.string().max(40).optional(), language: z.string().max(40).optional(), timezone: z.string().max(60).optional(),
  online: z.boolean().optional(), client_time: z.string().max(40), recent_errors: z.array(z.string().max(300)).max(8),
}).partial().nullable();

const ticket = z.object({
  clientId: z.string().uuid(),
  kind: z.enum(["problem", "question"]),
  category: z.enum(["error_message", "not_working", "wrong_figures", "cannot_find", "slow", "sign_in", "sync_offline", "printing", "android_app", "how_to", "account_billing", "other"]),
  module: z.string().max(40).nullable(),
  subject: z.string().trim().min(3, "Give your request a short title.").max(140),
  description: z.string().trim().min(10, "Describe the problem in a little more detail.").max(4000),
  tryingTo: z.string().trim().max(1000),
  expected: z.string().trim().max(1000),
  actual: z.string().trim().max(1000),
  contact: z.enum(["in_app", "email", "whatsapp", "phone"]),
  consent: z.literal(true, { message: "Tick the box to confirm you are happy to send this report." }),
  diagnostics,
});
export type TicketInput = z.input<typeof ticket>;

export async function submitSupportTicket(input: TicketInput): Promise<Result<{ id: string; reference: string; orgId: string }>> {
  const parsed = ticket.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const v = parsed.data;
  const ctx = await requireContext();
  const res = await callRpc<{ id: string; reference: string }>("submit_support_ticket", {
    p_client_id: v.clientId, p_org: ctx.org.id, p_branch: ctx.branch?.id ?? ctx.workingBranch?.id ?? null, p_kind: v.kind, p_category: v.category,
    p_module: v.module, p_subject: v.subject, p_description: v.description, p_trying_to: v.tryingTo, p_expected: v.expected, p_actual: v.actual,
    p_diagnostics: v.diagnostics ?? {}, p_contact_preference: v.contact, p_consent: v.consent,
  });
  if (res.error || !res.data) return { ok: false, error: res.error ?? "The report could not be sent." };
  await notifySupport(res.data.id);
  revalidatePath("/help/requests");
  return { ok: true, data: { ...res.data, orgId: ctx.org.id } };
}

export async function registerAttachment(ticketId: string, path: string, fileName: string): Promise<Result> {
  const res = await callRpc("add_support_attachment", { p_ticket: ticketId, p_path: path, p_file_name: fileName.slice(0, 120) });
  return res.error ? { ok: false, error: res.error } : { ok: true };
}

export async function replyToTicket(ticketId: string, body: string): Promise<Result> {
  const text = body.trim();
  if (!text) return { ok: false, error: "Write a message first." };
  if (text.length > 4000) return { ok: false, error: "Keep the message under 4,000 characters." };
  const res = await callRpc("reply_support_ticket", { p_ticket: ticketId, p_body: text });
  if (res.error) return { ok: false, error: res.error };
  await notifySupport(ticketId);
  revalidatePath(`/help/requests/${ticketId}`);
  return { ok: true };
}

export async function setTicketStatus(ticketId: string, status: string): Promise<Result> {
  const res = await callRpc("set_support_ticket_status", { p_ticket: ticketId, p_status: status });
  if (res.error) return { ok: false, error: res.error };
  revalidatePath(`/help/requests/${ticketId}`);
  revalidatePath("/help/requests");
  return { ok: true };
}

export async function rateArticle(slug: string, helpful: boolean, comment?: string): Promise<Result> {
  const ctx = await requireContext();
  const res = await callRpc("submit_help_feedback", { p_kind: "rating", p_article: slug, p_helpful: helpful, p_comment: comment?.trim().slice(0, 1000) || null, p_org: ctx.org.id, p_platform: "web", p_app_version: APP_VERSION });
  return res.error ? { ok: false, error: res.error } : { ok: true };
}

export async function suggestTopic(topic: string, details: string, article?: string): Promise<Result> {
  const text = [topic.trim(), details.trim()].filter(Boolean).join(" — ").slice(0, 1000);
  if (text.length < 3) return { ok: false, error: "Tell us what you were looking for." };
  const ctx = await requireContext();
  const res = await callRpc("submit_help_feedback", { p_kind: "suggestion", p_article: article ?? null, p_helpful: null, p_comment: text, p_org: ctx.org.id, p_platform: "web", p_app_version: APP_VERSION });
  return res.error ? { ok: false, error: res.error } : { ok: true };
}

// ───────────────────────────── support team & help editors (checked again by the database)
export async function markFeedbackReviewed(id: string): Promise<Result> {
  const res = await callRpc("mark_help_feedback_reviewed", { p_id: id });
  if (res.error) return { ok: false, error: res.error };
  revalidatePath("/help/admin");
  return { ok: true };
}

const article = z.object({
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{1,79}$/, "Use lower-case letters, numbers and dashes for the address."),
  module: z.string().min(2).max(40),
  kind: z.enum(["article", "faq", "troubleshooting"]),
  title: z.string().trim().min(3, "Give the article a title.").max(140),
  summary: z.string().trim().max(400),
  body: z.string().max(20000),
  steps: z.string().max(6000),
  keywords: z.string().max(600),
  status: z.enum(["draft", "published", "outdated", "hidden"]),
  outdatedNote: z.string().trim().max(400),
});
export type ArticleInput = z.input<typeof article>;

export async function saveHelpArticle(input: ArticleInput): Promise<Result> {
  const parsed = article.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const v = parsed.data;
  const lines = (s: string) => s.split("\n").map((x) => x.replace(/^\s*(\d+[.)]|-)\s*/, "").trim()).filter(Boolean);
  const res = await callRpc("save_help_article", {
    p_slug: v.slug, p_module: v.module, p_kind: v.kind, p_title: v.title, p_summary: v.summary, p_body: v.body,
    p_steps: lines(v.steps).slice(0, 30), p_keywords: v.keywords.split(",").map((k) => k.trim()).filter(Boolean).slice(0, 30),
    p_status: v.status, p_outdated_note: v.outdatedNote,
  });
  if (res.error) return { ok: false, error: res.error };
  revalidatePath("/help", "layout");
  return { ok: true };
}
