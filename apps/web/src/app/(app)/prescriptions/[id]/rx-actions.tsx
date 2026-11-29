"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { useToast } from "@/components/ui/toast";
import { ProductPicker } from "@/components/pickers";
import { closePrescription, mapPrescriptionItem, verifyPrescription } from "../../customers/actions";

export function RxActions({ id, status, canVerify, canManage, allMapped }: { id: string; status: string; canVerify: boolean; canManage: boolean; allMapped: boolean }) {
  return (
    <>
      {status === "received" && canVerify && (allMapped ? (
        <ConfirmAction label="Verify prescription" variant="primary" title="Verify prescription?" description="Confirm the prescription is authentic, complete and clinically appropriate. This is recorded against your name." reason={{ label: "Verification notes (optional)" }} action={(n) => verifyPrescription(id, n)} />
      ) : <span className="text-xs text-warning-700">Link every item to a product to verify</span>)}
      {canManage && !["closed", "cancelled", "dispensed"].includes(status) && (
        <>
          {status === "partially_dispensed" && <ConfirmAction label="Close" title="Close prescription?" description="The remaining quantity will no longer be dispensable." reason={{ label: "Reason", required: true }} action={(r) => closePrescription(id, false, r)} />}
          {(status === "received" || status === "verified") && <ConfirmAction label="Cancel" variant="ghost" title="Cancel prescription?" reason={{ label: "Reason", required: true }} confirmVariant="danger" action={(r) => closePrescription(id, true, r)} />}
        </>
      )}
    </>
  );
}

export function MapItem({ orgId, itemId, prescriptionId }: { orgId: string; itemId: string; prescriptionId: string }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <div className={pending ? "opacity-50" : "w-64"}>
      <ProductPicker orgId={orgId} placeholder="Link product…" onPick={(p) => start(async () => { const r = await mapPrescriptionItem(itemId, p.id, prescriptionId); if (r.ok) { toast.success(r.message!); router.refresh(); } else toast.error(r.message!); })} />
    </div>
  );
}
