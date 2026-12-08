"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, ClipboardCopy, FileWarning, Lightbulb, Paperclip, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import {
  HELP_MODULES, SUPPORT_CATEGORIES, SUPPORT_LIMITS, describeDiagnostics, helpModuleForRoute, redactText, sanitizeRoute, supportCategory,
  type SupportDiagnostics,
} from "@pharmaxis/core/help-center";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { cn } from "@/components/ui/cn";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { APP_BUILD, APP_VERSION, recentErrors } from "@/lib/help-client";
import { registerAttachment, submitSupportTicket } from "../actions";

type Step = "describe" | "review" | "sending" | "sent";
type Upload = { file: File; status: "pending" | "done" | "failed"; error?: string };

function collectDiagnostics(from: string | null, module: string): SupportDiagnostics {
  const route = from ?? (() => { try { const r = new URL(document.referrer); return r.origin === location.origin ? r.pathname : "/help/report"; } catch { return "/help/report"; } })();
  return {
    platform: "web", app_version: APP_VERSION, build: APP_BUILD, route: sanitizeRoute(route), module: module || helpModuleForRoute(route)?.id,
    user_agent: redactText(navigator.userAgent), viewport: `${window.innerWidth}×${window.innerHeight}`, language: navigator.language,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, online: navigator.onLine, client_time: new Date().toISOString(), recent_errors: recentErrors(),
  };
}

const extOf = (f: File) => ({ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "application/pdf": "pdf", "text/plain": "txt" } as Record<string, string>)[f.type] ?? "bin";

export function ReportForm({ orgName, userEmail, initial }: { orgName: string; userEmail: string | null; initial: { module: string; subject: string; from: string | null; category: string } }) {
  const [step, setStep] = useState<Step>("describe");
  const [kind, setKind] = useState<"problem" | "question">(initial.category === "how_to" ? "question" : "problem");
  const [category, setCategory] = useState(initial.category);
  const [module, setModule] = useState(initial.module);
  const [subject, setSubject] = useState(initial.subject);
  const [description, setDescription] = useState("");
  const [tryingTo, setTryingTo] = useState("");
  const [expected, setExpected] = useState("");
  const [actual, setActual] = useState("");
  const [contact, setContact] = useState<"in_app" | "email">("in_app");
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [includeDiag, setIncludeDiag] = useState(true);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<Record<string, string>>({});
  const [diag, setDiag] = useState<SupportDiagnostics | null>(null);
  const [result, setResult] = useState<{ id: string; reference: string; orgId: string } | null>(null);
  const [copied, setCopied] = useState(false);
  // One id per report: resending after a network error never creates a duplicate.
  const clientId = useRef<string>("");
  useEffect(() => { clientId.current = crypto.randomUUID(); }, []);
  const topRef = useRef<HTMLDivElement>(null);
  const cat = supportCategory(category);
  const scrollTop = () => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  const addFiles = (list: FileList | null) => {
    setFileError(null);
    const next = [...uploads];
    for (const f of Array.from(list ?? [])) {
      if (next.length >= SUPPORT_LIMITS.maxAttachments) { setFileError(`You can attach up to ${SUPPORT_LIMITS.maxAttachments} files.`); break; }
      if (!(SUPPORT_LIMITS.attachmentTypes as readonly string[]).includes(f.type)) { setFileError(`“${f.name}” isn’t a supported type. Use PNG, JPEG, WebP, PDF or a text file.`); continue; }
      if (f.size > SUPPORT_LIMITS.maxAttachmentBytes) { setFileError(`“${f.name}” is larger than 5 MB.`); continue; }
      next.push({ file: f, status: "pending" });
    }
    setUploads(next);
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!category) e.category = "Choose the kind of problem.";
    if (subject.trim().length < 3) e.subject = "Give your request a short title.";
    if (description.trim().length < 10) e.description = "Describe it in a little more detail (at least 10 characters).";
    setFieldError(e);
    return Object.keys(e).length === 0;
  };

  const uploadAll = async (ticket: { id: string; orgId: string }, items: Upload[]) => {
    const supabase = getBrowserSupabase();
    const out = [...items];
    for (let i = 0; i < out.length; i++) {
      if (out[i]!.status === "done") continue;
      const f = out[i]!.file;
      const path = `${ticket.orgId}/${ticket.id}/${crypto.randomUUID()}.${extOf(f)}`;
      const up = await supabase.storage.from("support-attachments").upload(path, f, { contentType: f.type, upsert: false });
      const reg = up.error ? null : await registerAttachment(ticket.id, path, f.name);
      out[i] = up.error || !reg?.ok ? { file: f, status: "failed", error: up.error?.message ?? (reg && !reg.ok ? reg.error : "Upload failed") } : { file: f, status: "done" };
      setUploads([...out]);
    }
  };

  const send = async () => {
    if (!consent) { setError("Tick the box to confirm you are happy to send this report."); return; }
    setError(null); setStep("sending");
    try {
      const r = await submitSupportTicket({
        clientId: clientId.current, kind, category: category as never, module: module || null, subject, description,
        tryingTo: kind === "problem" ? tryingTo : "", expected: kind === "problem" ? expected : "", actual: kind === "problem" ? actual : "",
        contact, consent: true, diagnostics: includeDiag ? diag : null,
      });
      if (!r.ok) { setError(r.error); setStep("review"); return; }
      setResult(r.data!);
      setStep("sent");
      scrollTop();
      if (uploads.length) await uploadAll(r.data!, uploads);
    } catch {
      setError("We couldn’t reach PharmAxis. Check your connection and press Send again — your report will not be sent twice.");
      setStep("review");
    }
  };

  const modTitle = HELP_MODULES.find((m) => m.id === module)?.title ?? "Not sure";
  const diagRows = useMemo(() => (diag ? describeDiagnostics(diag) : []), [diag]);

  if (step === "sent" && result) {
    const failed = uploads.filter((u) => u.status === "failed");
    const pending = uploads.some((u) => u.status === "pending");
    return (
      <div ref={topRef} className="rounded-2xl border border-line bg-white p-6 text-center shadow-card sm:p-10" role="status">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-success-50 text-success-600 ring-8 ring-success-50/50"><CheckCircle2 className="size-7" /></span>
        <h2 className="display mt-4 text-2xl text-ink">Your report has been sent</h2>
        <p className="mt-1 text-sm text-muted">Keep this reference. Quote it if you contact support any other way.</p>
        <div className="mx-auto mt-4 inline-flex items-center gap-2 rounded-xl border border-gold-300 bg-gold-50 px-4 py-2.5">
          <span className="font-mono text-xl font-bold tracking-wider text-forest-900" data-testid="support-reference">{result.reference}</span>
          <button type="button" onClick={() => { void navigator.clipboard?.writeText(result.reference).then(() => setCopied(true)); }} className="rounded p-1 text-gold-700 hover:bg-gold-100" aria-label="Copy reference"><ClipboardCopy className="size-4" /></button>
        </div>
        {copied && <p className="mt-1 text-xs text-success-700">Copied</p>}
        {pending && <p className="mt-4 text-sm text-muted">Uploading attachments…</p>}
        {failed.length > 0 && !pending && (
          <div className="mx-auto mt-4 max-w-md rounded-lg border border-warning-600/30 bg-warning-50 p-3 text-left text-sm text-warning-700" role="alert">
            <p className="font-semibold">{failed.length === 1 ? "One attachment" : `${failed.length} attachments`} didn’t upload</p>
            <p className="mt-0.5 text-ink-2">Your report was saved without {failed.length === 1 ? "it" : "them"}.</p>
            <Button size="sm" variant="secondary" className="mt-2" icon={<RefreshCw className="size-3.5" />} onClick={() => void uploadAll(result, uploads)}>Try again</Button>
          </div>
        )}
        <div className="mx-auto mt-6 max-w-md text-left text-sm text-ink-2">
          <p className="font-semibold text-ink">What happens next</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-5">
            <li>The PharmAxis support team reviews your report. Replies appear under <strong>Help → My requests</strong>.</li>
            <li>You can add information or close the request there at any time.</li>
            <li>The owners of {orgName} can also see this request.</li>
          </ul>
        </div>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link href={`/help/requests/${result.id}`} className="inline-flex h-10 items-center gap-1.5 rounded-md bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-800">View my request <ArrowRight className="size-4" /></Link>
          {initial.from && <Link href={initial.from} className="inline-flex h-10 items-center rounded-md border border-line-strong bg-white px-4 text-sm font-medium hover:bg-cloud">Back to where I was</Link>}
          <Link href="/help" className="inline-flex h-10 items-center rounded-md px-4 text-sm font-medium text-brand-700 hover:bg-cloud">Help home</Link>
        </div>
      </div>
    );
  }

  return (
    <div ref={topRef}>
      <ol className="mb-5 flex items-center gap-2 text-sm" aria-label="Progress">
        {[["describe", "1. Describe"], ["review", "2. Review & send"]].map(([k, l], i) => (
          <li key={k} className="flex items-center gap-2">
            {i > 0 && <span className="h-px w-8 bg-line-strong" aria-hidden />}
            <span aria-current={step === k || (k === "review" && step === "sending") ? "step" : undefined} className={cn("rounded-full px-3 py-1 font-medium", step === k || (k === "review" && step === "sending") ? "bg-forest-900 text-ivory" : "bg-cloud text-muted")}>{l}</span>
          </li>
        ))}
      </ol>

      {step === "describe" && (
        <div className="space-y-5">
          <section className="card p-5" data-tour="report-category">
            <h2 className="text-sm font-bold text-ink">What is it about?</h2>
            <div className="mt-3 flex gap-2" role="radiogroup" aria-label="Request type">
              {([["problem", "Something isn’t working"], ["question", "I have a question"]] as const).map(([k, l]) => (
                <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => { setKind(k); if (k === "question" && !category) setCategory("how_to"); }}
                  className={cn("rounded-lg border px-3.5 py-2 text-sm font-medium", kind === k ? "border-brand-700 bg-brand-50 text-brand-800" : "border-line-strong bg-white text-ink-2 hover:bg-cloud")}>{l}</button>
              ))}
            </div>
            <fieldset className="mt-4">
              <legend className="label">Kind of problem <span className="text-danger-600">*</span></legend>
              <div className="mt-1.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {SUPPORT_CATEGORIES.map((c) => (
                  <label key={c.id} className={cn("flex cursor-pointer gap-2.5 rounded-lg border p-3 text-sm transition-colors", category === c.id ? "border-brand-700 bg-brand-50" : "border-line bg-white hover:border-gold-500")}>
                    <input type="radio" name="category" value={c.id} checked={category === c.id} onChange={() => setCategory(c.id)} className="mt-0.5 accent-[var(--color-brand-700)]" />
                    <span><span className="block font-semibold text-ink">{c.label}</span><span className="text-xs text-muted">{c.description}</span></span>
                  </label>
                ))}
              </div>
              {fieldError.category && <p className="mt-1 text-xs text-danger-700" role="alert">{fieldError.category}</p>}
            </fieldset>
            {cat && cat.selfHelp.length > 0 && (
              <div className="mt-4 rounded-lg border border-gold-300 bg-gold-50 p-4">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-gold-800"><Lightbulb className="size-4" />Before you send, try these</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-ink-2">{cat.selfHelp.map((s) => <li key={s}>{s}</li>)}</ul>
                <Link href={`/help/troubleshooting#${cat.id}`} className="mt-2 inline-block text-xs font-semibold text-brand-700 hover:underline">More troubleshooting</Link>
              </div>
            )}
            <div className="mt-4 max-w-sm">
              <Field label="Where in PharmAxis?" info={false}>
                <Select value={module} onChange={(e) => setModule(e.target.value)}>
                  <option value="">Not sure / everywhere</option>
                  {HELP_MODULES.filter((m) => m.id !== "workflows").map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
                </Select>
              </Field>
            </div>
          </section>

          <section className="card space-y-4 p-5" data-tour="report-details">
            <h2 className="text-sm font-bold text-ink">What happened?</h2>
            <Field label="Short title" required error={fieldError.subject} info={false}><Input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={SUPPORT_LIMITS.subject} placeholder="e.g. Stocktake won’t submit" /></Field>
            <Field label={kind === "problem" ? "Describe the problem" : "Your question"} required error={fieldError.description} info={false}
              hint={`${description.length}/${SUPPORT_LIMITS.description} · Please don’t include passwords, PINs, or patient, customer or prescription details.`}>
              <Textarea rows={5} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={SUPPORT_LIMITS.description} />
            </Field>
            {kind === "problem" && (
              <div className="grid gap-4 md:grid-cols-3">
                <Field label="What were you trying to do?" info={false}><Textarea rows={3} value={tryingTo} onChange={(e) => setTryingTo(e.target.value)} maxLength={SUPPORT_LIMITS.detail} placeholder="e.g. Post the monthly stocktake" /></Field>
                <Field label="What did you expect?" info={false}><Textarea rows={3} value={expected} onChange={(e) => setExpected(e.target.value)} maxLength={SUPPORT_LIMITS.detail} /></Field>
                <Field label="What happened instead?" info={false}><Textarea rows={3} value={actual} onChange={(e) => setActual(e.target.value)} maxLength={SUPPORT_LIMITS.detail} placeholder="Include the exact message if one appeared" /></Field>
              </div>
            )}
          </section>

          <section className="card p-5" data-tour="report-attachment">
            <h2 className="text-sm font-bold text-ink">Screenshot or file <span className="font-normal text-muted">(optional)</span></h2>
            <p className="mt-0.5 text-xs text-muted">PNG, JPEG, WebP, PDF or text · up to 5 MB each · at most {SUPPORT_LIMITS.maxAttachments}. Crop out patient or customer details first.</p>
            <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong bg-paper px-4 py-5 text-sm font-medium text-brand-700 hover:border-gold-500 hover:bg-gold-50">
              <Paperclip className="size-4" />Choose files
              <input type="file" multiple accept={SUPPORT_LIMITS.attachmentTypes.join(",")} className="sr-only" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
            </label>
            {fileError && <p className="mt-2 text-xs text-danger-700" role="alert">{fileError}</p>}
            {uploads.length > 0 && (
              <ul className="mt-3 divide-y divide-line rounded-lg border border-line">
                {uploads.map((u, i) => (
                  <li key={i} className="flex items-center gap-2 px-3 py-2 text-sm">
                    <Paperclip className="size-3.5 text-muted" /><span className="min-w-0 flex-1 truncate">{u.file.name}</span><span className="text-xs text-muted">{(u.file.size / 1024).toFixed(0)} KB</span>
                    <button type="button" onClick={() => setUploads((x) => x.filter((_, j) => j !== i))} className="rounded p-1 text-faint hover:text-danger-700" aria-label={`Remove ${u.file.name}`}><Trash2 className="size-3.5" /></button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {userEmail && (
            <section className="card p-5">
              <h2 className="text-sm font-bold text-ink">How should support reply?</h2>
              <div className="mt-2 flex flex-wrap gap-4 text-sm">
                <label className="flex items-center gap-2"><input type="radio" checked={contact === "in_app"} onChange={() => setContact("in_app")} className="accent-[var(--color-brand-700)]" />In PharmAxis (Help → My requests)</label>
                <label className="flex items-center gap-2"><input type="radio" checked={contact === "email"} onChange={() => setContact("email")} className="accent-[var(--color-brand-700)]" />Email me as well at {userEmail}</label>
              </div>
            </section>
          )}

          <div className="flex justify-end" data-tour="report-next">
            <Button size="lg" icon={<ArrowRight className="size-4" />} onClick={() => { if (validate()) { setDiag(collectDiagnostics(initial.from, module)); setStep("review"); scrollTop(); } }}>Next: review</Button>
          </div>
        </div>
      )}

      {(step === "review" || step === "sending") && (
        <div className="space-y-5">
          <section className="card p-5">
            <h2 className="text-sm font-bold text-ink">Your report</h2>
            <dl className="mt-3 grid gap-x-6 gap-y-2.5 text-sm sm:grid-cols-[10rem_1fr]">
              <dt className="text-muted">Type</dt><dd>{kind === "problem" ? "Problem" : "Question"} · {cat?.label}</dd>
              <dt className="text-muted">Where</dt><dd>{modTitle}</dd>
              <dt className="text-muted">Title</dt><dd className="font-semibold">{subject}</dd>
              <dt className="text-muted">Details</dt><dd className="whitespace-pre-wrap">{description}</dd>
              {kind === "problem" && tryingTo && <><dt className="text-muted">Trying to</dt><dd className="whitespace-pre-wrap">{tryingTo}</dd></>}
              {kind === "problem" && expected && <><dt className="text-muted">Expected</dt><dd className="whitespace-pre-wrap">{expected}</dd></>}
              {kind === "problem" && actual && <><dt className="text-muted">What happened</dt><dd className="whitespace-pre-wrap">{actual}</dd></>}
              <dt className="text-muted">Attachments</dt><dd>{uploads.length ? uploads.map((u) => u.file.name).join(", ") : "None"}</dd>
              <dt className="text-muted">Replies</dt><dd>{contact === "email" ? `In PharmAxis and by email (${userEmail})` : "In PharmAxis"}</dd>
            </dl>
          </section>

          <section className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-1.5 text-sm font-bold text-ink"><ShieldCheck className="size-4 text-brand-700" />Technical details</h2>
                <p className="mt-0.5 max-w-xl text-xs text-muted">These help support find the cause. They never include passwords, PINs, or customer, patient, prescription or sales data; record numbers in the page address are removed.</p>
              </div>
              <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={includeDiag} onChange={(e) => setIncludeDiag(e.target.checked)} className="size-4 accent-[var(--color-brand-700)]" />Include technical details</label>
            </div>
            <table className={cn("mt-3 w-full text-left text-xs", !includeDiag && "opacity-40")} aria-label="Technical details that will be sent">
              <tbody className="divide-y divide-line">
                {diagRows.map(([k, v]) => <tr key={k}><th scope="row" className="w-40 py-1.5 pr-3 font-medium text-muted">{k}</th><td className="break-all py-1.5 text-ink-2">{v}</td></tr>)}
              </tbody>
            </table>
          </section>

          <section className="card p-5">
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" checked={consent} onChange={(e) => { setConsent(e.target.checked); setError(null); }} className="mt-0.5 size-4 accent-[var(--color-brand-700)]" data-testid="support-consent" />
              <span>I agree to send this report{includeDiag ? " with the technical details above" : ""}. It will be stored by PharmAxis and visible to the PharmAxis support team and to the owners of <strong>{orgName}</strong>.</span>
            </label>
            {error && <p className="mt-3 flex items-start gap-1.5 text-sm text-danger-700" role="alert"><FileWarning className="mt-0.5 size-4 shrink-0" />{error}</p>}
          </section>

          <div className="flex flex-wrap justify-between gap-2">
            <Button variant="secondary" icon={<ArrowLeft className="size-4" />} onClick={() => { setStep("describe"); setError(null); }} disabled={step === "sending"}>Back to edit</Button>
            <Button size="lg" onClick={() => void send()} loading={step === "sending"} disabled={!consent}>Send report</Button>
          </div>
        </div>
      )}
    </div>
  );
}
