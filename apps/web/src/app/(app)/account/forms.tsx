"use client";
import Link from "next/link";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Field, Input } from "@/components/ui/field";
import { isStaffEmail } from "@pharmaxis/core";
import { changeEmail, saveProfile, signOutOtherSessions } from "./actions";

export function AccountForms({ fullName, phone, email, pendingEmail, canChangeEmail }: { fullName: string; phone: string; email: string; pendingEmail: string | null; canChangeEmail: boolean }) {
  const staffLogin = isStaffEmail(email);
  return (
    <div className="space-y-4">
      <Card id="email">
        <CardHeader title="Sign-in email" description={staffLogin ? "This is a staff login: you sign in with your login name and PIN." : "The address you sign in with. Password resets and daily reports you subscribe to go here."} />
        <CardBody className="space-y-3">
          <p className="text-sm"><span className="text-muted">Current: </span><span className="font-medium">{staffLogin ? email.split("@")[0] : email}</span></p>
          {pendingEmail && <p className="rounded-md bg-warning-50 px-3 py-2 text-xs text-warning-700">Waiting for confirmation of <strong>{pendingEmail}</strong>. Open the link we emailed to finish the change.</p>}
          {!staffLogin && canChangeEmail && (
            <ActionForm action={changeEmail} resetOnSuccess className="flex flex-wrap items-end gap-2">
              {(_, pending) => (
                <>
                  <Field label="New email" className="min-w-56 flex-1"><Input name="email" type="email" autoComplete="email" required placeholder="you@example.com" /></Field>
                  <Button type="submit" variant="secondary" loading={pending}>Change email</Button>
                </>
              )}
            </ActionForm>
          )}
          {!staffLogin && !canChangeEmail && <p className="text-xs text-muted">Only pharmacy owners can change their sign-in email here. Ask an owner if yours needs to change.</p>}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Profile" />
        <ActionForm action={saveProfile}>
          {(_, pending) => (
            <CardBody className="grid gap-3 sm:grid-cols-2">
              <Field label="Full name" required><Input name="full_name" defaultValue={fullName} /></Field>
              <Field label="Phone"><Input name="phone" defaultValue={phone} /></Field>
              <div className="flex justify-end sm:col-span-2"><Button type="submit" loading={pending}>Save</Button></div>
            </CardBody>
          )}
        </ActionForm>
      </Card>
      <Card>
        <CardHeader title="Security" />
        <CardBody className="flex flex-wrap items-center gap-2">
          {staffLogin
            ? <p className="w-full text-sm text-muted">You sign in with a PIN. Only the pharmacy owner can change it.</p>
            : <Link href="/reset-password" className="inline-flex h-9 items-center rounded-md border border-line-strong bg-white px-3.5 text-sm font-medium hover:bg-cloud">Change password</Link>}
          <ConfirmAction label="Sign out other sessions" title="Sign out everywhere else?" description="All other browsers and devices signed in as you will need to sign in again. Offline sales queued on those devices stay on the device and sync after sign-in." action={() => signOutOtherSessions()} />
        </CardBody>
      </Card>
    </div>
  );
}
