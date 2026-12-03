"use client";
import { useTransition } from "react";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { createOrganisation, finishOnboarding } from "./actions";
import { selectOrganisation } from "../(app)/shell-actions";

export function CreateOrganisationForm() {
  return (
    <ActionForm action={createOrganisation} className="card mt-6 space-y-4 p-5">
      {(s, pending) => (
        <>
          <Field label="Pharmacy (business) name" htmlFor="name" required error={s.fieldErrors?.name}>
            <Input id="name" name="name" placeholder="e.g. Mulago Community Pharmacy" autoFocus invalid={!!s.fieldErrors?.name} />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="First branch name" htmlFor="branchName" required error={s.fieldErrors?.branchName} className="col-span-2">
              <Input id="branchName" name="branchName" defaultValue="Main Branch" invalid={!!s.fieldErrors?.branchName} />
            </Field>
            <Field label="Branch code" htmlFor="branchCode" required error={s.fieldErrors?.branchCode} hint="Used on receipts">
              <Input id="branchCode" name="branchCode" defaultValue="MAIN" className="uppercase" invalid={!!s.fieldErrors?.branchCode} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Phone" htmlFor="phone" error={s.fieldErrors?.phone}>
              <Input id="phone" name="phone" type="tel" placeholder="+256 …" />
            </Field>
            <Field label="Email" htmlFor="email" error={s.fieldErrors?.email}>
              <Input id="email" name="email" type="email" />
            </Field>
          </div>
          <Field label="Address" htmlFor="address">
            <Input id="address" name="address" placeholder="Plot, street, town" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Currency" htmlFor="currency" hint="UGX by default">
              <Select id="currency" name="currency" defaultValue="UGX">
                <option value="UGX">UGX — Ugandan shilling</option>
                <option value="KES">KES — Kenyan shilling</option>
                <option value="TZS">TZS — Tanzanian shilling</option>
                <option value="RWF">RWF — Rwandan franc</option>
                <option value="USD">USD — US dollar</option>
              </Select>
            </Field>
            <Field label="Time zone" htmlFor="timezone">
              <Select id="timezone" name="timezone" defaultValue="Africa/Kampala">
                <option value="Africa/Kampala">Africa/Kampala (EAT)</option>
                <option value="Africa/Nairobi">Africa/Nairobi (EAT)</option>
                <option value="Africa/Dar_es_Salaam">Africa/Dar es Salaam (EAT)</option>
                <option value="Africa/Kigali">Africa/Kigali (CAT)</option>
                <option value="UTC">UTC</option>
              </Select>
            </Field>
          </div>
          <fieldset className="space-y-2 rounded-lg border border-line p-3">
            <legend className="px-1 text-xs font-medium text-muted">WhatsApp stock bot (optional)</legend>
            <Field label="WhatsApp number" htmlFor="whatsapp" hint="Get low-stock, expiry and sales reports on WhatsApp by tapping a menu.">
              <Input id="whatsapp" name="whatsapp" type="tel" inputMode="tel" placeholder="0772 123456" />
            </Field>
            <Checkbox name="whatsapp_opt_in" label="The owner of this number agrees to receive PharmAxis messages on WhatsApp." />
          </fieldset>
          <Button type="submit" size="lg" className="w-full" loading={pending}>
            Create organisation
          </Button>
        </>
      )}
    </ActionForm>
  );
}

export function FinishButton() {
  const [pending, start] = useTransition();
  return (
    <Button size="lg" loading={pending} onClick={() => start(async () => void (await finishOnboarding()))}>
      Finish setup and go to dashboard
    </Button>
  );
}

/** Lets users with several pharmacies leave a half-finished setup and return to another pharmacy. */
export function OtherPharmacies({ orgs }: { orgs: { id: string; name: string }[] }) {
  const [pending, start] = useTransition();
  if (orgs.length === 0) return null;
  return (
    <nav aria-label="Your other pharmacies" className="ml-auto flex items-center gap-1 text-sm">
      <span className="hidden text-muted sm:inline">Switch to</span>
      {orgs.map((o) => (
        <button key={o.id} type="button" disabled={pending} onClick={() => start(() => selectOrganisation(o.id))} className="rounded-md px-2 py-1 font-medium text-brand-700 hover:bg-brand-50 disabled:opacity-50">
          {o.name}
        </button>
      ))}
    </nav>
  );
}
