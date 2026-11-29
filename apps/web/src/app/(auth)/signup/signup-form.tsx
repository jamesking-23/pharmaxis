"use client";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/states";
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
            <Field label="Password" htmlFor="password" error={s.fieldErrors?.password} hint="At least 10 characters, with a letter and a number.">
              <Input id="password" name="password" type="password" autoComplete="new-password" required invalid={!!s.fieldErrors?.password} />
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
