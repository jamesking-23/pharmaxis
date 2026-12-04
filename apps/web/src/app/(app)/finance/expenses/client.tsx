"use client";
import { DateInput } from "@/components/ui/date-input";
import { useState } from "react";
import { Plus } from "lucide-react";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Field, Input, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { recordExpense, voidExpense } from "../actions";

export function ExpenseButton({ branches, defaultBranch, accounts, methods, today }: { branches: { id: string; name: string }[]; defaultBranch: string; accounts: { id: string; code: string; name: string }[]; methods: { id: string; name: string }[]; today: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button icon={<Plus className="size-4" />} onClick={() => setOpen(true)}>Record expense</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Record expense" description="Posted immediately to the journal. Corrections are made by voiding." size="md">
        <ActionForm action={recordExpense} onSuccess={() => setOpen(false)} className="space-y-3">
          {(s, pending) => (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Date" required error={s.fieldErrors?.expense_date}><DateInput name="expense_date" defaultValue={today} max={today} /></Field>
                <Field label="Amount" required error={s.fieldErrors?.amount}><Input name="amount" type="number" min={0} step="any" autoFocus /></Field>
                <Field label="Category" required error={s.fieldErrors?.account_id}><Select name="account_id" defaultValue=""><option value="">Choose…</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</Select></Field>
                <Field label="Paid from" required error={s.fieldErrors?.payment_method_id}><Select name="payment_method_id">{methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select></Field>
              </div>
              <Field label="Description" required error={s.fieldErrors?.description}><Input name="description" placeholder="e.g. November shop rent" /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Payee"><Input name="payee" /></Field>
                <Field label="Reference / receipt no."><Input name="reference" /></Field>
              </div>
              <Field label="Branch" required><Select name="branch_id" defaultValue={defaultBranch}>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
              <div className="flex justify-end gap-2 pt-1"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={pending}>Record expense</Button></div>
            </>
          )}
        </ActionForm>
      </Modal>
    </>
  );
}

export function VoidExpense({ id }: { id: string }) {
  return <ConfirmAction label="Void" size="sm" variant="ghost" title="Void expense?" description="A reversing journal entry is posted. The original stays in the record." reason={{ label: "Reason", required: true }} confirmVariant="danger" action={(r) => voidExpense(id, r)} />;
}
