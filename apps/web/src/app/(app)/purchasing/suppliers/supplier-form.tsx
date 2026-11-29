"use client";
import { ActionForm } from "@/components/ui/action-form";
import { Button, LinkButton } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/field";
import type { ActionState } from "@/lib/action-state";

type S = { name?: string; contact_person?: string | null; phone?: string | null; email?: string | null; address?: string | null; tax_identification_number?: string | null; license_number?: string | null; payment_terms_days?: number; notes?: string | null };

export function SupplierForm({ action, initial, cancelHref }: { action: (p: ActionState, f: FormData) => Promise<ActionState>; initial?: S; cancelHref: string }) {
  const v = initial ?? {};
  return (
    <ActionForm action={action}>
      {(s, pending) => (
        <Card>
          <CardBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Supplier name" required error={s.fieldErrors?.name} className="sm:col-span-2"><Input name="name" defaultValue={v.name} autoFocus={!initial} invalid={!!s.fieldErrors?.name} /></Field>
            <Field label="Contact person"><Input name="contact_person" defaultValue={v.contact_person ?? ""} /></Field>
            <Field label="Phone"><Input name="phone" type="tel" defaultValue={v.phone ?? ""} /></Field>
            <Field label="Email" error={s.fieldErrors?.email}><Input name="email" type="email" defaultValue={v.email ?? ""} /></Field>
            <Field label="Payment terms (days)" error={s.fieldErrors?.payment_terms_days} hint="Used to compute invoice due dates"><Input name="payment_terms_days" type="number" min={0} max={365} defaultValue={v.payment_terms_days ?? 30} /></Field>
            <Field label="TIN"><Input name="tax_identification_number" defaultValue={v.tax_identification_number ?? ""} /></Field>
            <Field label="Licence number"><Input name="license_number" defaultValue={v.license_number ?? ""} /></Field>
            <Field label="Address" className="sm:col-span-2"><Input name="address" defaultValue={v.address ?? ""} /></Field>
            <Field label="Notes" className="sm:col-span-2"><Textarea name="notes" rows={2} defaultValue={v.notes ?? ""} /></Field>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <LinkButton href={cancelHref}>Cancel</LinkButton>
              <Button type="submit" loading={pending}>{initial ? "Save changes" : "Create supplier"}</Button>
            </div>
          </CardBody>
        </Card>
      )}
    </ActionForm>
  );
}
