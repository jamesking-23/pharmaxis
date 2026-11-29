"use client";
import { useState } from "react";
import { Tags } from "lucide-react";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { createCategory } from "../actions";

export function CategoryQuickAdd() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" icon={<Tags className="size-4" />} onClick={() => setOpen(true)}>Add category</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="New product category" size="sm">
        <ActionForm action={createCategory} onSuccess={() => setOpen(false)} className="space-y-4">
          {(_, pending) => (
            <>
              <Field label="Category name" htmlFor="cat-name" required>
                <Input id="cat-name" name="name" placeholder="e.g. Antibiotics" autoFocus />
              </Field>
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
                <Button type="submit" loading={pending}>Add category</Button>
              </div>
            </>
          )}
        </ActionForm>
      </Modal>
    </>
  );
}
