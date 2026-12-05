import { HELP_TEXT } from "./help-text";

/** Normalises a visible label for lookup: case, stars, colons, extra spaces and "(…)" suffixes ignored. */
export function helpKey(label: string): string {
  return label
    .toLowerCase()
    .replace(/[*:]/g, " ")
    .replace(/\s*\([^)]*\)\s*$/, "")
    .replace(/\s+·\s+.*$/, "")
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

const INDEX = new Map<string, string>();
for (const [labels, text] of HELP_TEXT) for (const l of labels.split("|")) INDEX.set(helpKey(l), text);

/** Plain-language explanation for a feature or input, by its visible label (web and Android). */
export function helpFor(label: string | null | undefined): string | undefined {
  if (!label) return undefined;
  const key = helpKey(label)
    .replace(/^purchase price per (?!strip$|box$).+$/, "default purchase price")
    .replace(/^(selling )?price per (?!strip$|box$).+$/, "selling price per base unit")
    .replace(/^(?!(selling |purchase )?price ).+ per strip$/, "base units per strip")
    .replace(/^(?!(selling |purchase )?price ).+ per box$/, "strips per box");
  return INDEX.get(key) ?? INDEX.get(helpKey(label.replace(/^(new|add|edit)\s+/i, ""))) ??
    (/^(search|find)\b/.test(key) ? "Type part of a name, code, phone or barcode to narrow the list. Results update as you type." : undefined);
}
