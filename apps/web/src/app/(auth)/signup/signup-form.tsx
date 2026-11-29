"use client";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/states";
import { PasswordInput } from "@/components/ui/password-input";
import { signUp } from "../actions";

export function SignupForm() {
  return (
    <ActionForm action={signUp} className="mt-6 space-y-4">
      {(s, pending) =>
        s.ok ? (
          <Notice tone="success" title="Almost there">
            {s.message}
          </Notice>
        ) : (
          <>
            <Field label="Full name" htmlFor="fullName" error={s.fieldErrors?.fullName}>
              <Input id="fullName" name="fullName" autoComplete="name" required autoFocus invalid={!!s.fieldErrors?.fullName} />
            </Field>
            <Field label="Work email" htmlFor="email" error={s.fieldErrors?.email}>
              <Input id="email" name="email" type="email" autoComplete="email" required invalid={!!s.fieldErrors?.email} />
            </Field>
            <Field label="Password" htmlFor="password" error={s.fieldErrors?.password}>
              <PasswordInput id="password" name="password" autoComplete="new-password" required showRules invalid={!!s.fieldErrors?.password} />
            </Field>
            <Field label="Confirm password" htmlFor="confirmPassword" error={s.fieldErrors?.confirmPassword}>
              <PasswordInput id="confirmPassword" name="confirmPassword" autoComplete="new-password" required invalid={!!s.fieldErrors?.confirmPassword} />
            </Field>
            <Button type="submit" className="w-full" size="lg" loading={pending}>
              Create account
            </Button>
          </>
        )
      }
    </ActionForm>
  );
}
