"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { approveStocktake, cancelStocktake, saveCounts, submitStocktake } from "../../actions";

interface Line { id: string; product: string; sku: string; unit: string; batch: string; expiry: string; expected: number; counted: number | null; note: string }

export function CountSheet({ id, status, canCount, canApprove, lines }: { id: string; status: string; canCount: boolean; canApprove: boolean; lines: Line[] }) {
  const editable = status === "counting" && canCount;
  const [counts, setCounts] = useState<Record<string, string>>(Object.fromEntries(lines.map((l) => [l.id, l.counted == null ? "" : String(l.counted)])));
  const [filter, setFilter] = useState("");
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const dirty = lines.filter((l) => counts[l.id] !== "" && Number(counts[l.id]) !== l.counted);
  const counted = lines.filter((l) => counts[l.id] !== "").length;
  const variances = lines.filter((l) => counts[l.id] !== "" && Number(counts[l.id]) !== l.expected);
  const shown = useMemo(() => lines.filter((l) => !filter || `${l.product} ${l.sku} ${l.batch}`.toLowerCase().includes(filter.toLowerCase())), [lines, filter]);
  const save = () => start(async () => {
    const r = await saveCounts(id, dirty.map((l) => ({ line_id: l.id, counted_qty: Number(counts[l.id]) })));
    if (r.ok) { toast.success(r.message!); router.refresh(); } else toast.error(r.message!);
  });
  return (
    <Card>
      <CardHeader
        title="Count sheet"
        description={`${counted} of ${lines.length} batches counted · ${variances.length} with variance`}
        actions={
          <>
            <input className="input h-8 w-56" placeholder="Filter…" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter count sheet" />
            {editable && <Button size="sm" variant="secondary" onClick={save} loading={pending} disabled={!dirty.length}>Save {dirty.length || ""} counts</Button>}
            {editable && <ConfirmAction size="sm" label="Submit for approval" variant="primary" title="Submit stocktake?" description="Counts are locked once submitted." action={async () => { if (dirty.length) await saveCounts(id, dirty.map((l) => ({ line_id: l.id, counted_qty: Number(counts[l.id]) }))); return submitStocktake(id); }} />}
            {status === "submitted" && canApprove && <ConfirmAction size="sm" label="Approve and post variances" variant="primary" title="Approve stocktake?" description={`${variances.length} variance(s) will be posted to the stock ledger and journal.`} action={() => approveStocktake(id)} />}
            {(status === "counting" || status === "submitted") && canCount && <ConfirmAction size="sm" label="Cancel" variant="ghost" title="Cancel stocktake?" description="No stock will change." confirmVariant="danger" action={() => cancelStocktake(id)} />}
          </>
        }
      />
      <div className="max-h-[65vh] overflow-auto">
        <table className="table-base">
          <thead><tr><th>Product</th><th>Batch</th><th>Expiry</th><th className="text-right">Expected</th><th className="text-right">Counted</th><th className="text-right">Variance</th></tr></thead>
          <tbody>
            {shown.map((l) => {
              const c = counts[l.id];
              const v = c === "" || c === undefined ? null : Number(c) - l.expected;
              return (
                <tr key={l.id}>
                  <td><span className="font-medium">{l.product}</span><span className="block text-xs text-muted">{l.sku}</span></td>
                  <td className="font-mono">{l.batch}</td>
                  <td>{l.expiry}</td>
                  <td className="text-right tabular">{l.expected}</td>
                  <td className="text-right">
                    {editable ? <Input type="number" min={0} inputMode="numeric" className="ml-auto w-24 text-right" value={c} onChange={(e) => setCounts((x) => ({ ...x, [l.id]: e.target.value === "" ? "" : String(Math.max(0, Math.floor(Number(e.target.value)))) }))} aria-label={`Count for ${l.product} batch ${l.batch}`} /> : <span className="tabular">{c === "" ? "—" : c}</span>}
                  </td>
                  <td className={`text-right font-semibold tabular ${v == null || v === 0 ? "text-faint" : v > 0 ? "text-success-700" : "text-danger-700"}`}>{v == null ? "—" : v > 0 ? `+${v}` : v}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
