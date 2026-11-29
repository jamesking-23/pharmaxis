"use client";
import { useState } from "react";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { recordCustomerPayment } from "../actions";

export function CustomerPaymentButton({ customerId, branches, defaultBranch, methods }: { customerId: string; branches: { id: string; name: string }[]; defaultBranch: string; methods: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Record payment</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Record customer payment" size="sm">
        <ActionForm action={recordCustomerPayment.bind(null, customerId)} onSuccess={() => setOpen(false)} className="space-y-3">
          {(s, pending) => (
            <>
              <Field label="Amount" required error={s.fieldErrors?.amount}><Input name="amount" type="number" min={0} step="any" autoFocus /></Field>
              <Field label="Method" required><Select name="payment_method_id">{methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select></Field>
              <Field label="Branch" required><Select name="branch_id" defaultValue={defaultBranch}>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
              <Field label="Reference"><Input name="reference" /></Field>
              <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={pending}>Record</Button></div>
            </>
          )}
        </ActionForm>
      </Modal>
    </>
  );
}
