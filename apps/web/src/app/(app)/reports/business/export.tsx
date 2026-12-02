"use client";
import { Download, FileDown, Printer } from "lucide-react";
import { businessReportCsv, businessReportHtml, type BusinessReport } from "@pharmaxis/core";
import { Button } from "@/components/ui/button";

function download(name: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}

/** CSV (Excel/Sheets), a printable PDF layout, and browser print. */
export function ReportExport({ report }: { report: BusinessReport }) {
  const base = `pharmaxis-report-${report.from}${report.to !== report.from ? `-to-${report.to}` : ""}`;
  const pdf = () => {
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(businessReportHtml(report)); w.document.close(); w.focus();
    setTimeout(() => w.print(), 300);
  };
  return (
    <span className="no-print flex flex-wrap gap-2">
      <Button variant="secondary" icon={<Download className="size-4" />} onClick={() => download(`${base}.csv`, "text/csv;charset=utf-8", businessReportCsv(report))}>CSV</Button>
      <Button variant="secondary" icon={<FileDown className="size-4" />} onClick={pdf}>PDF</Button>
      <Button variant="secondary" icon={<Printer className="size-4" />} onClick={() => window.print()}>Print</Button>
    </span>
  );
}
