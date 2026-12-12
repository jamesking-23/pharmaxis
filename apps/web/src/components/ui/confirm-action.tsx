"use client";
import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button, type ButtonSize, type ButtonVariant } from "./button";
import { Modal } from "./modal";
import { Field, Textarea } from "./field";
import { useToast } from "./toast";
import type { ActionState } from "@/lib/action-state";

/**
 * Button → confirmation dialog → server action. Optionally collects a reason,
 * which is mandatory for sensitive operations (voids, rejections, recalls).
 */
export function ConfirmAction({
  label,
  title,
  description,
  confirmLabel = "Confirm",
  action,
  reason,
  variant = "secondary",
  confirmVariant = "primary",
  size = "md",
  icon,
  children,
  open: openProp,
  onOpenChange,
}: {
  label: ReactNode;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  action: (reason: string) => Promise<ActionState>;
  reason?: { label: string; required?: boolean; placeholder?: string };
  variant?: ButtonVariant;
  confirmVariant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  children?: ReactNode;
  /** Controlled mode (e.g. opened from an actions menu): no trigger button is rendered. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [openState, setOpenState] = useState(false);
  const controlled = openProp !== undefined;
  const open = controlled ? openProp : openState;
  const setOpen = (v: boolean) => (controlled ? onOpenChange?.(v) : setOpenState(v));
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const submit = () =>
    start(async () => {
      const res = await action(text.trim());
      if (res.ok) {
        toast.success(res.message ?? "Done");
        setOpen(false);
        setText("");
        if (res.redirectTo) router.push(res.redirectTo);
        else router.refresh();
      } else toast.error(res.message ?? "Action failed");
    });
  return (
    <>
      {!controlled && (
        <Button variant={variant} size={size} icon={icon} onClick={() => setOpen(true)}>
          {label}
        </Button>
      )}
      <Modal
        open={open}
        onClose={() => !pending && setOpen(false)}
        title={title}
        description={description}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button variant={confirmVariant} onClick={submit} loading={pending} disabled={reason?.required && !text.trim()}>
              {confirmLabel}
            </Button>
          </>
        }
      >
        {children}
        {reason && (
          <Field label={reason.label} required={reason.required} className={children ? "mt-3" : ""}>
            <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={reason.placeholder} rows={3} autoFocus />
          </Field>
        )}
        {!reason && !children && <p className="text-sm text-muted">This action will be recorded in the audit trail.</p>}
      </Modal>
    </>
  );
}
