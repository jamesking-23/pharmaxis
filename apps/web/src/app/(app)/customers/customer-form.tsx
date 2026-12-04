"use client";
import { DateInput } from "@/components/ui/date-input";
import { ActionForm } from "@/components/ui/action-form";
import { Button, LinkButton } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/field";
import type { ActionState } from "@/lib/action-state";

type C = { full_name?: string; phone?: string | null; email?: string | null; date_of_birth?: string | null; sex?: string | null; address?: string | null; allergies?: string | null; notes?: string | null; allow_credit?: boolean; credit_limit?: number };

export function CustomerForm({ action, initial, cancelHref, canClinical, canCredit }: { action: (p: ActionState, f: FormData) => Promise<ActionState>; initial?: C; cancelHref: string; canClinical: boolean; canCredit: boolean }) {
  const v = initial ?? {};
  return (
    <ActionForm action={action}>
      {(s, pending) => (
        <Card>
          <CardBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" required error={s.fieldErrors?.full_name} className="sm:col-span-2"><Input name="full_name" defaultValue={v.full_name} autoFocus={!initial} invalid={!!s.fieldErrors?.full_name} /></Field>
            <Field label="Phone"><Input name="phone" type="tel" defaultValue={v.phone ?? ""} /></Field>
            <Field label="Email" error={s.fieldErrors?.email}><Input name="email" type="email" defaultValue={v.email ?? ""} /></Field>
            <Field label="Date of birth"><DateInput name="date_of_birth" defaultValue={v.date_of_birth ?? ""} /></Field>
            <Field label="Sex"><Select name="sex" defaultValue={v.sex ?? ""}><option value="">—</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option><option value="unspecified">Prefer not to say</option></Select></Field>
            <Field label="Address" className="sm:col-span-2"><Input name="address" defaultValue={v.address ?? ""} /></Field>
            {canClinical && <Field label="Known allergies" className="sm:col-span-2" hint="Visible to staff with patient access"><Textarea name="allergies" rows={2} defaultValue={v.allergies ?? ""} /></Field>}
            <Field label="Notes" className="sm:col-span-2"><Textarea name="notes" rows={2} defaultValue={v.notes ?? ""} /></Field>
            {canCredit && (
              <>
                <div className="flex items-end pb-2"><Checkbox name="allow_credit" defaultChecked={v.allow_credit} label="Allow credit purchases" hint="Requires credit sales enabled in Settings" /></div>
                <Field label="Credit limit"><Input name="credit_limit" type="number" min={0} step="any" defaultValue={v.credit_limit ?? 0} /></Field>
              </>
            )}
            <div className="flex justify-end gap-2 sm:col-span-2">
              <LinkButton href={cancelHref}>Cancel</LinkButton>
              <Button type="submit" loading={pending}>{initial ? "Save changes" : "Create customer"}</Button>
            </div>
          </CardBody>
        </Card>
      )}
    </ActionForm>
  );
}
