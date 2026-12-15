"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/field";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Notice } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { addTaxRate, saveBusiness, saveOperations, setTaxRateStatus, updatePaymentMethod } from "./actions";
import { AutoInfo } from "@/components/ui/info-tip";

export function BusinessForm({ org }: { org: { name: string; legal_name: string | null; registration_number: string | null; tax_identification_number: string | null; phone: string | null; email: string | null; address: string | null; timezone: string } }) {
  return (
    <Card>
      <CardHeader title="Business details" description="Shown on receipts and reports." />
      <ActionForm action={saveBusiness}>
        {(_, pending) => (
          <CardBody className="grid gap-3 sm:grid-cols-2">
            <Field label="Trading name" required><Input name="name" defaultValue={org.name} /></Field>
            <Field label="Legal name"><Input name="legal_name" defaultValue={org.legal_name ?? ""} /></Field>
            <Field label="Registration number"><Input name="registration_number" defaultValue={org.registration_number ?? ""} /></Field>
            <Field label="TIN"><Input name="tax_identification_number" defaultValue={org.tax_identification_number ?? ""} /></Field>
            <Field label="Phone"><Input name="phone" defaultValue={org.phone ?? ""} /></Field>
            <Field label="Email"><Input name="email" type="email" defaultValue={org.email ?? ""} /></Field>
            <Field label="Address"><Input name="address" defaultValue={org.address ?? ""} /></Field>
            <Field label="Time zone"><Select name="timezone" defaultValue={org.timezone}>{["Africa/Kampala", "Africa/Nairobi", "Africa/Dar_es_Salaam", "Africa/Kigali", "UTC"].map((z) => <option key={z} value={z}>{z}</option>)}</Select></Field>
            <div className="flex justify-end sm:col-span-2"><Button type="submit" loading={pending}>Save details</Button></div>
          </CardBody>
        )}
      </ActionForm>
    </Card>
  );
}

type S = { expiry_alert_days: number; expiry_critical_days: number; min_days_to_expiry_for_sale: number; max_discount_pct: number; enforce_prescription_link: boolean; require_adjustment_approval: boolean; allow_self_approval: boolean; allow_credit_sales: boolean; low_stock_alerts: boolean; receipt_header: string | null; receipt_footer: string; receipt_slogan?: string | null };
export function OperationsForm({ s }: { s: S }) {
  return (
    <Card>
      <CardHeader title="Operational policies" description="Business rules enforced by the server for every user and device." />
      <ActionForm action={saveOperations}>
        {(_, pending) => (
          <CardBody className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-4">
              <Field label="Expiry alert window (days)"><Input name="expiry_alert_days" type="number" min={0} max={730} defaultValue={s.expiry_alert_days} /></Field>
              <Field label="Critical window (days)"><Input name="expiry_critical_days" type="number" min={0} max={365} defaultValue={s.expiry_critical_days} /></Field>
              <Field label="Minimum shelf life to sell (days)" hint="0 = sell until the day before expiry"><Input name="min_days_to_expiry_for_sale" type="number" min={0} max={365} defaultValue={s.min_days_to_expiry_for_sale} /></Field>
              <Field label="Maximum discount (%)"><Input name="max_discount_pct" type="number" min={0} max={100} step="0.5" defaultValue={s.max_discount_pct} /></Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Checkbox name="enforce_prescription_link" defaultChecked={s.enforce_prescription_link} label="Require a verified prescription for prescription-only and controlled products" hint="Recommended. Product classifications must be confirmed against current NDA rules." />
              <Checkbox name="require_adjustment_approval" defaultChecked={s.require_adjustment_approval} label="Stock adjustments require approval" />
              <Checkbox name="allow_self_approval" defaultChecked={s.allow_self_approval} label="Allow users to approve their own requests" hint="Not recommended: weakens segregation of duties" />
              <Checkbox name="allow_credit_sales" defaultChecked={s.allow_credit_sales} label="Allow credit sales to approved customers" />
              <Checkbox name="low_stock_alerts" defaultChecked={s.low_stock_alerts} label="Show low-stock alerts" />
            </div>
            <Field label="Slogan / motto" hint="Printed under your pharmacy name on every receipt, e.g. “Your health, our priority”. Up to 120 characters.">
              <Input name="receipt_slogan" maxLength={120} defaultValue={s.receipt_slogan ?? ""} placeholder="Your health, our priority" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Receipt header" hint="e.g. licence number, TIN, phone"><Textarea name="receipt_header" rows={2} defaultValue={s.receipt_header ?? ""} /></Field>
              <Field label="Receipt footer"><Textarea name="receipt_footer" rows={2} defaultValue={s.receipt_footer} /></Field>
            </div>
            <div className="flex justify-end"><Button type="submit" loading={pending}>Save policies</Button></div>
          </CardBody>
        )}
      </ActionForm>
    </Card>
  );
}

export function PaymentMethods({ methods, creditEnabled }: { methods: { id: string; code: string; name: string; kind: string; requires_reference: boolean; status: string; provider_integration: string | null }[]; creditEnabled: boolean }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const run = (fn: () => Promise<{ ok: boolean; message?: string }>) => start(async () => { const r = await fn(); if (r.ok) { toast.success(r.message!); router.refresh(); } else toast.error(r.message!); });
  return (
    <Card>
      <CardHeader title="Payment methods" description="All methods are recorded manually by staff. No payment provider is connected, so payments are never marked as provider-verified." />
      <table className="table-base">
        <thead><tr><th>Method</th><th>Type</th><th><span className="inline-flex items-start">Reference required<AutoInfo label="Reference required" /></span></th><th>Status</th><th /></tr></thead>
        <tbody>
          {methods.map((m) => (
            <tr key={m.id}>
              <td className="font-medium">{m.name}{m.provider_integration ? <Badge tone="success" className="ml-2">Integrated</Badge> : <Badge className="ml-2">Manual</Badge>}</td>
              <td className="capitalize">{m.kind.replace("_", " ")}</td>
              <td><input type="checkbox" className="size-4 accent-brand-600" checked={m.requires_reference} disabled={pending || m.kind === "cash"} onChange={(e) => run(() => updatePaymentMethod(m.id, { requires_reference: e.target.checked }))} aria-label={`Require reference for ${m.name}`} /></td>
              <td><StatusBadge status={m.status} /></td>
              <td className="text-right">{m.kind === "credit" ? <span className="text-xs text-muted">{creditEnabled ? "Enabled via policies" : "Enable credit sales above"}</span> : m.kind !== "cash" && <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => updatePaymentMethod(m.id, { status: m.status === "active" ? "inactive" : "active" }))}>{m.status === "active" ? "Disable" : "Enable"}</Button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

export function TaxRates({ rates }: { rates: { id: string; name: string; rate_pct: number; is_inclusive: boolean; status: string }[] }) {
  const [show, setShow] = useState(false);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <Card>
      <CardHeader title="Tax rates" description="No tax is pre-configured. Confirm the VAT/EFRIS treatment of your products with URA or a tax adviser before adding rates." actions={<Button size="sm" variant="secondary" onClick={() => setShow((s) => !s)}>Add tax rate</Button>} />
      <CardBody className="space-y-3">
        <Notice tone="warning">PharmAxis does not claim tax compliance and is not integrated with EFRIS.</Notice>
        {show && (
          <ActionForm action={addTaxRate} onSuccess={() => setShow(false)} className="grid items-end gap-3 sm:grid-cols-4">
            {(_, p) => (<><Field label="Name"><Input name="name" placeholder="e.g. VAT standard" /></Field><Field label="Rate (%)"><Input name="rate_pct" type="number" min={0} max={100} step="0.01" /></Field><div className="pb-2"><Checkbox name="is_inclusive" defaultChecked label="Prices include tax" /></div><Button type="submit" loading={p}>Add</Button></>)}
          </ActionForm>
        )}
        {rates.length === 0 ? <p className="text-sm text-muted">No tax rates configured.</p> : (
          <ul className="divide-y divide-line rounded-md border border-line">
            {rates.map((r) => <li key={r.id} className="flex items-center justify-between px-3 py-2 text-sm"><span>{r.name} · {r.rate_pct}% {r.is_inclusive ? "(inclusive)" : "(exclusive)"}</span><span className="flex items-center gap-2"><StatusBadge status={r.status} /><Button size="sm" variant="ghost" disabled={pending} onClick={() => start(async () => { const x = await setTaxRateStatus(r.id, r.status !== "active"); if (x.ok) router.refresh(); else toast.error(x.message!); })}>{r.status === "active" ? "Deactivate" : "Activate"}</Button></span></li>)}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}
