"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { EmptyState } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { ProductPicker, type PickedProduct } from "@/components/pickers";
import { createTransfer } from "../../actions";

export function TransferForm({ orgId, fromBranches, allBranches, defaultFrom }: { orgId: string; fromBranches: { id: string; name: string }[]; allBranches: { id: string; name: string }[]; defaultFrom: string }) {
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(allBranches.find((b) => b.id !== defaultFrom)?.id ?? "");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<{ product: PickedProduct; qty: number }[]>([]);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const submit = () =>
    start(async () => {
      const res = await createTransfer(from, to, notes, lines.map((l) => ({ product_id: l.product.id, qty: l.qty })));
      if (res.ok) { toast.success(res.message!); router.push(res.redirectTo!); } else toast.error(res.message!);
    });
  return (
    <div className="space-y-4">
      <Card>
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label="From branch" required><Select value={from} onChange={(e) => setFrom(e.target.value)}>{fromBranches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
          <Field label="To branch" required error={from === to ? "Choose a different branch" : undefined}><Select value={to} onChange={(e) => setTo(e.target.value)}>{allBranches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
          <Field label="Add product" className="sm:col-span-2"><ProductPicker orgId={orgId} onPick={(p) => setLines((ls) => (ls.some((l) => l.product.id === p.id) ? ls : [...ls, { product: p, qty: 1 }]))} /></Field>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Products to transfer" description="Batches are allocated first-expiry-first-out from sellable stock when dispatched." />
        {lines.length === 0 ? <EmptyState title="No products added" /> : (
          <ul className="divide-y divide-line">
            {lines.map((l, i) => (
              <li key={l.product.id} className="flex items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{l.product.name}</span><span className="text-xs text-muted">{l.product.sku}</span></span>
                <Input type="number" min={1} className="w-28" value={l.qty} onChange={(e) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, qty: Math.max(1, Math.floor(Number(e.target.value))) } : x)))} aria-label="Quantity" />
                <span className="w-16 text-xs text-muted">{l.product.base_unit}</span>
                <Button variant="ghost" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} aria-label="Remove"><Trash2 className="size-4" /></Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card><CardBody><Field label="Notes"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field></CardBody></Card>
      <div className="flex justify-end"><Button onClick={submit} loading={pending} disabled={!lines.length || !to || from === to}>Create transfer</Button></div>
    </div>
  );
}
