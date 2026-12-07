/**
 * File-picker filter for CSV imports. Phones label CSV files with several MIME types
 * (text/csv, text/comma-separated-values, application/vnd.ms-excel, text/plain), and
 * a filter with only ".csv,text/csv" can leave the Android picker showing no files.
 */
export const CSV_ACCEPT = ".csv,text/csv,text/comma-separated-values,application/csv,application/vnd.ms-excel,text/plain";

/** A friendly message when the chosen file is not a CSV (e.g. an Excel workbook). */
export function csvFileProblem(f: File): string | null {
  const n = f.name.toLowerCase();
  if (/\.(xlsx|xlsm|xls|ods|numbers)$/.test(n)) return "That is a spreadsheet file, not CSV. In Excel or Google Sheets choose File → Save as / Download → CSV, then pick the .csv file.";
  if (n.endsWith(".pdf")) return "PDF files can't be imported. Save your list as CSV from Excel or Google Sheets.";
  return null;
}
