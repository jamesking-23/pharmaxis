"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Send } from "lucide-react";
import { SUPPORT_STATUS_LABELS } from "@pharmaxis/core/help-center/support";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/field";
import { replyToTicket, setTicketStatus } from "../../actions";

export function ReplyBox({ ticketId, asSupport }: { ticketId: string; asSupport: boolean }) {
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form className="card space-y-2 p-4" onSubmit={(e) => { e.preventDefault(); start(async () => {
      setError(null);
      const r = await replyToTicket(ticketId, body);
      if (!r.ok) { setError(r.error); return; }
      setBody(""); router.refresh();
    }); }}>
      <label htmlFor="reply" className="label">{asSupport ? "Reply as PharmAxis Support" : "Add a message"}</label>
      <Textarea id="reply" rows={4} value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} placeholder={asSupport ? "Your reply to the pharmacy…" : "More details, or an answer to support's question. No passwords, PINs or patient details."} />
      {error && <p className="text-sm text-danger-700" role="alert">{error}</p>}
      <div className="flex justify-end"><Button type="submit" icon={<Send className="size-4" />} loading={pending} disabled={!body.trim()}>Send message</Button></div>
    </form>
  );
}

export function StatusControls({ ticketId, status, support }: { ticketId: string; status: string; support: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const set = (s: string) => start(async () => { setError(null); const r = await setTicketStatus(ticketId, s); if (!r.ok) setError(r.error); else router.refresh(); });
  return (
    <div className="rounded-xl border border-line bg-white p-4 shadow-card">
      <p className="text-sm font-semibold text-ink">Status</p>
      {support ? (
        <Select className="mt-2" value={status} onChange={(e) => set(e.target.value)} disabled={pending} aria-label="Request status">
          {Object.entries(SUPPORT_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </Select>
      ) : (
        <div className="mt-2 flex flex-col gap-2">
          <p className="text-sm text-ink-2">{SUPPORT_STATUS_LABELS[status]?.label ?? status}</p>
          {status === "resolved" || status === "closed"
            ? <Button size="sm" variant="secondary" onClick={() => set("open")} loading={pending}>Reopen request</Button>
            : <Button size="sm" variant="secondary" onClick={() => set("closed")} loading={pending}>Close — no longer needed</Button>}
        </div>
      )}
      {error && <p className="mt-2 text-xs text-danger-700" role="alert">{error}</p>}
    </div>
  );
}
