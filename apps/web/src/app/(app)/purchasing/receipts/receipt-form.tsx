"use client";
import { DateInput } from "@/components/ui/date-input";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, Trash2 } from "lucide-react";
import { formatMoney } from "@pharmaxis/core";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { EmptyState, Notice } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { ProductPicker } from "@/components/pickers";
import { saveGoodsReceipt, type ReceiptLineInput } from "../actions";

export interface ReceiptLineState extends ReceiptLineInput { key: string; name: string; sku: string; unit: string; requires_expiry: boolean; ordered?: number }

export function ReceiptForm({ orgId, currency, branches, suppliers, today, initial, poLabel }: {
  orgId: string; currency: string; branches: { id: string; name: string }[]; suppliers: { id: string; name: string }[]; today: string;
  initial: { id: string | null; branch_id: string; supplier_id: string; po_id: string | null; invoice_number: string; invoice_date: string; received_date: string; notes: string; lines: ReceiptLineState[] };
  poLabel?: string;
}) {
  const [h, setH] = useState(initial);
  const [lines, setLines] = useState<ReceiptLineState[]>(initial.lines);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const upd = (key: string, patch: Partial<ReceiptLineState>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const total = lines.reduce((s, l) => s + l.qty_received * l.unit_cost, 0);
  const problems = lines.flatMap((l) => [
    !l.batch_number.trim() ? `${l.name}: batch number missing` : null,
    l.requires_expiry && !l.expiry_date ? `${l.name}: expiry date missing` : null,
    l.expiry_date && l.expiry_date <= h.received_date ? `${l.name}: already expired` : null,
    !(l.qty_received > 0) ? `${l.name}: quantity missing` : null,
  ].filter(Boolean) as string[]);
  const short = lines.filter((l) => l.ordered !== undefined && l.qty_received < l.ordered);
  const save = (post: boolean) => start(async () => {
    const r = await saveGoodsReceipt(h.id, { branch_id: h.branch_id, supplier_id: h.supplier_id, po_id: h.po_id, invoice_number: h.invoice_number, invoice_date: h.invoice_date, received_date: h.received_date, notes: h.notes },
      lines.map(({ po_line_id, product_id, batch_number, expiry_date, manufacture_date, qty_received, qty_free, unit_cost, discrepancy_note }) => ({ po_line_id: po_line_id ?? null, product_id, batch_number, expiry_date: expiry_date || null, manufacture_date: manufacture_date || null, qty_received, qty_free, unit_cost, discrepancy_note: discrepancy_note || null })), post);
    if (r.ok) { toast.success(r.message!); router.push(r.redirectTo!); } else { toast.error(r.message!); if (r.redirectTo) router.push(r.redirectTo); }
  });
  return (
    <div className="space-y-4">
      <Card>
        <CardBody className="grid gap-4 sm:grid-cols-3">
          <Field label="Supplier" required>
            <Select value={h.supplier_id} disabled={!!h.po_id} onChange={(e) => setH({ ...h, supplier_id: e.target.value })}><option value="">Choose supplier…</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
          </Field>
          <Field label="Receiving branch" required><Select value={h.branch_id} disabled={!!h.po_id} onChange={(e) => setH({ ...h, branch_id: e.target.value })}>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
          <Field label="Purchase order"><Input value={poLabel ?? "Direct receipt (no PO)"} disabled /></Field>
          <Field label="Supplier invoice / delivery note no."><Input value={h.invoice_number} onChange={(e) => setH({ ...h, invoice_number: e.target.value })} /></Field>
          <Field label="Invoice date"><DateInput value={h.invoice_date} max={today} onChange={(e) => setH({ ...h, invoice_date: e.target.value })} /></Field>
          <Field label="Date received" required><DateInput value={h.received_date} max={today} onChange={(e) => setH({ ...h, received_date: e.target.value })} /></Field>
          {!h.po_id && (
            <Field label="Add product" className="sm:col-span-3">
              <ProductPicker orgId={orgId} onPick={(p) => setLines((ls) => [...ls, { key: crypto.randomUUID(), product_id: p.id, name: p.name, sku: p.sku, unit: p.base_unit, requires_expiry: p.requires_expiry, batch_number: p.initial_batch_number ?? "", expiry_date: p.initial_expiry_date && p.initial_expiry_date > today ? p.initial_expiry_date : null, qty_received: 1, qty_free: 0, unit_cost: 0 }])} />
            </Field>
          )}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Received items" description="One line per batch. Split a line if one product arrived in several batches. Quantities and costs are per base unit." />
        {lines.length === 0 ? <EmptyState title="Add the products received" /> : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead><tr><th>Product</th><th>Batch no.</th><th>Expiry</th><th className="text-right">Qty received</th><th className="text-right">Free</th><th className="text-right">Unit cost</th><th className="text-right">Line value</th><th /></tr></thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.key}>
                    <td className="min-w-48"><span className="font-medium">{l.name}</span><span className="block text-xs text-muted">{l.sku} · {l.unit}{l.ordered !== undefined ? ` · ordered ${l.ordered}` : ""}</span></td>
                    <td><Input className="w-32 font-mono" value={l.batch_number} onChange={(e) => upd(l.key, { batch_number: e.target.value })} aria-label="Batch number" /></td>
                    <td><DateInput className="w-40" value={l.expiry_date ?? ""} min={h.received_date} onChange={(e) => upd(l.key, { expiry_date: e.target.value || null })} aria-label="Expiry date" /></td>
                    <td className="text-right"><Input type="number" min={1} className="ml-auto w-24 text-right" value={l.qty_received} onChange={(e) => upd(l.key, { qty_received: Math.max(0, Math.floor(Number(e.target.value))) })} aria-label="Quantity received" /></td>
                    <td className="text-right"><Input type="number" min={0} className="ml-auto w-20 text-right" value={l.qty_free} onChange={(e) => upd(l.key, { qty_free: Math.max(0, Math.floor(Number(e.target.value))) })} aria-label="Free quantity" /></td>
                    <td className="text-right"><Input type="number" min={0} step="any" className="ml-auto w-28 text-right" value={l.unit_cost} onChange={(e) => upd(l.key, { unit_cost: Math.max(0, Number(e.target.value)) })} aria-label="Unit cost" /></td>
                    <td className="text-right tabular">{formatMoney(l.qty_received * l.unit_cost, currency)}</td>
                    <td className="whitespace-nowrap">
                      <Button variant="ghost" size="sm" title="Split into another batch" onClick={() => setLines((ls) => { const i = ls.findIndex((x) => x.key === l.key); const copy = { ...l, key: crypto.randomUUID(), batch_number: "", expiry_date: null, qty_received: 1, qty_free: 0, ordered: undefined }; return [...ls.slice(0, i + 1), copy, ...ls.slice(i + 1)]; })} aria-label="Split line"><Copy className="size-4" /></Button>
                      <Button variant="ghost" size="sm" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} aria-label="Remove line"><Trash2 className="size-4" /></Button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><td colSpan={6} className="text-right font-semibold">Total value</td><td className="text-right font-semibold tabular">{formatMoney(total, currency)}</td><td /></tr></tfoot>
            </table>
          </div>
        )}
      </Card>
      {short.length > 0 && <Notice tone="warning" title="Short delivery">{short.map((l) => `${l.name}: ${l.qty_received} of ${l.ordered}`).join("; ")}. The purchase order stays open for the balance.</Notice>}
      <Card><CardBody><Field label="Notes / discrepancies"><Textarea rows={2} value={h.notes} onChange={(e) => setH({ ...h, notes: e.target.value })} /></Field></CardBody></Card>
      {problems.length > 0 && lines.length > 0 && <Notice tone="danger" title="Complete these before posting">{problems.slice(0, 6).join(" · ")}</Notice>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={() => save(false)} loading={pending} disabled={!lines.length || !h.supplier_id}>Save draft</Button>
        <Button onClick={() => save(true)} loading={pending} disabled={!lines.length || !h.supplier_id || problems.length > 0}>Post receipt</Button>
      </div>
    </div>
  );
}
