"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { saveHelpArticle, type ArticleInput } from "../../../actions";

export type EditorValues = Required<ArticleInput>;

const STATUSES: [EditorValues["status"], string, string][] = [
  ["published", "Published", "Shown to everyone."],
  ["outdated", "Marked outdated", "Shown with a warning that it may not match the app."],
  ["draft", "Draft", "Only the PharmAxis help team can see it."],
  ["hidden", "Hidden", "Removed from help, search and the module page."],
];

export function ArticleEditor({ values, isNew, fromManual, modules }: { values: EditorValues; isNew: boolean; fromManual: boolean; modules: { id: string; title: string }[] }) {
  const [v, setV] = useState(values);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();
  const set = <K extends keyof EditorValues>(k: K) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));

  const save = () => start(async () => {
    setError(null);
    const r = await saveHelpArticle(v);
    if (!r.ok) { setError(r.error); return; }
    toast.success(isNew ? "Article created." : "Article saved.");
    router.push(`/help/admin?tab=content`);
    router.refresh();
  });

  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <section className="card space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Title" htmlFor="h-title" required info={false}><input id="h-title" className="input" value={v.title} onChange={set("title")} maxLength={140} /></Field>
          <Field label="Address" htmlFor="h-slug" required info={false} hint={isNew ? "Lower-case words joined by dashes, e.g. printing-receipts." : "The address cannot be changed."}>
            <input id="h-slug" className="input" value={v.slug} onChange={set("slug")} readOnly={!isNew} maxLength={80} />
          </Field>
          <Field label="Module" htmlFor="h-module" info={false}>
            <select id="h-module" className="input" value={v.module} onChange={set("module")}>{modules.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</select>
          </Field>
          <Field label="Type" htmlFor="h-kind" info={false}>
            <select id="h-kind" className="input" value={v.kind} onChange={set("kind")}><option value="article">How-to article</option><option value="faq">Frequently asked question</option><option value="troubleshooting">Troubleshooting</option></select>
          </Field>
        </div>
        <Field label="Summary" htmlFor="h-summary" info={false} hint="One or two sentences shown in search results."><textarea id="h-summary" className="input min-h-16" value={v.summary} onChange={set("summary")} maxLength={400} /></Field>
        <Field label="Search keywords" htmlFor="h-keywords" info={false} hint="Other words people might use, separated by commas."><input id="h-keywords" className="input" value={v.keywords} onChange={set("keywords")} /></Field>
      </section>

      <section className="card space-y-4 p-5">
        <Field label="Steps" htmlFor="h-steps" info={false} hint="One step per line. Shown as a numbered list before the body."><textarea id="h-steps" className="input min-h-28 font-mono text-[13px]" value={v.steps} onChange={set("steps")} /></Field>
        <Field label="Body" htmlFor="h-body" info={false}
          hint={<>Plain text. <code>## Heading</code>, <code>- bullet</code>, <code>1. step</code>, <code>&gt; note</code>, <code>! warning</code>, <code>**bold</code>**. {fromManual && "Leave empty to keep the manual's text and screenshots."}</>}>
          <textarea id="h-body" className="input min-h-64 font-mono text-[13px]" value={v.body} onChange={set("body")} maxLength={20000} />
        </Field>
      </section>

      <section className="card p-5">
        <fieldset>
          <legend className="label">Status</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {STATUSES.map(([k, l, d]) => (
              <label key={k} className={`flex cursor-pointer gap-3 rounded-lg border p-3 text-sm ${v.status === k ? "border-brand-600 bg-brand-50" : "border-line"}`}>
                <input type="radio" name="status" value={k} checked={v.status === k} onChange={() => setV((s) => ({ ...s, status: k }))} className="mt-0.5 accent-brand-700" />
                <span><span className="font-semibold text-ink">{l}</span><span className="block text-xs text-muted">{d}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
        {v.status === "outdated" && (
          <Field className="mt-4" label="Outdated note" htmlFor="h-note" info={false} hint="Tell readers what has changed."><input id="h-note" className="input" value={v.outdatedNote} onChange={set("outdatedNote")} maxLength={400} /></Field>
        )}
      </section>

      {error && <p role="alert" className="rounded-lg bg-danger-50 px-4 py-3 text-sm text-danger-700">{error}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Link href="/help/admin?tab=content" className="px-3 text-sm font-semibold text-ink-2 hover:text-ink">Cancel</Link>
        {!isNew && v.status !== "hidden" && <Link href={`/help/article/${v.slug}`} className="px-3 text-sm font-semibold text-brand-700 hover:underline">View article</Link>}
        <Button type="submit" loading={pending}>{isNew ? "Create article" : "Save changes"}</Button>
      </div>
    </form>
  );
}
