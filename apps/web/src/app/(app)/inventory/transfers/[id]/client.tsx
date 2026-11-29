"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { cancelTransfer, dispatchTransfer, receiveTransfer } from "../../actions";

export function TransferActions({ id, status, canDispatch }: { id: string; status: string; canDispatch: boolean }) {
  if (status !== "draft" || !canDispatch) return null;
  return (
    <>
      <ConfirmAction label="Cancel" title="Cancel this transfer?" confirmVariant="danger" action={() => cancelTransfer(id)} />
      <ConfirmAction label="Dispatch" variant="primary" title="Dispatch transfer?" description="Sellable stock is allocated first-expiry-first-out and removed from the sending branch now." action={() => dispatchTransfer(id)} />
    </>
  );
}

export function ReceiveForm({ id, items }: { id: string; items: { id: string; product: string; unit: string; batch: string; expiry: string; qty: number }[] }) {
  const [qty, setQty] = useState<Record<string, number>>(Object.fromEntries(items.map((i) => [i.id, i.qty])));
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const short = items.some((i) => (qty[i.id] ?? 0) < i.qty);
  return (
    <Card>
      <CardHeader title="Receive transfer" description="Enter the quantity physically received. Any shortfall is written off and recorded." actions={<Button loading={pending} onClick={() => start(async () => { const r = await receiveTransfer(id, items.map((i) => ({ item_id: i.id, qty_received: qty[i.id] ?? 0 }))); if (r.ok) { toast.success(r.message!); router.refresh(); } else toast.error(r.message!); })}>{short ? "Receive with shortfall" : "Receive all"}</Button>} />
      <table className="table-base">
        <thead><tr><th>Product</th><th>Batch</th><th>Expiry</th><th className="text-right">Dispatched</th><th className="text-right">Received</th></tr></thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id}>
              <td className="font-medium">{i.product}</td><td className="font-mono">{i.batch}</td><td>{i.expiry}</td>
              <td className="text-right tabular">{i.qty} {i.unit}</td>
              <td className="text-right"><Input type="number" min={0} max={i.qty} className="ml-auto w-24 text-right" value={qty[i.id]} onChange={(e) => setQty((q) => ({ ...q, [i.id]: Math.min(i.qty, Math.max(0, Math.floor(Number(e.target.value)))) }))} aria-label={`Received quantity for ${i.product}`} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
