"use client";
import { DateInput } from "@/components/ui/date-input";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { formatMoney } from "@pharmaxis/core";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { EmptyState } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { ProductPicker } from "@/components/pickers";
import { savePurchaseOrder } from "../actions";

export interface PoLineState { product_id: string; name: string; sku: string; unit: string; qty_ordered: number; unit_cost_estimate: number }

export function PurchaseOrderForm({ id, orgId, currency, branches, suppliers, initial }: {
  id: string | null; orgId: string; currency: string;
  branches: { id: string; name: string }[]; suppliers: { id: string; name: string }[];
  initial: { branch_id: string; supplier_id: string; expected_date: string; notes: string; lines: PoLineState[] };
}) {
  const [h, setH] = useState(initial);
  const [lines, setLines] = useState<PoLineState[]>(initial.lines);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const total = lines.reduce((s, l) => s + l.qty_ordered * l.unit_cost_estimate, 0);
  const save = (submit: boolean) => start(async () => {
    const r = await savePurchaseOrder(id, h.branch_id, h.supplier_id, h.expected_date, h.notes, lines.map((l) => ({ product_id: l.product_id, qty_ordered: l.qty_ordered, unit_cost_estimate: l.unit_cost_estimate })), submit);
    if (r.ok) { toast.success(r.message!); router.push(r.redirectTo!); } else toast.error(r.message!);
  });
  return (
    <div className="space-y-4">
      <Card>
        <CardBody className="grid gap-4 sm:grid-cols-3">
          <Field label="Supplier" required>
            <Select value={h.supplier_id} onChange={(e) => setH({ ...h, supplier_id: e.target.value })}><option value="">Choose supplier…</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
          </Field>
          <Field label="Deliver to branch" required><Select value={h.branch_id} onChange={(e) => setH({ ...h, branch_id: e.target.value })}>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
          <Field label="Expected delivery"><DateInput value={h.expected_date} onChange={(e) => setH({ ...h, expected_date: e.target.value })} /></Field>
          <Field label="Add product" className="sm:col-span-3">
            <ProductPicker orgId={orgId} onPick={(p) => setLines((ls) => (ls.some((l) => l.product_id === p.id) ? ls : [...ls, { product_id: p.id, name: p.name, sku: p.sku, unit: p.base_unit, qty_ordered: 1, unit_cost_estimate: 0 }]))} />
          </Field>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Order lines" description="Quantities in base units. Costs are estimates; actual costs are captured on receipt." />
        {lines.length === 0 ? <EmptyState title="Add products to this order" /> : (
          <table className="table-base">
            <thead><tr><th>Product</th><th className="text-right">Quantity</th><th className="text-right">Est. unit cost</th><th className="text-right">Line</th><th /></tr></thead>
            <tbody>
              {lines.map((l, i) => (
                <tr key={l.product_id}>
                  <td><span className="font-medium">{l.name}</span><span className="block text-xs text-muted">{l.sku} · {l.unit}</span></td>
                  <td className="text-right"><Input type="number" min={1} className="ml-auto w-28 text-right" value={l.qty_ordered} onChange={(e) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, qty_ordered: Math.max(1, Math.floor(Number(e.target.value))) } : x)))} aria-label="Quantity" /></td>
                  <td className="text-right"><Input type="number" min={0} step="any" className="ml-auto w-32 text-right" value={l.unit_cost_estimate} onChange={(e) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, unit_cost_estimate: Math.max(0, Number(e.target.value)) } : x)))} aria-label="Unit cost" /></td>
                  <td className="text-right tabular">{formatMoney(l.qty_ordered * l.unit_cost_estimate, currency)}</td>
                  <td className="w-10"><Button variant="ghost" size="sm" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} aria-label="Remove"><Trash2 className="size-4" /></Button></td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={3} className="text-right text-sm font-semibold">Estimated total</td><td className="text-right font-semibold tabular">{formatMoney(total, currency)}</td><td /></tr></tfoot>
          </table>
        )}
      </Card>
      <Card><CardBody><Field label="Notes to supplier / approver"><Textarea rows={2} value={h.notes} onChange={(e) => setH({ ...h, notes: e.target.value })} /></Field></CardBody></Card>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={() => save(false)} loading={pending} disabled={!lines.length || !h.supplier_id}>Save draft</Button>
        <Button onClick={() => save(true)} loading={pending} disabled={!lines.length || !h.supplier_id}>Submit for approval</Button>
      </div>
    </div>
  );
}
