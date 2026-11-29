"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { EmptyState } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { ProductPicker, useBatches, type PickedProduct } from "@/components/pickers";
import { fmtDate } from "@/lib/format";
import { requestAdjustment } from "../../actions";

interface Line { key: string; product: PickedProduct; batch_id: string; direction: "in" | "out"; qty: number; reason_code: string; note: string }

export function AdjustmentForm({ orgId, branches, defaultBranch, reasons }: { orgId: string; branches: { id: string; name: string }[]; defaultBranch: string; reasons: { code: string; label: string; direction: string }[] }) {
  const [branch, setBranch] = useState(defaultBranch);
  const [lines, setLines] = useState<Line[]>([]);
  const [notes, setNotes] = useState("");
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const update = (key: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const valid = lines.length > 0 && lines.every((l) => l.batch_id && l.qty > 0 && l.reason_code);
  const submit = () =>
    start(async () => {
      const res = await requestAdjustment(branch, notes, lines.map((l) => ({ batch_id: l.batch_id, qty_change: l.direction === "in" ? l.qty : -l.qty, reason_code: l.reason_code, note: l.note || undefined })));
      if (res.ok) { toast.success(res.message!); router.push(res.redirectTo!); } else toast.error(res.message!);
    });
  return (
    <div className="space-y-4">
      <Card>
        <CardBody className="grid gap-4 sm:grid-cols-3">
          <Field label="Branch" required>
            <Select value={branch} onChange={(e) => { setBranch(e.target.value); setLines([]); }}>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>
          </Field>
          <Field label="Add product" className="sm:col-span-2">
            <ProductPicker orgId={orgId} onPick={(p) => setLines((ls) => [...ls, { key: crypto.randomUUID(), product: p, batch_id: "", direction: "out", qty: 1, reason_code: "", note: "" }])} />
          </Field>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Adjustment lines" description="Choose the exact batch being corrected." />
        {lines.length === 0 ? <EmptyState title="Add a product to begin" /> : (
          <div className="divide-y divide-line">
            {lines.map((l) => <LineRow key={l.key} line={l} branch={branch} reasons={reasons} onChange={(p) => update(l.key, p)} onRemove={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} />)}
          </div>
        )}
      </Card>
      <Card>
        <CardBody>
          <Field label="Notes for the approver"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} /></Field>
        </CardBody>
      </Card>
      <div className="flex justify-end"><Button onClick={submit} loading={pending} disabled={!valid}>Submit for approval</Button></div>
    </div>
  );
}

function LineRow({ line, branch, reasons, onChange, onRemove }: { line: Line; branch: string; reasons: { code: string; label: string; direction: string }[]; onChange: (p: Partial<Line>) => void; onRemove: () => void }) {
  const batches = useBatches(line.product.id, branch, line.direction === "in");
  const batch = batches.find((b) => b.id === line.batch_id);
  const allowed = reasons.filter((r) => r.direction === "either" || r.direction === line.direction);
  return (
    <div className="grid items-end gap-3 p-4 md:grid-cols-[1.4fr_1.4fr_0.8fr_0.7fr_1.2fr_auto]">
      <div className="min-w-0"><p className="truncate text-sm font-medium">{line.product.name}</p><p className="text-xs text-muted">{line.product.sku} · {line.product.base_unit}</p></div>
      <Field label="Batch">
        <Select value={line.batch_id} onChange={(e) => onChange({ batch_id: e.target.value })}>
          <option value="">Select batch…</option>
          {batches.map((b) => <option key={b.id} value={b.id}>{b.batch_number} · exp {fmtDate(b.expiry_date)} · {b.qty_on_hand} on hand</option>)}
        </Select>
      </Field>
      <Field label="Direction">
        <Select value={line.direction} onChange={(e) => onChange({ direction: e.target.value as "in" | "out", reason_code: "", batch_id: "" })}>
          <option value="out">Remove (−)</option>
          <option value="in">Add (+)</option>
        </Select>
      </Field>
      <Field label="Quantity" error={line.direction === "out" && batch && line.qty > batch.qty_on_hand ? `Max ${batch.qty_on_hand}` : undefined}>
        <Input type="number" min={1} value={line.qty} onChange={(e) => onChange({ qty: Math.max(0, Math.floor(Number(e.target.value))) })} />
      </Field>
      <Field label="Reason">
        <Select value={line.reason_code} onChange={(e) => onChange({ reason_code: e.target.value })}>
          <option value="">Select reason…</option>
          {allowed.map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}
        </Select>
      </Field>
      <Button variant="ghost" onClick={onRemove} aria-label="Remove line"><Trash2 className="size-4" /></Button>
    </div>
  );
}
