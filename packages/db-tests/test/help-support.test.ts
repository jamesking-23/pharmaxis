import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addMember, admin, createUser, expectError, pool, randomUUID, rpc, select, setupPharmacy, type Pharmacy } from "./helpers";

let a: Pharmacy;
let b: Pharmacy;
let support: string;
let editor: string;
beforeAll(async () => {
  a = await setupPharmacy("Help Support A");
  b = await setupPharmacy("Help Support B");
  support = await createUser("support");
  editor = await createUser("editor");
  await admin("insert into public.platform_staff (user_id, role) values ($1, 'support'), ($2, 'editor')", [support, editor]);
});
afterAll(async () => { await pool.end(); });

type Submitted = { id: string; reference: string; created: boolean };
const submit = (user: string, ph: Pharmacy, client = randomUUID(), over: Partial<Record<string, unknown>> = {}) =>
  rpc<Submitted>(user, "submit_support_ticket", client, over.org ?? ph.orgId, ph.branchId, "problem", "not_working", "inventory",
    "Stocktake will not submit", "The submit button shows an error every time I try.", "Submit a stocktake", "It posts", "Error shown",
    over.diagnostics ?? { route: "/inventory/stocktakes/:id", app_version: "web 0.1.0", password: "secret", nested: { a: 1 } },
    "in_app", over.consent ?? true);

describe("support requests", () => {
  it("records a request once per client id, with a reference and only allowed diagnostics", async () => {
    const client = randomUUID();
    const first = await submit(a.owner, a, client);
    expect(first.created).toBe(true);
    expect(first.reference).toMatch(/^PX-\d{6}-[0-9A-F]{5}$/);
    const again = await submit(a.owner, a, client);
    expect(again).toMatchObject({ id: first.id, reference: first.reference, created: false });
    const [t] = await admin<{ diagnostics: Record<string, unknown> }>("select diagnostics from public.support_tickets where id = $1", [first.id]);
    expect(t!.diagnostics).toEqual({ route: "/inventory/stocktakes/:id", app_version: "web 0.1.0" });
    const [audit] = await admin<{ n: string }>("select count(*)::text n from public.audit_events where entity_id = $1 and action = 'support.request_submitted'", [first.id]);
    expect(audit!.n).toBe("1");
  });

  it("requires consent and membership of the pharmacy", async () => {
    await expectError(submit(a.owner, a, randomUUID(), { consent: false }), /support_consent_required/);
    await expectError(submit(a.owner, a, randomUUID(), { org: b.orgId }), /permission_denied/);
  });

  it("is visible to the reporter, the pharmacy's owners and support — not to colleagues or other pharmacies", async () => {
    const cashier = await addMember(a, "cashier", a.branchId);
    const colleague = await addMember(a, "cashier", a.branchId);
    const t = await submit(cashier, a);
    const seen = async (u: string) => (await select<{ id: string }>(u, "select id from public.support_tickets where id = $1", [t.id])).length;
    expect(await seen(cashier)).toBe(1);
    expect(await seen(a.owner)).toBe(1);
    expect(await seen(support)).toBe(1);
    expect(await seen(colleague)).toBe(0);
    expect(await seen(b.owner)).toBe(0);
    await expectError(rpc(b.owner, "get_support_ticket", t.id), /permission_denied/);
    await expectError(rpc(colleague, "reply_support_ticket", t.id, "me too"), /permission_denied/);
    await expectError(rpc(a.owner, "list_support_tickets", "support", null, null), /permission_denied/);
    await expectError(rpc(b.owner, "list_support_tickets", "org", a.orgId, null), /permission_denied/);
    const orgList = await rpc<{ id: string }[]>(a.owner, "list_support_tickets", "org", a.orgId, null);
    expect(orgList.some((x) => x.id === t.id)).toBe(true);
    const supportList = await rpc<{ id: string; org_name: string }[]>(support, "list_support_tickets", "support", null, "active");
    expect(supportList.find((x) => x.id === t.id)?.org_name).toMatch(/^Help Support A/);
  });

  it("support replies move the status; a customer reply reopens; only support sets any status", async () => {
    const t = await submit(a.owner, a);
    const r = await rpc<{ from_support: boolean }>(support, "reply_support_ticket", t.id, "Which branch are you using?");
    expect(r.from_support).toBe(true);
    await rpc(support, "set_support_ticket_status", t.id, "waiting_on_customer");
    await rpc(a.owner, "reply_support_ticket", t.id, "Main branch.");
    const status = async () => (await admin<{ status: string }>("select status from public.support_tickets where id = $1", [t.id]))[0]!.status;
    expect(await status()).toBe("open");
    await expectError(rpc(a.owner, "set_support_ticket_status", t.id, "in_progress"), /permission_denied/);
    await rpc(a.owner, "set_support_ticket_status", t.id, "closed");
    await expectError(rpc(a.owner, "reply_support_ticket", t.id, "hello"), /support_ticket_closed/);
    await rpc(a.owner, "set_support_ticket_status", t.id, "open");
    const detail = await rpc<{ messages: { from_support: boolean; author_name: string }[]; can_support: boolean }>(a.owner, "get_support_ticket", t.id);
    expect(detail.can_support).toBe(false);
    expect(detail.messages.map((m) => m.from_support)).toEqual([true, false]);
    expect(detail.messages[0]!.author_name).toBe("PharmAxis Support");
    await expectError(admin("update public.support_ticket_messages set body = 'x' where ticket_id = $1", [t.id]), /append|immutable|not allowed|cannot/i);
  });

  it("attachments must be uploaded by the reporter into the ticket's own folder", async () => {
    const t = await submit(a.owner, a);
    await expectError(rpc(a.owner, "add_support_attachment", t.id, `${b.orgId}/${t.id}/x.png`, "x.png"), /invalid_attachment_path/);
    await expectError(rpc(a.owner, "add_support_attachment", t.id, `${a.orgId}/${t.id}/missing.png`, "missing.png"), /attachment_not_uploaded/);
    const path = `${a.orgId}/${t.id}/shot.png`;
    // Storage upload policy: the reporter may insert into their ticket folder; another pharmacy's owner may not.
    const canInsert = async (u: string, name: string) =>
      (await select<{ ok: boolean }>(u, "select app.can_attach_to_ticket((storage.foldername($1))[1], (storage.foldername($1))[2]) as ok", [name]))[0]!.ok;
    expect(await canInsert(a.owner, path)).toBe(true);
    expect(await canInsert(b.owner, path)).toBe(false);
    await admin("insert into storage.objects (bucket_id, name, owner, metadata) values ('support-attachments', $1, $2, $3)", [path, a.owner, JSON.stringify({ size: 2048, mimetype: "image/png" })]);
    await rpc(a.owner, "add_support_attachment", t.id, path, "shot.png");
    const detail = await rpc<{ attachments: { file_name: string; size_bytes: number }[] }>(support, "get_support_ticket", t.id);
    expect(detail.attachments).toEqual([expect.objectContaining({ file_name: "shot.png", size_bytes: 2048, content_type: "image/png" })]);
  });
});

describe("help feedback and official content", () => {
  const run = randomUUID().slice(0, 8);
  const art = `inventory-add-product-${run}`;
  const slug = `test-help-article-${run}`;
  it("one rating per user and article, updatable; suggestions need text", async () => {
    await rpc(a.owner, "submit_help_feedback", "rating", art, true, null, a.orgId, "web", "0.1.0");
    await rpc(a.owner, "submit_help_feedback", "rating", art, false, "Missing the barcode step", a.orgId, "web", "0.1.0");
    const rows = await admin<{ helpful: boolean; comment: string }>("select helpful, comment from public.help_feedback where user_id = $1 and kind = 'rating' and article_slug = $2", [a.owner, art]);
    expect(rows).toEqual([{ helpful: false, comment: "Missing the barcode step" }]);
    await expectError(rpc(a.owner, "submit_help_feedback", "suggestion", null, null, "", a.orgId, "web", "0.1.0"), /check constraint|violates/);
    await rpc(a.owner, "submit_help_feedback", "suggestion", null, null, "How do I print shelf labels?", a.orgId, "android", "1.4.0");
    expect((await select(b.owner, "select id from public.help_feedback where user_id = $1", [a.owner])).length).toBe(0);
    await expectError(rpc(a.owner, "help_feedback_summary"), /permission_denied/);
    const summary = await rpc<{ article_slug: string; not_helpful: number }[]>(editor, "help_feedback_summary");
    expect(summary.find((s) => s.article_slug === art)?.not_helpful).toBe(1);
  });

  it("only platform editors change official help; drafts stay hidden from pharmacies", async () => {
    const save = (u: string, status: string) => rpc(u, "save_help_article", slug, "inventory", "article", "Printing shelf labels", "Summary", "Body", ["One", "Two"], ["labels"], status, null);
    await expectError(save(a.owner, "published"), /permission_denied/);
    await save(editor, "draft");
    const visible = async (u: string) => (await select(u, "select id from public.help_articles where slug = $1", [slug])).length;
    expect(await visible(a.owner)).toBe(0);
    expect(await visible(editor)).toBe(1);
    await rpc(editor, "set_help_article_status", slug, "outdated", "Being rewritten for the new label printer");
    expect(await visible(a.owner)).toBe(1);
    const [rev] = await admin<{ n: string }>("select count(*)::text n from public.help_article_revisions r join public.help_articles h on h.id = r.article_id where h.slug = $1", [slug]);
    expect(rev!.n).toBe("2");
    // Nobody can grant themselves support powers through the Data API.
    await expectError(select(a.owner, "insert into public.platform_staff (user_id, role) values ($1, 'admin')", [a.owner]), /permission denied/);
  });
});
