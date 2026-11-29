"use client";
import Link from "next/link";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Field, Input } from "@/components/ui/field";
import { saveProfile, signOutOtherSessions } from "./actions";

export function AccountForms({ fullName, phone }: { fullName: string; phone: string }) {
  return (
    <div className="space-y-4">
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
          <Link href="/reset-password" className="inline-flex h-9 items-center rounded-md border border-line-strong bg-white px-3.5 text-sm font-medium hover:bg-cloud">Change password</Link>
          <ConfirmAction label="Sign out other sessions" title="Sign out everywhere else?" description="All other browsers and devices signed in as you will need to sign in again. Offline sales queued on those devices stay on the device and sync after sign-in." action={() => signOutOtherSessions()} />
        </CardBody>
      </Card>
    </div>
  );
}
