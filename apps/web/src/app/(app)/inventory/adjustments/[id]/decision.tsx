"use client";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { decideAdjustment } from "../../actions";

export function DecisionButtons({ id, ownRequest }: { id: string; ownRequest: boolean }) {
  if (ownRequest) return <p className="text-xs text-muted">Awaiting approval by another authorised user.</p>;
  return (
    <>
      <ConfirmAction label="Reject" title="Reject adjustment?" reason={{ label: "Reason for rejection", required: true }} confirmVariant="danger" action={(r) => decideAdjustment(id, false, r)} />
      <ConfirmAction label="Approve and post" variant="primary" title="Approve adjustment?" description="Stock will be changed immediately and the change recorded in the ledger and journal." reason={{ label: "Approval notes (optional)" }} action={(r) => decideAdjustment(id, true, r)} />
    </>
  );
}
