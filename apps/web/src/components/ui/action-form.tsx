"use client";
import { startTransition, useActionState, useEffect, useRef, type FormEvent, type ReactNode } from "react";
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
  // Set synchronously on submit: `pending` only updates after a re-render, so a fast
  // double click (or Enter pressed twice) would otherwise send the action twice.
  const inFlight = useRef(false);
  useEffect(() => {
    if (!pending && state === last.current) inFlight.current = false;
  }, [pending, state]);

  useEffect(() => {
    if (state === last.current || state === initialActionState) return;
    last.current = state;
    if (!state.ok) {
      inFlight.current = false;
      // Keep everything the user typed, except secrets: password fields are cleared on failure.
      formRef.current?.querySelectorAll<HTMLInputElement>('input[type="password"]').forEach((el) => {
        el.value = "";
      });
    }
    if (state.ok) {
      if (state.message) toast.success(state.message);
      if (resetOnSuccess) formRef.current?.reset();
      onSuccess?.(state);
      const target = state.redirectTo ?? (typeof successRedirect === "function" ? successRedirect(state) : successRedirect);
      if (target) router.push(target); // stay locked while leaving the page
      else {
        inFlight.current = false;
        router.refresh();
      }
    } else if (state.message) {
      toast.error(state.message);
    }
  }, [state, toast, router, successRedirect, resetOnSuccess, onSuccess]);

  // React resets uncontrolled fields after a `<form action>` submission completes — even
  // when validation fails — which wiped users' input. Dispatching the action manually
  // keeps the form intact; `resetOnSuccess` and password clearing are handled above.
  // `action` stays on the element so the form still works before hydration.
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending || inFlight.current) return;
    inFlight.current = true;
    const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => formAction(fd));
  }

  return (
    <form ref={formRef} action={formAction} onSubmit={onSubmit} className={className} noValidate>
      {children(state, pending)}
    </form>
  );
}
