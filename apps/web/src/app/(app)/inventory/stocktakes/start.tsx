"use client";
import { useState } from "react";
import { ClipboardList } from "lucide-react";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { startStocktake } from "../actions";

export function StartStocktake({ branches, defaultBranch, categories }: { branches: { id: string; name: string }[]; defaultBranch: string; categories: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button icon={<ClipboardList className="size-4" />} onClick={() => setOpen(true)}>Start stocktake</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Start a stocktake" description="Expected quantities are captured now. Record sales normally while counting." size="sm">
        <ActionForm action={startStocktake} className="space-y-3">
          {(_, pending) => (
            <>
              <Field label="Branch" required><Select name="branch_id" defaultValue={defaultBranch}>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
              <Field label="Title" required><Input name="title" defaultValue={`Stocktake ${new Date().toLocaleDateString("en-GB", { month: "short", year: "numeric" })}`} /></Field>
              <Field label="Scope"><Select name="category_id" defaultValue=""><option value="">All products</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name} only</option>)}</Select></Field>
              <div className="flex justify-end gap-2 pt-1"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={pending}>Start</Button></div>
            </>
          )}
        </ActionForm>
      </Modal>
    </>
  );
}
