"use client";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { cancelPurchaseOrder, decidePurchaseOrder, submitPurchaseOrder } from "../../actions";

export function PoActions({ id, status, canEdit, canApprove }: { id: string; status: string; canEdit: boolean; canApprove: boolean }) {
  return (
    <>
      {status === "draft" && canEdit && <ConfirmAction label="Submit for approval" variant="primary" title="Submit purchase order?" action={() => submitPurchaseOrder(id)} />}
      {status === "pending_approval" && canApprove && (
        <>
          <ConfirmAction label="Return to draft" title="Return to draft?" reason={{ label: "What needs to change?", required: true }} action={(r) => decidePurchaseOrder(id, false, r)} />
          <ConfirmAction label="Approve" variant="primary" title="Approve purchase order?" description="Goods can then be received against this order." reason={{ label: "Notes (optional)" }} action={(r) => decidePurchaseOrder(id, true, r)} />
        </>
      )}
      {!["received", "cancelled", "closed"].includes(status) && canEdit && (
        <ConfirmAction label={status === "partially_received" ? "Close order" : "Cancel order"} variant="ghost" title={status === "partially_received" ? "Close the remaining balance?" : "Cancel purchase order?"} reason={{ label: "Reason", required: true }} confirmVariant="danger" action={(r) => cancelPurchaseOrder(id, r)} />
      )}
    </>
  );
}
