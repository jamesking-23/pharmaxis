"use client";
import { useState } from "react";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { saveRequirement } from "../actions";

export function RequirementButton({ initial }: { initial?: { id: string; code: string; title: string; description: string; classification: string; source_reference: string | null } }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size={initial ? "sm" : "md"} variant={initial ? "ghost" : "primary"} onClick={() => setOpen(true)}>{initial ? "Edit" : "Add requirement"}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={initial ? "Edit requirement" : "Add requirement"} size="lg">
        <ActionForm action={saveRequirement.bind(null, initial?.id ?? null)} onSuccess={() => setOpen(false)} className="space-y-3">
          {(_, pending) => (
            <>
              <div className="grid grid-cols-3 gap-3">
                <Field label="Code" required><Input name="code" defaultValue={initial?.code} /></Field>
                <Field label="Title" required className="col-span-2"><Input name="title" defaultValue={initial?.title} /></Field>
              </div>
              <Field label="Description" required><Textarea name="description" rows={3} defaultValue={initial?.description} /></Field>
              <Field label="Classification" required><Select name="classification" defaultValue={initial?.classification ?? "awaiting_verification"}>
                <option value="awaiting_verification">Awaiting verification</option><option value="business_policy">Business policy</option><option value="recommended_practice">Recommended practice</option><option value="confirmed_legal">Confirmed legal requirement</option>
              </Select></Field>
              <Field label="Authoritative source" hint="Required for confirmed legal requirements (act, regulation, section, date)"><Input name="source_reference" defaultValue={initial?.source_reference ?? ""} /></Field>
              <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={pending}>Save</Button></div>
            </>
          )}
        </ActionForm>
      </Modal>
    </>
  );
}
