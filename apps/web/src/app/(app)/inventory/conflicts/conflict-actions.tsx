"use client";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { resolveConflict } from "../actions";

export function ConflictActions({ id }: { id: string }) {
  return (
    <div className="flex gap-1.5">
      <ConfirmAction size="sm" label="Resolve" variant="primary" title="Mark as resolved" description="Describe what was done (e.g. stock adjustment ADJ-…, staff counselled)." reason={{ label: "Resolution notes", required: true }} action={(r) => resolveConflict(id, false, r)} />
      <ConfirmAction size="sm" label="Dismiss" variant="ghost" title="Dismiss conflict" reason={{ label: "Why is no action needed?", required: true }} action={(r) => resolveConflict(id, true, r)} />
    </div>
  );
}
