"use client";
import { useState } from "react";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { addAccount } from "../actions";

export function AddAccount() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>Add account</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Add account" description="For example a new expense category. System accounts used by automatic postings cannot be changed." size="sm">
        <ActionForm action={addAccount} onSuccess={() => setOpen(false)} className="space-y-3">
          {(_, pending) => (
            <>
              <Field label="Code" required hint="3–6 digits, e.g. 6100"><Input name="code" /></Field>
              <Field label="Name" required><Input name="name" /></Field>
              <Field label="Type" required><Select name="account_type" defaultValue="expense"><option value="expense">Expense</option><option value="revenue">Revenue</option><option value="asset">Asset</option><option value="liability">Liability</option><option value="equity">Equity</option></Select></Field>
              <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={pending}>Add</Button></div>
            </>
          )}
        </ActionForm>
      </Modal>
    </>
  );
}
