"use client";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { cancelGoodsReceipt } from "../../actions";

export function ReceiptActions({ id }: { id: string }) {
  return <ConfirmAction label="Discard draft" variant="ghost" title="Discard this draft receipt?" description="No stock has been changed." confirmVariant="danger" action={() => cancelGoodsReceipt(id)} />;
}
