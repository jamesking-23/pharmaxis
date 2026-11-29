"use client";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { formatMoney } from "@pharmaxis/core";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { addPackUnit, removeBarcode, setProductStatus } from "../../actions";

export function ProductActions({ productId, active }: { productId: string; active: boolean }) {
  return (
    <ConfirmAction
      label={active ? "Deactivate" : "Reactivate"}
      title={active ? "Deactivate product?" : "Reactivate product?"}
      description={active ? "Inactive products cannot be sold or ordered. History is kept." : "The product becomes available for sale and ordering again."}
      confirmVariant={active ? "danger" : "primary"}
      action={() => setProductStatus(productId, !active)}
    />
  );
}

export function UnitsAndBarcodes({
  productId,
  baseUnit,
  currency,
  units,
  barcodes,
  canManage,
}: {
  productId: string;
  baseUnit: string;
  currency: string;
  units: { id: string; name: string; factor: number; selling_price: number; status: string }[];
  barcodes: { id: string; barcode: string; unit_id: string | null }[];
  canManage: boolean;
}) {
  const [open, setOpen] = useState(false);
  const unitName = new Map(units.map((u) => [u.id, u.name]));
  return (
    <Card>
      <CardHeader
        title="Pack units and barcodes"
        description={`Base unit: ${baseUnit}`}
        actions={canManage && <Button size="sm" variant="secondary" icon={<Plus className="size-3.5" />} onClick={() => setOpen(true)}>Pack unit</Button>}
      />
      <CardBody className="space-y-4">
        <div>
          <p className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-muted">Sale units</p>
          <ul className="divide-y divide-line rounded-md border border-line text-sm">
            <li className="flex justify-between px-3 py-2"><span>{baseUnit} <span className="text-xs text-muted">(base)</span></span><span className="text-muted">×1</span></li>
            {units.map((u) => (
              <li key={u.id} className="flex justify-between px-3 py-2">
                <span>{u.name} <span className="text-xs text-muted">= {u.factor} {baseUnit}</span></span>
                <span className="tabular">{formatMoney(u.selling_price, currency)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-muted">Barcodes</p>
          {barcodes.length === 0 ? (
            <p className="text-sm text-muted">No barcodes. Add one when editing or via a pack unit.</p>
          ) : (
            <ul className="space-y-1">
              {barcodes.map((b) => (
                <li key={b.id} className="flex items-center justify-between rounded bg-cloud px-2.5 py-1.5 text-sm">
                  <span className="font-mono">{b.barcode} <span className="font-sans text-xs text-muted">{b.unit_id ? `· ${unitName.get(b.unit_id)}` : `· ${baseUnit}`}</span></span>
                  {canManage && (
                    <ConfirmAction label={<Trash2 className="size-3.5" />} variant="ghost" size="sm" title="Remove barcode?" confirmVariant="danger" action={() => removeBarcode(b.id, productId)} />
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardBody>
      <Modal open={open} onClose={() => setOpen(false)} title="Add pack unit" description="Sell in packs (e.g. a strip of 10). Stock is still tracked in base units." size="sm">
        <ActionForm action={addPackUnit.bind(null, productId)} onSuccess={() => setOpen(false)} className="space-y-3">
          {(_, pending) => (
            <>
              <Field label="Unit name" required><Input name="name" placeholder="e.g. Strip, Box" autoFocus /></Field>
              <Field label={`Contains how many ${baseUnit}?`} required><Input name="factor" type="number" min="2" step="1" /></Field>
              <Field label="Selling price for this unit" required><Input name="selling_price" type="number" min="0" step="any" /></Field>
              <Field label="Barcode for this unit (optional)"><Input name="barcode" className="font-mono" /></Field>
              <div className="flex justify-end gap-2 pt-1">
                <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
                <Button type="submit" loading={pending}>Add unit</Button>
              </div>
            </>
          )}
        </ActionForm>
      </Modal>
    </Card>
  );
}
