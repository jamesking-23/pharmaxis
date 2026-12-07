"use client";
import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { addCategoryInline } from "../actions";

type Option = { id: string; name: string };
const NEW = "__new__";

/**
 * Required category picker. "+ New category…" opens an inline box that creates the
 * category on the spot and selects it, without leaving the form.
 */
export function CategorySelect({ id = "category_id", name = "category_id", categories, defaultValue, invalid }: {
  id?: string; name?: string; categories: Option[]; defaultValue?: string | null; invalid?: boolean;
}) {
  const [options, setOptions] = useState<Option[]>(categories);
  const [value, setValue] = useState(defaultValue ?? "");
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const create = () => start(async () => {
    setError(null);
    const r = await addCategoryInline(draft);
    if (!r.ok || !r.id) { setError(r.message ?? "Could not add the category."); return; }
    setOptions((o) => (o.some((c) => c.id === r.id) ? o : [...o, { id: r.id!, name: r.name! }].sort((a, b) => a.name.localeCompare(b.name))));
    setValue(r.id);
    setAdding(false);
    setDraft("");
  });

  return (
    <div className="space-y-2">
      <Select id={id} name={name} required value={value} aria-invalid={invalid || undefined}
        onChange={(e) => { if (e.target.value === NEW) { setAdding(true); return; } setValue(e.target.value); }}>
        <option value="" disabled>Choose a category…</option>
        {options.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        <option value={NEW}>+ New category…</option>
      </Select>
      {adding && (
        <div className="rounded-md border border-line bg-cloud/50 p-2">
          <div className="flex gap-2">
            <Input aria-label="New category name" data-testid="new-category-name" placeholder="e.g. Antibiotics" value={draft} autoFocus
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (draft.trim()) create(); } if (e.key === "Escape") setAdding(false); }} />
            <Button type="button" size="sm" icon={<Plus className="size-3.5" />} loading={pending} disabled={!draft.trim()} onClick={create}>Add</Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => { setAdding(false); setError(null); }}>Cancel</Button>
          </div>
          {error && <p className="mt-1 text-xs text-danger-700" role="alert">{error}</p>}
        </div>
      )}
    </div>
  );
}
