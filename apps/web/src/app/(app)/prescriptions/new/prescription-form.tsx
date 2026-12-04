"use client";
import { DateInput } from "@/components/ui/date-input";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { ProductPicker } from "@/components/pickers";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { searchTerm } from "@/lib/query";
import { createPrescription } from "../../customers/actions";

interface Item { key: string; product_id: string | null; product_name: string | null; prescribed_text: string; strength: string; dosage_instructions: string; duration: string; qty_prescribed: number }

export function PrescriptionForm({ orgId, branches, defaultBranch, today, initialCustomer }: { orgId: string; branches: { id: string; name: string }[]; defaultBranch: string; today: string; initialCustomer: { id: string; full_name: string } | null }) {
  const [branch, setBranch] = useState(defaultBranch);
  const [customer, setCustomer] = useState(initialCustomer);
  const [cq, setCq] = useState("");
  const [cResults, setCResults] = useState<{ id: string; full_name: string; phone: string | null }[]>([]);
  const [h, setH] = useState({ prescriber_name: "", prescriber_registration_no: "", prescriber_facility: "", prescriber_phone: "", prescription_date: today, notes: "" });
  const [items, setItems] = useState<Item[]>([]);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  useEffect(() => {
    const t = searchTerm(cq);
    if (!t || customer) return;
    const id = setTimeout(async () => {
      const { data } = await getBrowserSupabase().from("customers").select("id, full_name, phone").eq("org_id", orgId).or(`full_name.ilike.%${t}%,phone.ilike.%${t}%`).limit(8);
      setCResults(data ?? []);
    }, 200);
    return () => clearTimeout(id);
  }, [cq, orgId, customer]);
  const blank = (): Item => ({ key: crypto.randomUUID(), product_id: null, product_name: null, prescribed_text: "", strength: "", dosage_instructions: "", duration: "", qty_prescribed: 1 });
  const upd = (key: string, p: Partial<Item>) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...p } : x)));
  const submit = () => start(async () => {
    const r = await createPrescription(branch, { customer_id: customer?.id, ...h, items: items.map((i) => ({ product_id: i.product_id, prescribed_text: i.prescribed_text, strength: i.strength, dosage_instructions: i.dosage_instructions, duration: i.duration, qty_prescribed: i.qty_prescribed })) });
    if (r.ok) { toast.success(r.message!); router.push(r.redirectTo!); } else toast.error(r.message!);
  });
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="Patient and prescriber" />
        <CardBody className="grid gap-4 sm:grid-cols-3">
          <Field label="Patient" required className="sm:col-span-2">
            {customer ? (
              <div className="flex items-center justify-between rounded-md border border-line-strong px-3 py-2 text-sm"><span className="font-medium">{customer.full_name}</span><button className="text-xs text-brand-700" onClick={() => setCustomer(null)}>Change</button></div>
            ) : (
              <div className="relative">
                <Input value={cq} onChange={(e) => setCq(e.target.value)} placeholder="Search existing customer by name or phone…" />
                {searchTerm(cq) && cResults.length > 0 && <ul className="absolute z-30 mt-1 w-full rounded-md border border-line bg-white shadow-pop">{cResults.map((c) => <li key={c.id}><button className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-cloud" onClick={() => { setCustomer(c); setCq(""); }}>{c.full_name}<span className="text-xs text-muted">{c.phone}</span></button></li>)}</ul>}
                <p className="mt-1 text-xs text-muted">New patient? Create them under Customers first.</p>
              </div>
            )}
          </Field>
          <Field label="Branch" required><Select value={branch} onChange={(e) => setBranch(e.target.value)}>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
          <Field label="Prescriber name" required><Input value={h.prescriber_name} onChange={(e) => setH({ ...h, prescriber_name: e.target.value })} /></Field>
          <Field label="Prescriber registration no."><Input value={h.prescriber_registration_no} onChange={(e) => setH({ ...h, prescriber_registration_no: e.target.value })} /></Field>
          <Field label="Facility"><Input value={h.prescriber_facility} onChange={(e) => setH({ ...h, prescriber_facility: e.target.value })} /></Field>
          <Field label="Prescriber phone"><Input value={h.prescriber_phone} onChange={(e) => setH({ ...h, prescriber_phone: e.target.value })} /></Field>
          <Field label="Prescription date" required><DateInput max={today} value={h.prescription_date} onChange={(e) => setH({ ...h, prescription_date: e.target.value })} /></Field>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Prescribed items" description="Quantities in the product's base unit (e.g. tablets). Link each item to a product before verification." actions={<Button size="sm" variant="secondary" icon={<Plus className="size-3.5" />} onClick={() => setItems((x) => [...x, blank()])}>Add item</Button>} />
        <div className="divide-y divide-line">
          {items.length === 0 && <p className="p-4 text-sm text-muted">Add the medicines on the prescription.</p>}
          {items.map((it) => (
            <div key={it.key} className="grid gap-3 p-4 md:grid-cols-6">
              <Field label="As written on prescription" className="md:col-span-2"><Input value={it.prescribed_text} onChange={(e) => upd(it.key, { prescribed_text: e.target.value })} placeholder="e.g. Amoxil 500mg caps" /></Field>
              <Field label="Product" className="md:col-span-2">
                {it.product_id ? <div className="flex items-center justify-between rounded-md border border-line-strong px-3 py-2 text-sm"><span className="truncate">{it.product_name}</span><button className="text-xs text-brand-700" onClick={() => upd(it.key, { product_id: null, product_name: null })}>Change</button></div>
                  : <ProductPicker orgId={orgId} placeholder="Link to product…" onPick={(p) => upd(it.key, { product_id: p.id, product_name: p.name, prescribed_text: it.prescribed_text || p.name, strength: it.strength || p.strength || "" })} />}
              </Field>
              <Field label="Quantity" required><Input type="number" min={1} value={it.qty_prescribed} onChange={(e) => upd(it.key, { qty_prescribed: Math.max(1, Math.floor(Number(e.target.value))) })} /></Field>
              <div className="flex items-end"><Button variant="ghost" onClick={() => setItems((x) => x.filter((y) => y.key !== it.key))} aria-label="Remove item"><Trash2 className="size-4" /></Button></div>
              <Field label="Dosage instructions" required className="md:col-span-3"><Input value={it.dosage_instructions} onChange={(e) => upd(it.key, { dosage_instructions: e.target.value })} placeholder="e.g. 1 capsule three times daily" /></Field>
              <Field label="Strength"><Input value={it.strength} onChange={(e) => upd(it.key, { strength: e.target.value })} /></Field>
              <Field label="Duration" className="md:col-span-2"><Input value={it.duration} onChange={(e) => upd(it.key, { duration: e.target.value })} placeholder="e.g. 7 days" /></Field>
            </div>
          ))}
        </div>
      </Card>
      <Card><CardBody><Field label="Notes"><Textarea rows={2} value={h.notes} onChange={(e) => setH({ ...h, notes: e.target.value })} /></Field></CardBody></Card>
      <div className="flex justify-end"><Button onClick={submit} loading={pending} disabled={!customer || !h.prescriber_name.trim() || items.length === 0}>Record prescription</Button></div>
    </div>
  );
}
