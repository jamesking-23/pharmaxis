"use client";
import { useState } from "react";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { DateInput } from "@/components/ui/date-input";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { extendTrial, grantAccess, reinstatePharmacy, saveSettings, suspendPharmacy } from "./actions";

const PERIOD_OPTIONS = [
  { value: "1m", label: "1 month" },
  { value: "2m", label: "2 months" },
  { value: "3m", label: "3 months" },
  { value: "6m", label: "6 months" },
  { value: "12m", label: "12 months" },
  { value: "custom", label: "Until a date I choose" },
  { value: "lifetime", label: "Lifetime" },
];

export function GrantAccessButton({ orgId, currency }: { orgId: string; currency: string }) {
  const [open, setOpen] = useState(false);
  const [period, setPeriod] = useState("1m");
  return (
    <>
      <Button onClick={() => setOpen(true)} data-testid="grant-access">Grant access</Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Grant access"
        description="Months are added to whatever access is left (or to today if it has ended). A custom date replaces the end date."
      >
        <ActionForm action={grantAccess.bind(null, orgId)} onSuccess={() => setOpen(false)} className="space-y-4">
          {(s, pending) => (
            <>
              <Field label="How long" htmlFor="period" error={s.fieldErrors?.period} required info={false}>
                <Select id="period" name="period" value={period} onChange={(e) => setPeriod(e.target.value)}>
                  {PERIOD_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </Field>
              {period === "custom" && (
                <Field label="Access ends on" htmlFor="until" error={s.fieldErrors?.until} required info={false}>
                  <DateInput id="until" name="until" required />
                </Field>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={`Amount received (${currency})`} htmlFor="amount" hint="0 or blank for a free grant" error={s.fieldErrors?.amount} info={false}>
                  <Input id="amount" name="amount" inputMode="decimal" placeholder="0" />
                </Field>
                <Field label="Payment reference" htmlFor="reference" hint="Mobile money or bank transaction ID" info={false}>
                  <Input id="reference" name="reference" maxLength={120} />
                </Field>
              </div>
              <Field label="Note" htmlFor="note" info={false}>
                <Textarea id="note" name="note" rows={2} maxLength={500} />
              </Field>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
                <Button type="submit" loading={pending}>Grant access</Button>
              </div>
            </>
          )}
        </ActionForm>
      </Modal>
    </>
  );
}

export function ExtendTrialButton({ orgId, current }: { orgId: string; current: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>Extend trial</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Extend trial" description="Give this pharmacy more free days. No payment is recorded.">
        <ActionForm action={extendTrial.bind(null, orgId)} onSuccess={() => setOpen(false)} className="space-y-4">
          {(s, pending) => (
            <>
              <Field label="Trial ends on" htmlFor="trial-until" error={s.fieldErrors?.until} required info={false}>
                <DateInput id="trial-until" name="until" defaultValue={current?.slice(0, 10)} required />
              </Field>
              <Field label="Note" htmlFor="trial-note" info={false}>
                <Textarea id="trial-note" name="note" rows={2} maxLength={500} />
              </Field>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
                <Button type="submit" loading={pending}>Extend trial</Button>
              </div>
            </>
          )}
        </ActionForm>
      </Modal>
    </>
  );
}

export function SuspendButton({ orgId, name }: { orgId: string; name: string }) {
  return (
    <ConfirmAction
      label="Put on hold"
      title={`Put ${name} on hold?`}
      description="The pharmacy becomes read-only at once: staff can still sign in and view or export their records, but cannot sell or change anything. Nothing is deleted."
      confirmLabel="Put on hold"
      variant="danger"
      confirmVariant="danger"
      reason={{ label: "Reason (the owner sees this)", required: true }}
      action={suspendPharmacy.bind(null, orgId)}
    />
  );
}

export function ReinstateButton({ orgId, name }: { orgId: string; name: string }) {
  return (
    <ConfirmAction
      label="Lift hold"
      title={`Lift the hold on ${name}?`}
      description="The pharmacy goes back to its trial or paid access. If that has already ended it stays read-only until you grant access."
      confirmLabel="Lift hold"
      reason={{ label: "Note (optional)" }}
      action={reinstatePharmacy.bind(null, orgId)}
    />
  );
}

export function SettingsForm({ trialDays, grace, instructions }: { trialDays: number; grace: number; instructions: string }) {
  return (
    <ActionForm action={saveSettings} className="space-y-4">
      {(s, pending) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Free trial for new pharmacies (days)" htmlFor="trial_days" error={s.fieldErrors?.trial_days} hint="Applies to pharmacies created from now on" info={false}>
              <Input id="trial_days" name="trial_days" type="number" min={1} max={365} defaultValue={trialDays} required />
            </Field>
            <Field label="Offline grace (hours)" htmlFor="offline_grace_hours" error={s.fieldErrors?.offline_grace_hours} hint="Sales made offline before access ended still sync within this window" info={false}>
              <Input id="offline_grace_hours" name="offline_grace_hours" type="number" min={0} max={336} defaultValue={grace} required />
            </Field>
          </div>
          <Field label="How to pay" htmlFor="payment_instructions" hint="Shown to pharmacy owners when their access is ending or has ended. For example the mobile money number and name, the price and who to call." info={false}>
            <Textarea id="payment_instructions" name="payment_instructions" rows={5} maxLength={1000} defaultValue={instructions} />
          </Field>
          <div className="flex justify-end">
            <Button type="submit" loading={pending}>Save settings</Button>
          </div>
        </>
      )}
    </ActionForm>
  );
}
