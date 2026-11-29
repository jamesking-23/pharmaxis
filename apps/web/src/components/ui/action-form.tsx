"use client";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "./toast";
import { initialActionState, type ActionState } from "@/lib/action-state";

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/**
 * Form wrapper for server actions: shows toasts, exposes field errors to children
 * and optionally navigates on success. Children receive the latest state.
 */
export function ActionForm({
  action,
  children,
  successRedirect,
  resetOnSuccess,
  onSuccess,
  className,
}: {
  action: Action;
  children: (state: ActionState, pending: boolean) => ReactNode;
  successRedirect?: string | ((s: ActionState) => string);
  resetOnSuccess?: boolean;
  onSuccess?: (s: ActionState) => void;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialActionState);
  const toast = useToast();
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const last = useRef<ActionState>(initialActionState);

  useEffect(() => {
    if (state === last.current || state === initialActionState) return;
    last.current = state;
    if (state.ok) {
      if (state.message) toast.success(state.message);
      if (resetOnSuccess) formRef.current?.reset();
      onSuccess?.(state);
      const target = state.redirectTo ?? (typeof successRedirect === "function" ? successRedirect(state) : successRedirect);
      if (target) router.push(target);
      else router.refresh();
    } else if (state.message) {
      toast.error(state.message);
    }
  }, [state, toast, router, successRedirect, resetOnSuccess, onSuccess]);

  return (
    <form ref={formRef} action={formAction} className={className} noValidate>
      {children(state, pending)}
    </form>
  );
}
