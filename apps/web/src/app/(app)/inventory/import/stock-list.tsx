"use client";
import { fmtDate } from "@/lib/format";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, FileUp } from "lucide-react";
import { packBreakdown, parseStockList, STOCK_TEMPLATE_CSV } from "@pharmaxis/core";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { importStockList } from "../actions";
import { AutoInfo } from "@/components/ui/info-tip";
import { CSV_ACCEPT, csvFileProblem } from "./csv-file";

/** The recommended import: one sheet with products, pack sizes and stock on hand. */
export function StockListImport({ branches, defaultBranch }: { branches: { id: string; name: string }[]; defaultBranch: string }) {
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("");
  const [branch, setBranch] = useState(defaultBranch);
  const [result, setResult] = useState<{ message: string; errors?: string[]; ok: boolean } | null>(null);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const parsed = useMemo(() => (csv ? parseStockList(csv) : null), [csv]);
  const template = () => {
    const url = URL.createObjectURL(new Blob([STOCK_TEMPLATE_CSV], { type: "text/csv;charset=utf-8" }));
    Object.assign(document.createElement("a"), { href: url, download: "pharmaxis-stock-list.csv" }).click();
    URL.revokeObjectURL(url);
  };
  return (
    <Card>
      <CardHeader title="Stock list (recommended)" description="One row per medicine: name, how it is packed, prices and what you have on the shelf. Count in boxes, strips or single units — PharmAxis converts it." />
      <CardBody className="space-y-4">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-2">
          <li><button type="button" onClick={template} className="font-medium text-brand-700 underline">Download the stock list template</button> and open it in Excel or Google Sheets.</li>
          <li>Fill one row per product. Only <b>Product name</b> and <b>Price per unit</b> are required. For tablets, fill <b>Per strip</b> and <b>Strips per box</b>; for stock, fill <b>Quantity</b>, <b>Quantity in</b> (box, strip or tablet), <b>Batch</b> and <b>Expiry</b>.</li>
          <li>Save as CSV (File → Download → CSV) and choose it below. You will see a preview before anything is saved.</li>
        </ol>
        <div className="flex flex-wrap items-end gap-3">
          <span className="inline-flex items-start">
            <label htmlFor="stock-list-file" className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line-strong px-3 py-2 text-sm font-medium hover:bg-cloud">
              <FileUp className="size-4" /> {fileName || "Choose CSV file"}
            </label>
            <AutoInfo label="CSV file" />
            <input id="stock-list-file" data-testid="import-file" type="file" accept={CSV_ACCEPT} className="sr-only" onChange={async (e) => {
              const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
              const bad = csvFileProblem(f); if (bad) { toast.error(bad); return; }
              setFileName(f.name); setCsv(await f.text()); setResult(null);
            }} />
          </span>
          {branches.length > 1 && <Field label="Stock is at"><Select value={branch} onChange={(e) => setBranch(e.target.value)}>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>}
          <Button variant="secondary" icon={<Download className="size-4" />} onClick={template}>Template</Button>
        </div>
        {parsed && parsed.errors.length > 0 && (
          <Notice tone="danger" title={`${parsed.errors.length} row(s) need fixing`}>
            <ul className="list-disc pl-5">{parsed.errors.slice(0, 30).map((e) => <li key={e}>{e}</li>)}</ul>
          </Notice>
        )}
        {parsed && parsed.unknownColumns.length > 0 && <p className="text-xs text-muted">Ignored columns: {parsed.unknownColumns.join(", ")}</p>}
        {parsed && parsed.rows.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full text-sm">
              <thead><tr className="bg-cloud text-left text-2xs uppercase tracking-wide text-muted"><th className="px-3 py-2">Product</th><th className="px-3 py-2">Sold as</th><th className="px-3 py-2">Packs</th><th className="px-3 py-2 text-right">Price</th><th className="px-3 py-2">Stock</th></tr></thead>
              <tbody>{parsed.rows.slice(0, 50).map((r) => (
                <tr key={r.line} className="border-t border-line">
                  <td className="px-3 py-2 font-medium">{r.name}{r.strength ? ` ${r.strength}` : ""}</td>
                  <td className="px-3 py-2">{r.base_unit}</td>
                  <td className="px-3 py-2 text-muted">{r.units.map((u) => `${u.name} = ${u.factor}`).join(", ") || "—"}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.selling_price.toLocaleString()}</td>
                  <td className="px-3 py-2">{r.stock ? `${r.stock.entered} → ${packBreakdown(r.stock.qty_base, r.units, r.base_unit)} · ${r.stock.batch_number}${r.stock.expiry_date ? ` · exp ${fmtDate(r.stock.expiry_date)}` : ""}` : "—"}</td>
                </tr>
              ))}</tbody>
            </table>
            {parsed.rows.length > 50 && <p className="px-3 py-2 text-xs text-muted">…and {parsed.rows.length - 50} more rows.</p>}
          </div>
        )}
        {result && <Notice tone={result.ok ? "success" : "danger"} title={result.message}>{result.errors?.length ? <ul className="list-disc pl-5">{result.errors.map((e) => <li key={e}>{e}</li>)}</ul> : null}</Notice>}
        <Button loading={pending} disabled={!parsed || parsed.rows.length === 0 || parsed.errors.length > 0}
          onClick={() => start(async () => { const r = await importStockList(branch, csv); setResult({ ok: r.ok, message: r.message ?? "", errors: r.errors }); if (r.ok) { toast.success(r.message ?? "Imported"); router.refresh(); } })}>
          Import {parsed?.rows.length ?? 0} product(s)
        </Button>
      </CardBody>
    </Card>
  );
}
