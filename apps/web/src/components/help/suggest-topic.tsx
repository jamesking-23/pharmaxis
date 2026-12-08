"use client";
import { useState, useTransition } from "react";
import { Lightbulb } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { suggestTopic } from "@/app/(app)/help/actions";

/** "Suggest a missing topic": goes to the PharmAxis help editors. */
export function SuggestTopicButton({ topic = "", article, variant = "button" }: { topic?: string; article?: string; variant?: "button" | "link" }) {
  const [open, setOpen] = useState(false);
  const [what, setWhat] = useState(topic);
  const [details, setDetails] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const toast = useToast();
  const submit = () => start(async () => {
    setError(null);
    const r = await suggestTopic(what, details, article);
    if (!r.ok) { setError(r.error); return; }
    toast.success("Thank you", "Your suggestion has been sent to the PharmAxis help team.");
    setOpen(false); setDetails("");
  });
  return (
    <>
      {variant === "link"
        ? <button type="button" onClick={() => { setWhat(topic); setOpen(true); }} className="font-medium text-brand-700 hover:underline">suggest a topic</button>
        : <Button type="button" variant="secondary" size="sm" icon={<Lightbulb className="size-3.5" />} onClick={() => { setWhat(topic); setOpen(true); }}>Suggest this topic</Button>}
      <Modal open={open} onClose={() => setOpen(false)} title="Suggest a help topic" description="Tell us what you looked for and couldn't find. Suggestions go to the PharmAxis help team; you will not get a reply."
        footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={submit} loading={pending}>Send suggestion</Button></>}>
        <div className="space-y-3">
          <Field label="What were you looking for?" info={false}><Input value={what} onChange={(e) => setWhat(e.target.value)} maxLength={200} autoFocus /></Field>
          <Field label="Anything else that would help (optional)" info={false} hint="Please don't include patient or customer details."><Textarea rows={3} value={details} onChange={(e) => setDetails(e.target.value)} maxLength={800} /></Field>
          {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
        </div>
      </Modal>
    </>
  );
}
