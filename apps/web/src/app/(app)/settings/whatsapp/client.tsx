"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Send, Trash2 } from "lucide-react";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input } from "@/components/ui/field";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { useToast } from "@/components/ui/toast";
import { removeWhatsappNumber, saveWhatsappNumber } from "../actions";

export function AddWhatsappNumber() {
  return (
    <ActionForm action={saveWhatsappNumber} resetOnSuccess className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      {(_, pending) => (
        <>
          <Field label="WhatsApp number" htmlFor="wa-phone" required hint="Ugandan numbers can start with 07…">
            <Input id="wa-phone" name="phone" inputMode="tel" placeholder="0772 123456" required autoComplete="tel" />
          </Field>
          <Field label="Contact name" htmlFor="wa-name" hint="Optional, e.g. the owner or pharmacist">
            <Input id="wa-name" name="contact_name" placeholder="Dr. Sarah N." maxLength={80} />
          </Field>
          <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Add number"}</Button>
          <div className="sm:col-span-3">
            <Checkbox name="opt_in" required label="The owner of this number agrees to receive PharmAxis stock alerts and reports on WhatsApp." hint="WhatsApp requires the person's consent before a business messages them." />
          </div>
        </>
      )}
    </ActionForm>
  );
}

export function SendWelcomeButton({ orgId, label = "Send welcome message", resend = false }: { orgId: string; label?: string; resend?: boolean }) {
  const [pending, setPending] = useState(false);
  const toast = useToast();
  const router = useRouter();
  const send = async () => {
    setPending(true);
    try {
      const res = await fetch("/api/whatsapp/send-welcome", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pharmacy_id: orgId, resend }) });
      const json = (await res.json()) as { sent?: number; results?: { phone: string; ok: boolean; error?: string }[]; error?: string };
      if (!res.ok) throw new Error(json.error ?? "Could not send");
      const failed = (json.results ?? []).filter((r) => !r.ok);
      if (!json.results?.length) toast.info("Nothing to send", "Every number already received the welcome message.");
      else if (failed.length) toast.error(`${failed.length} message(s) not sent`, failed[0]!.error);
      else toast.success(`Welcome sent to ${json.sent} number(s)`);
      router.refresh();
    } catch (e) {
      toast.error("Could not send", (e as Error).message);
    } finally {
      setPending(false);
    }
  };
  return <Button variant="secondary" size="sm" icon={<Send className="size-4" />} disabled={pending} onClick={send}>{pending ? "Sending…" : label}</Button>;
}

export function RemoveWhatsappNumber({ id, phone }: { id: string; phone: string }) {
  return (
    <ConfirmAction
      label="Remove"
      size="sm"
      variant="ghost"
      confirmVariant="danger"
      icon={<Trash2 className="size-4" />}
      title={`Remove ${phone}?`}
      description="This number will no longer receive alerts and the bot will stop answering it."
      confirmLabel="Remove"
      action={() => removeWhatsappNumber(id)}
    />
  );
}
