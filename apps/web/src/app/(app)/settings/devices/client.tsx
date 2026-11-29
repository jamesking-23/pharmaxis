"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { revokeDevice, setDeviceAllocation } from "../actions";

export function DeviceActions({ id, name, pct }: { id: string; name: string; pct: number }) {
  const [open, setOpen] = useState(false);
  const [n, setN] = useState(name);
  const [p, setP] = useState(pct);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <span className="flex justify-end gap-1">
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>Edit</Button>
      <ConfirmAction size="sm" variant="ghost" label="Revoke" title={`Revoke ${name}?`} description="Unsynchronised sales on this device will be rejected when it reconnects. Sync it first if possible." confirmVariant="danger" action={() => revokeDevice(id)} />
      <Modal open={open} onClose={() => setOpen(false)} title="Edit device" size="sm" footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button loading={pending} onClick={() => start(async () => { const r = await setDeviceAllocation(id, p, n); if (r.ok) { toast.success(r.message!); setOpen(false); router.refresh(); } else toast.error(r.message!); })}>Save</Button></>}>
        <div className="space-y-3">
          <Field label="Name"><Input value={n} onChange={(e) => setN(e.target.value)} /></Field>
          <Field label="Offline stock allocation (%)" hint="Share of each batch this terminal may sell while offline"><Input type="number" min={0} max={100} value={p} onChange={(e) => setP(Math.min(100, Math.max(0, Number(e.target.value))))} /></Field>
        </div>
      </Modal>
    </span>
  );
}
