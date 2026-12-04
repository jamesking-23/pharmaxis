"use client";
import { clearSavedPages } from "@/components/sw-register";
import Link from "next/link";
import { useTransition } from "react";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { selectOrganisation } from "../shell-actions";
import { leaveOrganisation } from "./actions";

export interface PharmacyRow {
  id: string;
  name: string;
  isOwner: boolean;
  owners: number;
  roles: string[];
}

export function Pharmacies({ rows, activeId }: { rows: PharmacyRow[]; activeId: string }) {
  const [pending, start] = useTransition();
  return (
    <Card id="pharmacies">
      <CardHeader
        title="Your pharmacies"
        description="One account can own or work in several independent pharmacies. Each has its own staff, stock, sales and settings."
        actions={
          <Link href="/onboarding?new=1">
            <Button variant="secondary" size="sm" icon={<Plus className="size-4" />}>Create another pharmacy</Button>
          </Link>
        }
      />
      <ul className="divide-y divide-line">
        {rows.map((r) => {
          const lastOwner = r.isOwner && r.owners <= 1;
          return (
            <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 font-medium">
                  <span className="truncate">{r.name}</span>
                  {r.id === activeId && <Badge tone="success">Current</Badge>}
                </p>
                <p className="text-xs text-muted">{r.isOwner ? (r.owners > 1 ? `Owner (one of ${r.owners})` : "Owner") : r.roles.join(", ") || "Member"}</p>
              </div>
              {r.id !== activeId && (
                <Button size="sm" variant="secondary" loading={pending} onClick={() => start(() => { clearSavedPages(); return selectOrganisation(r.id); })}>Switch</Button>
              )}
              <ConfirmAction
                label="Leave"
                size="sm"
                variant="ghost"
                confirmVariant="danger"
                title={`Leave ${r.name}?`}
                description={
                  lastOwner
                    ? "You are the only owner, so you can't leave yet. Make another member an owner first (Staff → choose a member → Transfer ownership or Make co-owner)."
                    : "You will immediately lose access to this pharmacy. Your past sales and records stay in its history. An administrator can invite you again later."
                }
                confirmLabel="Leave pharmacy"
                action={() => leaveOrganisation(r.id)}
              />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
