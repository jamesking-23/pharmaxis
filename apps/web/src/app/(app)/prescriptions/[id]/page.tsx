import { recordId } from "@/lib/query";
import { notFound } from "next/navigation";
import Link from "next/link";
import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, DescriptionList } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { Notice } from "@/components/ui/states";
import { RxActions, MapItem } from "./rx-actions";

export const metadata = { title: "Prescription" };

export default async function PrescriptionPage({ params }: { params: Promise<{ id: string }> }) {
  const id = await recordId(params);
  const ctx = await requirePermission("patients.view");
  const supabase = await getServerSupabase();
  const { data: r } = await supabase
    .from("prescriptions")
    .select("*, customers(id, full_name, phone, allergies, date_of_birth), branches(name), creator:created_by(full_name), verifier:verified_by(full_name), closer:closed_by(full_name), prescription_items(id, product_id, prescribed_text, strength, dosage_instructions, duration, qty_prescribed, qty_dispensed, products(name, base_unit))")
    .eq("id", id)
    .maybeSingle();
  if (!r) notFound();
  const { data: disp } = await supabase.from("dispensing_records").select("id, qty, batch_numbers, dispensed_at, prescription_item_id, sale_id, sales(sale_number), dispenser:dispensed_by(full_name)").eq("prescription_id", id).order("dispensed_at");
  type It = { id: string; product_id: string | null; prescribed_text: string; strength: string | null; dosage_instructions: string; duration: string | null; qty_prescribed: number; qty_dispensed: number; products: { name: string; base_unit: string } | null };
  const items = r.prescription_items as unknown as It[];
  const patient = r.customers as unknown as { id: string; full_name: string; phone: string | null; allergies: string | null; date_of_birth: string | null };
  const n = (x: unknown) => (x as { full_name?: string } | null)?.full_name ?? "—";
  const canManage = ctx.can("prescriptions.manage", r.branch_id);
  return (
    <>
      <PageHeader
        title={`Prescription ${r.prescription_number}`}
        breadcrumbs={[{ label: "Prescriptions", href: "/prescriptions" }, { label: r.prescription_number }]}
        meta={<StatusBadge status={r.status} />}
        actions={<RxActions id={id} status={r.status} canVerify={ctx.can("prescriptions.verify", r.branch_id)} canManage={canManage} allMapped={items.every((i) => i.product_id)} />}
      />
      {patient.allergies && <div className="mb-4"><Notice tone="danger" title="Allergies recorded">{patient.allergies}</Notice></div>}
      {r.status === "verified" || r.status === "partially_dispensed" ? <div className="mb-4"><Notice tone="info">Ready to dispense. At the POS, add the product and choose this prescription when prompted.</Notice></div> : null}
      <Card className="mb-4">
        <CardBody>
          <DescriptionList columns={4} items={[
            { label: "Patient", value: <Link href={`/customers/${patient.id}`} className="text-brand-700 hover:underline">{patient.full_name}</Link> },
            { label: "Date of birth", value: fmtDate(patient.date_of_birth) },
            { label: "Prescriber", value: [r.prescriber_name, r.prescriber_registration_no && `Reg. ${r.prescriber_registration_no}`].filter(Boolean).join(" · ") },
            { label: "Facility", value: [r.prescriber_facility, r.prescriber_phone].filter(Boolean).join(" · ") },
            { label: "Prescription date", value: fmtDate(r.prescription_date) },
            { label: "Received", value: `${n(r.creator)} · ${fmtDateTime(r.created_at, ctx.org.timezone)}` },
            { label: "Verified", value: r.verified_at ? `${n(r.verifier)} · ${fmtDateTime(r.verified_at, ctx.org.timezone)}` : "Not yet" },
            { label: "Closed", value: r.closed_at ? `${n(r.closer)} · ${r.close_reason ?? ""}` : "—" },
          ]} />
          {(r.notes || r.verification_notes) && <p className="mt-4 rounded-md bg-cloud p-3 text-sm">{[r.notes, r.verification_notes && `Verification: ${r.verification_notes}`].filter(Boolean).join(" — ")}</p>}
        </CardBody>
      </Card>
      <Card className="mb-4">
        <CardHeader title="Items" />
        <DataTable rows={items} rowKey={(i) => i.id} columns={[
          { key: "p", header: "Prescribed", cell: (i) => <span><span className="font-medium">{i.prescribed_text}</span>{i.strength && <span className="text-muted"> {i.strength}</span>}<span className="block text-xs text-muted">{i.dosage_instructions}{i.duration ? ` · ${i.duration}` : ""}</span></span> },
          { key: "m", header: "Product", cell: (i) => (i.product_id ? <Link href={`/inventory/products/${i.product_id}`} className="text-brand-700 hover:underline">{i.products?.name}</Link> : r.status === "received" && canManage ? <MapItem orgId={ctx.org.id} itemId={i.id} prescriptionId={id} /> : <span className="text-warning-700">Not linked</span>) },
          { key: "q", header: "Prescribed", align: "right", cell: (i) => `${i.qty_prescribed} ${i.products?.base_unit ?? ""}` },
          { key: "d", header: "Dispensed", align: "right", cell: (i) => <span className={i.qty_dispensed >= i.qty_prescribed ? "text-success-700" : ""}>{i.qty_dispensed}</span> },
        ]} />
      </Card>
      <Card>
        <CardHeader title="Dispensing record" />
        <DataTable rows={disp ?? []} rowKey={(d) => d.id} empty={<CardBody className="text-sm text-muted">Nothing dispensed yet.</CardBody>} columns={[
          { key: "w", header: "When", cell: (d) => fmtDateTime(d.dispensed_at, ctx.org.timezone) },
          { key: "i", header: "Item", cell: (d) => items.find((i) => i.id === d.prescription_item_id)?.prescribed_text },
          { key: "b", header: "Batch(es)", cell: (d) => <span className="font-mono text-xs">{d.batch_numbers}</span> },
          { key: "by", header: "Dispensed by", cell: (d) => n(d.dispenser) },
          { key: "s", header: "Sale", cell: (d) => <Link href={`/sales/${d.sale_id}`} className="text-brand-700 hover:underline">{(d.sales as unknown as { sale_number: string }).sale_number}</Link> },
          { key: "q", header: "Qty", align: "right", cell: (d) => d.qty },
        ]} />
      </Card>
    </>
  );
}
