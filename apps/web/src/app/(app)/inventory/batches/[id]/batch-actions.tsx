"use client";
import { useState } from "react";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { disposeStock, recallBatchNumber, setBatchStatus } from "../../actions";

export function BatchActions({ batchId, productId, batchNumber, status, qtyOnHand, canManage, canDispose, canRecallAll }: { batchId: string; productId: string; batchNumber: string; status: string; qtyOnHand: number; canManage: boolean; canDispose: boolean; canRecallAll: boolean }) {
  const [dispose, setDispose] = useState(false);
  if (status === "disposed") return null;
  return (
    <>
      {canManage && status !== "available" && (
        <ConfirmAction label="Release for sale" title="Release batch for sale?" description="Confirm the stock has been inspected and is fit to sell." reason={{ label: "Inspection notes", required: true }} action={(r) => setBatchStatus(batchId, "available", r)} />
      )}
      {canManage && status === "available" && (
        <ConfirmAction label="Quarantine" title="Quarantine this batch?" description="Quarantined stock is blocked from sale until released." reason={{ label: "Reason", required: true }} confirmVariant="danger" action={(r) => setBatchStatus(batchId, "quarantined", r)} />
      )}
      {canManage && status !== "recalled" && (
        <ConfirmAction label="Recall" title={`Recall batch ${batchNumber}?`} description="Recalled stock is blocked from sale at this branch." reason={{ label: "Recall notice / reason", required: true }} confirmVariant="danger" action={(r) => setBatchStatus(batchId, "recalled", r)} />
      )}
      {canRecallAll && (
        <ConfirmAction label="Recall in all branches" variant="ghost" title={`Recall ${batchNumber} everywhere?`} description="Every branch's stock of this product with this batch number will be recalled." reason={{ label: "Recall notice / reason", required: true }} confirmVariant="danger" action={(r) => recallBatchNumber(productId, batchNumber, r)} />
      )}
      {canDispose && qtyOnHand > 0 && <Button variant="danger" onClick={() => setDispose(true)}>Record disposal</Button>}
      <Modal open={dispose} onClose={() => setDispose(false)} title="Record disposal" description="Creates a disposal register entry and removes the stock from inventory." size="md">
        <ActionForm action={disposeStock.bind(null, batchId)} onSuccess={() => setDispose(false)} className="space-y-3">
          {(_, pending) => (
            <>
              <Field label={`Quantity (max ${qtyOnHand})`} required><Input name="qty" type="number" min="1" max={qtyOnHand} defaultValue={qtyOnHand} /></Field>
              <Field label="Reason" required><Input name="reason" placeholder="e.g. Expired, damaged, recalled" /></Field>
              <Field label="Disposal method" required hint="Follow current NDA disposal guidance."><Input name="method" placeholder="e.g. Collected by licensed waste contractor" /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Witness"><Input name="witness" /></Field>
                <Field label="Authority / certificate ref."><Input name="authority_reference" /></Field>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <Button variant="secondary" onClick={() => setDispose(false)}>Cancel</Button>
                <Button type="submit" variant="danger" loading={pending}>Record disposal</Button>
              </div>
            </>
          )}
        </ActionForm>
      </Modal>
    </>
  );
}
