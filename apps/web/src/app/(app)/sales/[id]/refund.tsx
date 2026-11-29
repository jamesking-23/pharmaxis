"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatMoney } from "@pharmaxis/core";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Notice } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { refundSale } from "../actions";

export function RefundButton({ saleId, currency, canRefund, canReverse, methods, items }: { saleId: string; currency: string; canRefund: boolean; canReverse: boolean; methods: { id: string; name: string; kind: string }[]; items: { id: string; name: string; remaining: number; unitValue: number }[] }) {
  const [open, setOpen] = useState<null | "refund" | "reversal">(null);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [reason, setReason] = useState("");
  const [method, setMethod] = useState(methods.find((m) => m.kind === "cash")?.id ?? methods[0]?.id ?? "");
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const estimate = open === "reversal" ? items.reduce((s, i) => s + i.remaining * i.unitValue, 0) : items.reduce((s, i) => s + (qty[i.id] ?? 0) * i.unitValue, 0);
  const submit = () => start(async () => {
    const r = await refundSale({ sale_id: saleId, kind: open!, reason, payment_method_id: method, items: items.filter((i) => (qty[i.id] ?? 0) > 0).map((i) => ({ sale_item_id: i.id, base_qty: qty[i.id]! })) });
    if (r.ok) { toast.success(r.message!); setOpen(null); router.refresh(); } else toast.error(r.message!);
  });
  return (
    <>
      {canRefund && <Button variant="secondary" onClick={() => setOpen("refund")}>Refund items</Button>}
      {canReverse && <Button variant="danger" onClick={() => setOpen("reversal")}>Reverse sale</Button>}
      <Modal open={!!open} onClose={() => setOpen(null)} title={open === "reversal" ? "Reverse entire sale" : "Refund items"} size="lg"
        footer={<><Button variant="secondary" onClick={() => setOpen(null)}>Cancel</Button><Button variant={open === "reversal" ? "danger" : "primary"} loading={pending} onClick={submit} disabled={!reason.trim() || !method || (open === "refund" && estimate === 0)}>Confirm {open} · {formatMoney(estimate, currency)}</Button></>}>
        <div className="space-y-4">
          {open === "refund" ? (
            <>
              <Notice tone="info">Returned items go into <strong>quarantine</strong> as a separate batch and are not available for sale until inspected and released.</Notice>
              <table className="table-base">
                <thead><tr><th>Item</th><th className="text-right">Refundable</th><th className="text-right">Return qty (base units)</th></tr></thead>
                <tbody>{items.map((i) => (
                  <tr key={i.id}><td>{i.name}</td><td className="text-right tabular">{i.remaining}</td>
                    <td className="text-right"><Input type="number" min={0} max={i.remaining} className="ml-auto w-24 text-right" value={qty[i.id] ?? 0} onChange={(e) => setQty((q) => ({ ...q, [i.id]: Math.min(i.remaining, Math.max(0, Math.floor(Number(e.target.value)))) }))} aria-label={`Refund quantity for ${i.name}`} /></td></tr>
                ))}</tbody>
              </table>
            </>
          ) : (
            <Notice tone="warning" title="Use reversal only to correct an error">A reversal undoes the whole remaining sale and returns stock straight to its original batches (the goods never left the counter). For customer returns, use a refund.</Notice>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Refund paid by" required><Select value={method} onChange={(e) => setMethod(e.target.value)}>{methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select></Field>
          </div>
          <Field label="Reason" required><Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Recorded in the audit trail" /></Field>
          <p className="text-xs text-muted">Cash refunds require your open cash session.</p>
        </div>
      </Modal>
    </>
  );
}
