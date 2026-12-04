"use client";
import { DateInput } from "@/components/ui/date-input";
import { useState } from "react";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { addInspection } from "../actions";

export function InspectionButton({ branches, defaultBranch, today }: { branches: { id: string; name: string }[]; defaultBranch: string; today: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Record inspection</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Record inspection" size="lg">
        <ActionForm action={addInspection} onSuccess={() => setOpen(false)} className="grid gap-3 sm:grid-cols-2">
          {(_, pending) => (
            <>
              <Field label="Branch" required><Select name="branch_id" defaultValue={defaultBranch}>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
              <Field label="Date" required><DateInput name="inspection_date" defaultValue={today} max={today} /></Field>
              <Field label="Authority" required><Input name="authority" placeholder="e.g. National Drug Authority" /></Field>
              <Field label="Type"><Select name="inspection_type"><option value="routine">Routine</option><option value="follow_up">Follow-up</option><option value="complaint">Complaint</option><option value="internal">Internal audit</option></Select></Field>
              <Field label="Inspector(s)"><Input name="inspector_names" /></Field>
              <Field label="Outcome" required><Select name="outcome"><option value="compliant">Compliant</option><option value="minor_findings">Minor findings</option><option value="major_findings">Major findings</option><option value="pending">Pending report</option></Select></Field>
              <Field label="Findings" className="sm:col-span-2"><Textarea name="findings" rows={3} /></Field>
              <Field label="Corrective actions" className="sm:col-span-2"><Textarea name="corrective_actions" rows={2} /></Field>
              <Field label="Follow-up date"><DateInput name="follow_up_date" /></Field>
              <div className="flex items-end justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={pending}>Save</Button></div>
            </>
          )}
        </ActionForm>
      </Modal>
    </>
  );
}
