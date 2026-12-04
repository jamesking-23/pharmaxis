"use client";
import { DateInput } from "@/components/ui/date-input";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { ProductPicker, useBatches, type PickedProduct } from "@/components/pickers";
import { fmtDate } from "@/lib/format";
import { createPurchaseReturn, recordSupplierPayment, setSupplierStatus } from "../../actions";

export function SupplierStatusButton({ id, active }: { id: string; active: boolean }) {
  return <ConfirmAction label={active ? "Deactivate" : "Reactivate"} title={active ? "Deactivate supplier?" : "Reactivate supplier?"} variant="ghost" action={() => setSupplierStatus(id, !active)} />;
}

export function PaymentButton({ supplierId, branches, defaultBranch, methods, invoices, today }: { supplierId: string; branches: { id: string; name: string }[]; defaultBranch: string; methods: { id: string; name: string }[]; invoices: { id: string; label: string }[]; today: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Record payment</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Record supplier payment" description="Payments reduce the amount owed and are posted to the journal." size="md">
        <ActionForm action={recordSupplierPayment.bind(null, supplierId)} onSuccess={() => setOpen(false)} className="space-y-3">
          {(s, pending) => (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Amount" required error={s.fieldErrors?.amount}><Input name="amount" type="number" min="0" step="any" autoFocus /></Field>
                <Field label="Payment date" required><DateInput name="payment_date" defaultValue={today} max={today} /></Field>
                <Field label="Paid from" required><Select name="payment_method_id">{methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select></Field>
                <Field label="Branch" required><Select name="branch_id" defaultValue={defaultBranch}>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
              </div>
              <Field label="Apply to invoice"><Select name="invoice_id" defaultValue=""><option value="">On account (unallocated)</option>{invoices.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}</Select></Field>
              <Field label="Reference" hint="Cheque no., transfer ID or mobile money transaction ID"><Input name="reference" /></Field>
              <Field label="Notes"><Textarea name="notes" rows={2} /></Field>
              <div className="flex justify-end gap-2 pt-1"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={pending}>Record payment</Button></div>
            </>
          )}
        </ActionForm>
      </Modal>
    </>
  );
}

export function ReturnButton({ supplierId, orgId, branches, defaultBranch, invoices }: { supplierId: string; orgId: string; branches: { id: string; name: string }[]; defaultBranch: string; invoices: { id: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const [branch, setBranch] = useState(defaultBranch || branches[0]?.id || "");
  const [reason, setReason] = useState("");
  const [invoice, setInvoice] = useState("");
  const [lines, setLines] = useState<{ key: string; product: PickedProduct; batch_id: string; qty: number }[]>([]);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  if (!branches.length) return null;
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>Return to supplier</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Return stock to supplier" description="Removes stock from the selected batches and credits the supplier at batch cost." size="lg"
        footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button loading={pending} disabled={!lines.length || !reason.trim() || lines.some((l) => !l.batch_id || l.qty < 1)} onClick={() => start(async () => { const r = await createPurchaseReturn(branch, supplierId, reason, lines.map((l) => ({ batch_id: l.batch_id, qty: l.qty })), invoice || null); if (r.ok) { toast.success(r.message!); setOpen(false); setLines([]); router.refresh(); } else toast.error(r.message!); })}>Record return</Button></>}>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Branch"><Select value={branch} onChange={(e) => { setBranch(e.target.value); setLines([]); }}>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
            <Field label="Credit against invoice"><Select value={invoice} onChange={(e) => setInvoice(e.target.value)}><option value="">Supplier account</option>{invoices.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}</Select></Field>
          </div>
          <Field label="Reason" required><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Damaged on delivery, short expiry" /></Field>
          <Field label="Add product"><ProductPicker orgId={orgId} onPick={(p) => setLines((ls) => [...ls, { key: crypto.randomUUID(), product: p, batch_id: "", qty: 1 }])} /></Field>
          {lines.map((l) => <ReturnLine key={l.key} line={l} branch={branch} onChange={(patch) => setLines((ls) => ls.map((x) => (x.key === l.key ? { ...x, ...patch } : x)))} onRemove={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} />)}
        </div>
      </Modal>
    </>
  );
}

function ReturnLine({ line, branch, onChange, onRemove }: { line: { product: PickedProduct; batch_id: string; qty: number }; branch: string; onChange: (p: { batch_id?: string; qty?: number }) => void; onRemove: () => void }) {
  const batches = useBatches(line.product.id, branch);
  return (
    <div className="grid grid-cols-[1fr_1.3fr_90px_auto] items-end gap-2 rounded-md border border-line p-2">
      <span className="truncate text-sm font-medium">{line.product.name}</span>
      <Select value={line.batch_id} onChange={(e) => onChange({ batch_id: e.target.value })} aria-label="Batch"><option value="">Batch…</option>{batches.map((b) => <option key={b.id} value={b.id}>{b.batch_number} · exp {fmtDate(b.expiry_date)} · {b.qty_on_hand}</option>)}</Select>
      <Input type="number" min={1} value={line.qty} onChange={(e) => onChange({ qty: Math.max(1, Math.floor(Number(e.target.value))) })} aria-label="Quantity" />
      <Button variant="ghost" onClick={onRemove} aria-label="Remove"><Trash2 className="size-4" /></Button>
    </div>
  );
}
