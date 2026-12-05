"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Lock, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { humanize } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/components/ui/cn";
import { saveRole } from "../actions";
import { AutoInfo } from "@/components/ui/info-tip";

type Role = { id: string; name: string; description: string; is_system: boolean; permissions: string[] };

export function RoleMatrix({ roles, permissions, canEdit }: { roles: Role[]; permissions: { code: string; module: string; label: string }[]; canEdit: boolean }) {
  const [selected, setSelected] = useState<string>(roles.find((r) => !r.is_system)?.id ?? roles[0]?.id ?? "new");
  const role = roles.find((r) => r.id === selected);
  const [draft, setDraft] = useState<{ name: string; description: string; perms: Set<string> }>(() => ({ name: role?.name ?? "", description: role?.description ?? "", perms: new Set(role?.permissions ?? []) }));
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const choose = (id: string) => {
    setSelected(id);
    const r = roles.find((x) => x.id === id);
    setDraft({ name: r?.name ?? "", description: r?.description ?? "", perms: new Set(r?.permissions ?? []) });
  };
  const modules = useMemo(() => [...new Set(permissions.map((p) => p.module))], [permissions]);
  const locked = !canEdit || role?.is_system;
  const toggle = (code: string) => setDraft((d) => { const s = new Set(d.perms); if (s.has(code)) s.delete(code); else s.add(code); return { ...d, perms: s }; });
  return (
    <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
      <Card className="h-fit">
        <ul className="py-1">
          {roles.map((r) => (
            <li key={r.id}><button onClick={() => choose(r.id)} className={cn("flex w-full items-center justify-between px-4 py-2 text-left text-sm", selected === r.id ? "bg-brand-50 font-medium text-brand-700" : "hover:bg-cloud")}>{r.name}{r.is_system && <Lock className="size-3.5 text-muted" />}<span className="text-xs text-muted">{r.permissions.length}</span></button></li>
          ))}
          {canEdit && <li className="border-t border-line"><button onClick={() => choose("new")} className={cn("flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-brand-700", selected === "new" && "bg-brand-50 font-medium")}><Plus className="size-4" /> New custom role</button></li>}
        </ul>
      </Card>
      <Card>
        <CardHeader title={selected === "new" ? "New role" : role?.name} description={role?.is_system ? "The owner role always has every permission and cannot be edited." : `${draft.perms.size} permissions`}
          actions={!locked && <Button loading={pending} onClick={() => start(async () => { const r = await saveRole(selected === "new" ? null : selected, draft.name, draft.description, [...draft.perms]); if (r.ok) { toast.success(r.message!); router.refresh(); } else toast.error(r.message!); })}>Save role</Button>} />
        <CardBody className="space-y-5">
          {!locked && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Role name" required><Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
              <Field label="Description"><Input value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></Field>
            </div>
          )}
          {modules.map((m) => (
            <fieldset key={m}>
              <legend className="mb-2 flex items-start text-2xs font-semibold uppercase tracking-wide text-muted">{humanize(m)}<AutoInfo label={`Permissions: ${humanize(m)}`} /></legend>
              <div className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
                {permissions.filter((p) => p.module === m).map((p) => (
                  <label key={p.code} className={cn("flex items-start gap-2 text-sm", locked ? "cursor-default" : "cursor-pointer")}>
                    <input type="checkbox" className="mt-0.5 size-4 accent-brand-600" checked={role?.is_system ? true : draft.perms.has(p.code)} disabled={locked} onChange={() => toggle(p.code)} />
                    <span>{p.label}<span className="block font-mono text-2xs text-faint">{p.code}</span></span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}
