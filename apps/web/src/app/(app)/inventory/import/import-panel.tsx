"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, FileUp } from "lucide-react";
import { parseCsvObjects } from "@pharmaxis/core";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { importOpeningStock, importProducts } from "../actions";
import { AutoInfo } from "@/components/ui/info-tip";
import { CSV_ACCEPT, csvFileProblem } from "./csv-file";

const TEMPLATES = {
  products: {
    file: "pharmaxis-products-template.csv",
    columns: "sku,name,generic_name,category,strength,dosage_form,base_unit,selling_price,purchase_price,reorder_level,barcode,prescription_class,kind",
    sample: "PCM500,Paracetamol 500mg tablets,Paracetamol,Analgesics,500mg,Tablet,tablet,200,120,100,6001234567890,none,medicine",
    help: "Required: sku, name, category, selling_price. New category names are created automatically. prescription_class: none | pharmacy_only | prescription_only | controlled. kind: medicine | medical_device | supplement | cosmetic | consumable | other. Existing products with the same sku are updated.",
  },
  stock: {
    file: "pharmaxis-opening-stock-template.csv",
    columns: "sku,batch_number,expiry_date,quantity,unit_cost",
    sample: "PCM500,BT2026A,2027-06-30,500,120",
    help: "One row per batch. quantity is in base units; unit_cost is the cost per base unit; expiry_date is YYYY-MM-DD. All rows are posted together as one opening-balance transaction or not at all.",
  },
};

export function ImportPanel({ kind, branches, defaultBranch }: { kind: "products" | "stock"; branches: { id: string; name: string }[]; defaultBranch: string }) {
  const tpl = TEMPLATES[kind];
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("");
  const [branch, setBranch] = useState(defaultBranch);
  const [errors, setErrors] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const rows = csv ? parseCsvObjects(csv) : [];

  const download = () => {
    const blob = new Blob([`${tpl.columns}\n${tpl.sample}\n`], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = tpl.file;
    a.click();
  };
  const submit = () =>
    start(async () => {
      setErrors([]);
      const res = kind === "products" ? await importProducts(csv) : await importOpeningStock(branch, csv);
      if (res.ok) {
        toast.success(res.message ?? "Imported");
        setCsv("");
        setFileName("");
        router.push(kind === "products" ? "/inventory/import?tab=stock" : "/inventory");
      } else {
        toast.error(res.message ?? "Import failed");
        setErrors(res.errors ?? []);
      }
    });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title={kind === "products" ? "Import products" : "Import opening stock"} description={tpl.help} actions={<Button variant="secondary" size="sm" icon={<Download className="size-3.5" />} onClick={download}>Template</Button>} />
        <CardBody className="space-y-4">
          {kind === "stock" && (
            <Field label="Branch receiving this stock" required>
              <Select value={branch} onChange={(e) => setBranch(e.target.value)} className="max-w-xs">
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </Field>
          )}
          <div className="relative">
            <label htmlFor={`import-file-${kind}`} className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-line-strong bg-cloud/50 px-6 py-8 text-center hover:border-brand-600">
              <FileUp className="mb-2 size-6 text-brand-600" />
              <span className="text-sm font-medium">{fileName || "Choose a CSV file"}</span>
              <span className="mt-1 text-xs text-muted">Save your spreadsheet as “CSV UTF-8”. Max 5,000 rows.</span>
            </label>
            <span className="absolute right-3 top-3"><AutoInfo label="CSV file" /></span>
            <input
              id={`import-file-${kind}`}
              data-testid="import-file"
              type="file"
              accept={CSV_ACCEPT}
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                const bad = csvFileProblem(f);
                if (bad) return toast.error(bad);
                if (f.size > 2_000_000) return toast.error("File too large", "Split it into files under 2 MB.");
                setFileName(f.name);
                setErrors([]);
                setCsv(await f.text());
              }}
            />
          </div>
          {rows.length > 0 && (
            <div>
              <p className="mb-2 text-sm"><span className="font-semibold">{rows.length}</span> rows found. Preview of the first 5:</p>
              <div className="overflow-x-auto rounded-md border border-line">
                <table className="table-base text-xs">
                  <thead><tr>{Object.keys(rows[0]!).map((k) => <th key={k}>{k}</th>)}</tr></thead>
                  <tbody>{rows.slice(0, 5).map((r, i) => <tr key={i}>{Object.values(r).map((v, j) => <td key={j}>{v}</td>)}</tr>)}</tbody>
                </table>
              </div>
            </div>
          )}
          {errors.length > 0 && (
            <Notice tone="danger" title="Fix these rows and upload again">
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
            </Notice>
          )}
          <div className="flex justify-end">
            <Button onClick={submit} loading={pending} disabled={!rows.length || (kind === "stock" && !branch)}>
              Import {rows.length ? rows.length : ""} rows
            </Button>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
