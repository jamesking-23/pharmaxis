"use client";
import { clearSavedPages } from "@/components/sw-register";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Pencil, Plus, Settings } from "lucide-react";
import { ActionForm } from "@/components/ui/action-form";
import { Field, Input, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { selectOrganisation } from "../shell-actions";
import { leaveOrganisation, savePharmacy } from "./actions";

export interface PharmacyRow {
  id: string;
  name: string;
  isOwner: boolean;
  owners: number;
  roles: string[];
  canEdit: boolean;
  details: PharmacyDetails | null;
}

export interface PharmacyDetails {
  name: string; legal_name: string | null; registration_number: string | null; tax_identification_number: string | null;
  phone: string | null; email: string | null; address: string | null; timezone: string; currency_code: string;
}

const TIMEZONES = ["Africa/Kampala", "Africa/Nairobi", "Africa/Dar_es_Salaam", "Africa/Kigali", "UTC"];

function EditPharmacy({ id, d, current }: { id: string; d: PharmacyDetails; current: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="secondary" icon={<Pencil className="size-3.5" />} onClick={() => setOpen(true)}>Edit</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Edit ${d.name}`} description="Rename the pharmacy or update the details printed on receipts and reports." size="lg">
        <ActionForm action={savePharmacy.bind(null, id)} onSuccess={() => setOpen(false)} className="space-y-3">
          {(_, pending) => (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Pharmacy name" required><Input name="name" defaultValue={d.name} maxLength={160} aria-label="Pharmacy name" /></Field>
                <Field label="Legal name"><Input name="legal_name" defaultValue={d.legal_name ?? ""} /></Field>
                <Field label="Registration number"><Input name="registration_number" defaultValue={d.registration_number ?? ""} /></Field>
                <Field label="TIN"><Input name="tax_identification_number" defaultValue={d.tax_identification_number ?? ""} /></Field>
                <Field label="Phone"><Input name="phone" defaultValue={d.phone ?? ""} /></Field>
                <Field label="Pharmacy email"><Input name="email" type="email" defaultValue={d.email ?? ""} /></Field>
                <Field label="Address" className="sm:col-span-2"><Input name="address" defaultValue={d.address ?? ""} /></Field>
                <Field label="Time zone"><Select name="timezone" defaultValue={d.timezone}>{TIMEZONES.map((z) => <option key={z} value={z}>{z}</option>)}</Select></Field>
                <Field label="Currency" hint="Fixed when the pharmacy was created."><Input value={d.currency_code} disabled readOnly /></Field>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                {current ? <Link href="/settings" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline"><Settings className="size-4" />More settings: receipts, payments, taxes, hours</Link> : <span />}
                <div className="flex gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={pending}>Save</Button></div>
              </div>
            </>
          )}
        </ActionForm>
      </Modal>
    </>
  );
}

export function Pharmacies({ rows, activeId, canCreate }: { rows: PharmacyRow[]; activeId: string; canCreate: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Card id="pharmacies">
      <CardHeader
        title="Your pharmacies"
        description="One account can own or work in several independent pharmacies. Each has its own staff, stock, sales and settings."
        actions={
          canCreate && (
            <Link href="/onboarding?new=1">
              <Button variant="secondary" size="sm" icon={<Plus className="size-4" />}>Create another pharmacy</Button>
            </Link>
          )
        }
      />
      <ul className="divide-y divide-line">
        {rows.map((r) => {
          const lastOwner = r.isOwner && r.owners <= 1;
          return (
            <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 font-medium">
                  <span className="truncate">{r.name}</span>
                  {r.id === activeId && <Badge tone="success">Current</Badge>}
                </p>
                <p className="text-xs text-muted">{r.isOwner ? (r.owners > 1 ? `Owner (one of ${r.owners})` : "Owner") : r.roles.join(", ") || "Member"}</p>
                {r.details && (r.details.address || r.details.phone || r.details.email) && (
                  <p className="mt-0.5 truncate text-xs text-muted">{[r.details.address, r.details.phone, r.details.email].filter(Boolean).join(" · ")}</p>
                )}
              </div>
              {r.canEdit && r.details && <EditPharmacy id={r.id} d={r.details} current={r.id === activeId} />}
              {r.id !== activeId && (
                <Button size="sm" variant="secondary" loading={pending} onClick={() => start(() => { clearSavedPages(); return selectOrganisation(r.id); })}>Switch</Button>
              )}
              <ConfirmAction
                label="Leave"
                size="sm"
                variant="ghost"
                confirmVariant="danger"
                title={`Leave ${r.name}?`}
                description={
                  lastOwner
                    ? "You are the only owner, so you can't leave yet. Make another member an owner first (Staff → choose a member → Transfer ownership or Make co-owner)."
                    : "You will immediately lose access to this pharmacy. Your past sales and records stay in its history. An administrator can invite you again later."
                }
                confirmLabel="Leave pharmacy"
                action={() => leaveOrganisation(r.id)}
              />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
