"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Field, Input, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { AvatarUploader } from "@/components/avatar-uploader";
import { inviteStaff, makeOwner, removeMember, revokeInvitation, setMemberRoles, setMemberStatus } from "./actions";

type Opt = { id: string; name: string };
type Assignment = { role_id: string; branch_id: string | null };

function AssignmentEditor({ value, onChange, roles, branches }: { value: Assignment[]; onChange: (v: Assignment[]) => void; roles: Opt[]; branches: Opt[] }) {
  return (
    <div className="space-y-2">
      {value.map((a, i) => (
        <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2">
          <Select value={a.role_id} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, role_id: e.target.value } : x)))} aria-label="Role"><option value="">Role…</option>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select>
          <Select value={a.branch_id ?? ""} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, branch_id: e.target.value || null } : x)))} aria-label="Branch scope"><option value="">All branches</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name} only</option>)}</Select>
          <Button variant="ghost" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove role"><Trash2 className="size-4" /></Button>
        </div>
      ))}
      <Button size="sm" variant="secondary" icon={<Plus className="size-3.5" />} onClick={() => onChange([...value, { role_id: "", branch_id: null }])}>Add role</Button>
    </div>
  );
}

export function InviteButton({ roles, branches }: { roles: Opt[]; branches: Opt[] }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [roleId, setRoleId] = useState("");
  const [branch, setBranch] = useState<string>("");
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <>
      <Button icon={<UserPlus className="size-4" />} onClick={() => setOpen(true)}>Invite staff</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Invite a staff member" description="They receive an email to set a password. You can add more roles later." size="md"
        footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button loading={pending} disabled={!email || !name || !roleId} onClick={() => start(async () => { const r = await inviteStaff({ email, full_name: name, role_ids: [roleId], branch_id: branch || null }); if (r.ok) { toast.success("Invitation created", r.message); setOpen(false); setEmail(""); setName(""); router.refresh(); } else toast.error(r.message!); })}>Send invitation</Button></>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name" required><Input value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
          <Field label="Email" required><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Role" required><Select value={roleId} onChange={(e) => setRoleId(e.target.value)}><option value="">Choose…</option>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></Field>
          <Field label="Branch" hint="Limit to one branch, or all"><Select value={branch} onChange={(e) => setBranch(e.target.value)}><option value="">All branches</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
        </div>
      </Modal>
    </>
  );
}

export function MemberActions({ userId, name, active, current, roles, branches, isOwner, viewerIsOwner, photoUrl }: { userId: string; name: string; active: boolean; current: Assignment[]; roles: Opt[]; branches: Opt[]; isOwner: boolean; viewerIsOwner: boolean; photoUrl: string | null }) {
  const [photoOpen, setPhotoOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState<Assignment[]>(current);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <span className="ml-auto flex max-w-[16rem] flex-wrap justify-end gap-1">
      <Button size="sm" variant="ghost" onClick={() => { setValue(current); setOpen(true); }}>Roles</Button>
      <Button size="sm" variant="ghost" onClick={() => setPhotoOpen(true)}>Photo</Button>
      <Modal open={photoOpen} onClose={() => setPhotoOpen(false)} title={`Photo for ${name}`} size="sm" footer={<Button variant="secondary" onClick={() => setPhotoOpen(false)}>Done</Button>}>
        <AvatarUploader userId={userId} name={name} src={photoUrl} />
      </Modal>
      <ConfirmAction size="sm" variant="ghost" label={active ? "Suspend" : "Restore"} title={active ? `Suspend ${name}?` : `Restore ${name}?`} description={active ? "They immediately lose access to this organisation. Their history is kept." : undefined} confirmVariant={active ? "danger" : "primary"} action={() => setMemberStatus(userId, !active)} />
      {viewerIsOwner && active && !isOwner && (
        <>
          <ConfirmAction size="sm" variant="ghost" label="Make co-owner" title={`Make ${name} a co-owner?`} description="Co-owners have full control of this pharmacy, including billing-level settings, staff and ownership. Recommended so the pharmacy is never locked out if one owner loses access." action={() => makeOwner(userId, true)} />
          <ConfirmAction size="sm" variant="ghost" label="Transfer ownership" title={`Transfer ownership to ${name}?`} description="They become the owner and you become an administrator. You keep access, but only an owner can make you an owner again." confirmVariant="danger" confirmLabel="Transfer ownership" action={() => makeOwner(userId, false)} />
        </>
      )}
      <ConfirmAction size="sm" variant="ghost" label="Remove" title={`Remove ${name} from this pharmacy?`} description="They lose access immediately and are removed from the staff list. Their past sales, dispensing and audit records are kept. You can invite them again later." confirmVariant="danger" confirmLabel="Remove member" reason={{ label: "Reason (recorded in the audit trail)" }} action={(reason) => removeMember(userId, reason)} />
      <Modal open={open} onClose={() => setOpen(false)} title={`Roles for ${name}`} size="md"
        footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button loading={pending} disabled={value.some((v) => !v.role_id)} onClick={() => start(async () => { const r = await setMemberRoles(userId, value); if (r.ok) { toast.success(r.message!); setOpen(false); router.refresh(); } else toast.error(r.message!); })}>Save roles</Button></>}>
        <AssignmentEditor value={value} onChange={setValue} roles={roles} branches={branches} />
      </Modal>
    </span>
  );
}

export function RevokeInvite({ id }: { id: string }) {
  return <ConfirmAction size="sm" variant="ghost" label="Revoke" title="Revoke invitation?" confirmVariant="danger" action={() => revokeInvitation(id)} />;
}
