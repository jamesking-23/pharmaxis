"use client";
import { useEffect, useState, useTransition } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { rateArticle } from "@/app/(app)/help/actions";
import { recordArticleView } from "@/lib/help-client";
import { cn } from "@/components/ui/cn";

export function RecordView({ slug }: { slug: string }) {
  useEffect(() => { recordArticleView(slug); }, [slug]);
  return null;
}

/** "Was this helpful?" — one vote per person per article (they can change it). */
export function ArticleFeedback({ slug, initial }: { slug: string; initial: boolean | null }) {
  const [vote, setVote] = useState<boolean | null>(initial);
  const [comment, setComment] = useState("");
  const [state, setState] = useState<"idle" | "asking" | "done" | "error">(initial === null ? "idle" : "done");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const send = (helpful: boolean, text?: string) => start(async () => {
    setError(null);
    const r = await rateArticle(slug, helpful, text);
    if (!r.ok) { setError(r.error); setState("error"); return; }
    setVote(helpful);
    setState(!helpful && text === undefined ? "asking" : "done");
  });
  return (
    <section aria-labelledby="fb-title" className="rounded-xl border border-line bg-white p-5 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="fb-title" className="text-sm font-bold text-ink">Was this article helpful?</h2>
        <div className="flex gap-2">
          <Button size="sm" variant={vote === true ? "primary" : "secondary"} icon={<ThumbsUp className="size-3.5" />} onClick={() => send(true)} disabled={pending} aria-pressed={vote === true}>Yes</Button>
          <Button size="sm" variant={vote === false ? "primary" : "secondary"} icon={<ThumbsDown className="size-3.5" />} onClick={() => send(false)} disabled={pending} aria-pressed={vote === false}>No</Button>
        </div>
      </div>
      {state === "asking" && (
        <div className="mt-3 space-y-2">
          <label htmlFor="fb-comment" className="label">What was missing or wrong? (optional)</label>
          <Textarea id="fb-comment" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} placeholder="For example: the steps don't match my screen, or it doesn't explain…" />
          <div className="flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={() => setState("done")}>Skip</Button><Button size="sm" onClick={() => send(false, comment)} loading={pending}>Send</Button></div>
        </div>
      )}
      <p className={cn("mt-2 text-xs", state === "error" ? "text-danger-700" : "text-muted")} role="status">
        {state === "error" ? error : state === "done" ? "Thanks — your feedback helps us improve PharmAxis help." : "Your answer goes to the PharmAxis help team."}
      </p>
    </section>
  );
}
