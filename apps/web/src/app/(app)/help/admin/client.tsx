"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { markFeedbackReviewed } from "../actions";

export function ReviewedButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return <button type="button" disabled={pending} onClick={() => start(async () => { const r = await markFeedbackReviewed(id); if (r.ok) router.refresh(); })} className="font-semibold text-brand-700 hover:underline disabled:opacity-50">Mark reviewed</button>;
}
