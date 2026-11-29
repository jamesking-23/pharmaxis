"use client";
import { useState } from "react";
import { Plus } from "lucide-react";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { saveBranch, setBranchStatus } from "./actions";

type B = { id: string; name: string; code: string; phone: string | null; address: string | null; license_number: string | null; superintendent_name: string | null };

export function BranchButton({ initial }: { initial?: B }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size={initial ? "sm" : "md"} variant={initial ? "ghost" : "primary"} icon={initial ? undefined : <Plus className="size-4" />} onClick={() => setOpen(true)}>{initial ? "Edit" : "New branch"}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={initial ? `Edit ${initial.name}` : "New branch"} size="md">
        <ActionForm action={saveBranch.bind(null, initial?.id ?? null)} onSuccess={() => setOpen(false)} className="grid gap-3 sm:grid-cols-3">
          {(s, pending) => (
            <>
              <Field label="Name" required error={s.fieldErrors?.name} className="sm:col-span-2"><Input name="name" defaultValue={initial?.name} autoFocus /></Field>
              <Field label="Code" required error={s.fieldErrors?.code} hint="On receipts"><Input name="code" defaultValue={initial?.code} className="uppercase" /></Field>
              <Field label="Phone"><Input name="phone" defaultValue={initial?.phone ?? ""} /></Field>
              <Field label="Address" className="sm:col-span-2"><Input name="address" defaultValue={initial?.address ?? ""} /></Field>
              <Field label="Premises licence no." className="sm:col-span-1"><Input name="license_number" defaultValue={initial?.license_number ?? ""} /></Field>
              <Field label="Superintendent pharmacist" className="sm:col-span-2"><Input name="superintendent_name" defaultValue={initial?.superintendent_name ?? ""} /></Field>
              <div className="flex justify-end gap-2 sm:col-span-3"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={pending}>Save</Button></div>
            </>
          )}
        </ActionForm>
      </Modal>
    </>
  );
}

export function BranchStatus({ id, active }: { id: string; active: boolean }) {
  return <ConfirmAction size="sm" variant="ghost" label={active ? "Deactivate" : "Reactivate"} title={active ? "Deactivate branch?" : "Reactivate branch?"} description={active ? "Inactive branches cannot sell or receive stock. History is kept." : undefined} confirmVariant={active ? "danger" : "primary"} action={() => setBranchStatus(id, !active)} />;
}
