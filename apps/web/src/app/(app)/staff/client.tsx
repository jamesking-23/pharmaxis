"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft, Camera, Check, Copy, Crown, KeyRound, Mail, Plus, ShieldCheck, Trash2, UserCheck, UserMinus, UserPlus, UserX } from "lucide-react";
import { ActionMenu, type ActionMenuItem } from "@/components/ui/action-menu";
import { STAFF_EMAIL_DOMAIN, loginNameError, normaliseLoginName, pinError, suggestLoginName } from "@pharmaxis/core";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Field, Input, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { AvatarUploader } from "@/components/avatar-uploader";
import { checkLoginName, createStaffLogin, suggestStaffLogin, inviteStaff, makeOwner, resetStaffPin, removeMember, revokeInvitation, setMemberRoles, setMemberStatus } from "./actions";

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
      <Button variant="secondary" icon={<Mail className="size-4" />} onClick={() => setOpen(true)}>Invite by email</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Invite by personal email" description="For people who should sign in with their own email and password. They receive an email to set a password." size="md"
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

type MemberDialog = "roles" | "photo" | "pin" | "status" | "coowner" | "transfer" | "remove" | null;

export function MemberActions({ userId, name, active, current, roles, branches, isOwner, viewerIsOwner, photoUrl, pin }: { userId: string; name: string; active: boolean; current: Assignment[]; roles: Opt[]; branches: Opt[]; isOwner: boolean; viewerIsOwner: boolean; photoUrl: string | null; pin?: { locked: boolean } | null }) {
  const [dialog, setDialog] = useState<MemberDialog>(null);
  const [value, setValue] = useState<Assignment[]>(current);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const ctl = (d: Exclude<MemberDialog, null>) => ({ open: dialog === d, onOpenChange: (o: boolean) => setDialog(o ? d : null) });
  const canOwn = viewerIsOwner && active && !isOwner;
  const items: ActionMenuItem[] = [
    { label: "Roles", icon: <ShieldCheck />, onSelect: () => { setValue(current); setDialog("roles"); } },
    { label: "Photo", icon: <Camera />, onSelect: () => setDialog("photo") },
    ...(pin ? [{ label: pin.locked ? "Unlock / PIN" : "Reset PIN", icon: <KeyRound />, onSelect: () => setDialog("pin") }] : []),
    ...(canOwn
      ? ["separator" as const, { label: "Make co-owner", icon: <Crown />, onSelect: () => setDialog("coowner") }, { label: "Transfer ownership", icon: <ArrowRightLeft />, onSelect: () => setDialog("transfer") }]
      : []),
    "separator",
    { label: active ? "Suspend" : "Restore", icon: active ? <UserX /> : <UserCheck />, danger: active, onSelect: () => setDialog("status") },
    { label: "Remove", icon: <UserMinus />, danger: true, onSelect: () => setDialog("remove") },
  ];
  return (
    <span className="ml-auto flex justify-end">
      <ActionMenu label={`Actions for ${name}`} items={items} />
      <Modal open={dialog === "photo"} onClose={() => setDialog(null)} title={`Photo for ${name}`} size="sm" footer={<Button variant="secondary" onClick={() => setDialog(null)}>Done</Button>}>
        <AvatarUploader userId={userId} name={name} src={photoUrl} />
      </Modal>
      {pin && <ResetPin userId={userId} name={name} locked={pin.locked} {...ctl("pin")} />}
      <ConfirmAction {...ctl("status")} label={active ? "Suspend" : "Restore"} title={active ? `Suspend ${name}?` : `Restore ${name}?`} description={active ? "They immediately lose access to this organisation. Their history is kept." : undefined} confirmVariant={active ? "danger" : "primary"} confirmLabel={active ? "Suspend" : "Restore"} action={() => setMemberStatus(userId, !active)} />
      {canOwn && (
        <>
          <ConfirmAction {...ctl("coowner")} label="Make co-owner" title={`Make ${name} a co-owner?`} description="Co-owners have full control of this pharmacy, including billing-level settings, staff and ownership. Recommended so the pharmacy is never locked out if one owner loses access." confirmLabel="Make co-owner" action={() => makeOwner(userId, true)} />
          <ConfirmAction {...ctl("transfer")} label="Transfer ownership" title={`Transfer ownership to ${name}?`} description="They become the owner and you become an administrator. You keep access, but only an owner can make you an owner again." confirmVariant="danger" confirmLabel="Transfer ownership" action={() => makeOwner(userId, false)} />
        </>
      )}
      <ConfirmAction {...ctl("remove")} label="Remove" title={`Remove ${name} from this pharmacy?`} description="They lose access immediately and are removed from the staff list. Their past sales, dispensing and audit records are kept. You can invite them again later." confirmVariant="danger" confirmLabel="Remove member" reason={{ label: "Reason (recorded in the audit trail)" }} action={(reason) => removeMember(userId, reason)} />
      <Modal open={dialog === "roles"} onClose={() => setDialog(null)} title={`Roles for ${name}`} size="md"
        footer={<><Button variant="secondary" onClick={() => setDialog(null)}>Cancel</Button><Button loading={pending} disabled={value.some((v) => !v.role_id)} onClick={() => start(async () => { const r = await setMemberRoles(userId, value); if (r.ok) { toast.success(r.message!); setDialog(null); router.refresh(); } else toast.error(r.message!); })}>Save roles</Button></>}>
        <AssignmentEditor value={value} onChange={setValue} roles={roles} branches={branches} />
      </Modal>
    </span>
  );
}

export function RevokeInvite({ id }: { id: string }) {
  return <ConfirmAction size="sm" variant="ghost" label="Revoke" title="Revoke invitation?" confirmVariant="danger" action={() => revokeInvitation(id)} />;
}

function PinInput({ value, onChange, label, autoFocus }: { value: string; onChange: (v: string) => void; label: string; autoFocus?: boolean }) {
  return <Input type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={value} autoFocus={autoFocus} aria-label={label} className="code tracking-[0.5em]" onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))} />;
}

/** Create a <name>@pharmaxis.shop login with a 6-digit PIN. */
export function CreateLoginButton({ roles, branches }: { roles: Opt[]; branches: Opt[] }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [login, setLogin] = useState("");
  const [edited, setEdited] = useState(false);
  const [roleId, setRoleId] = useState("");
  const [branch, setBranch] = useState("");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [available, setAvailable] = useState<boolean | null>(null);
  const [created, setCreated] = useState<{ email: string; name: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const loginErr = login ? loginNameError(login) : null;
  const pinErr = pin.length === 6 ? pinError(pin) : null;
  const mismatch = pin2.length === 6 && pin !== pin2;
  const check = (v: string) => { setAvailable(null); if (!loginNameError(v)) void checkLoginName(v).then((r) => setAvailable(r.available)); };
  const [taken, setTaken] = useState<string | null>(null);
  const suggestTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editedRef = useRef(false); // read inside the delayed suggestion, after the user may have typed a login

  // Suggest the full-name login, or the next free numbered one if it is already used anywhere.
  const suggest = (full: string) => {
    const base = suggestLoginName(full);
    setLogin(base); setTaken(null); setAvailable(null);
    if (suggestTimer.current) clearTimeout(suggestTimer.current);
    if (base.length < 2) return;
    suggestTimer.current = setTimeout(() => void suggestStaffLogin(full).then((r) => {
      if (!r.login || editedRef.current) return;
      setLogin(r.login); setAvailable(true); setTaken(r.login !== base ? base : null);
    }), 350);
  };
  const reset = () => { setName(""); setLogin(""); setEdited(false); editedRef.current = false; setTaken(null); setRoleId(""); setBranch(""); setPin(""); setPin2(""); setAvailable(null); setCreated(null); setCopied(false); };
  const close = () => { setOpen(false); reset(); };
  const valid = name.trim().length >= 2 && !loginNameError(login) && available !== false && roleId && !pinError(pin) && pin === pin2;
  return (
    <>
      <Button icon={<UserPlus className="size-4" />} onClick={() => setOpen(true)}>Add staff</Button>
      <Modal open={open} onClose={close} title={created ? "Staff login ready" : "Add a staff member"} description={created ? undefined : `They sign in with a ${STAFF_EMAIL_DOMAIN} login and a 6-digit PIN on the web or Android app. No email is sent.`} size="md"
        footer={created ? <Button onClick={close}>Done</Button> : <><Button variant="secondary" onClick={close}>Cancel</Button><Button loading={pending} disabled={!valid} onClick={() => start(async () => {
          const r = await createStaffLogin({ full_name: name, login_name: login, pin, role_id: roleId, branch_id: branch || null });
          if (r.ok && r.email) { setCreated({ email: r.email, name: name.trim() }); router.refresh(); } else { toast.error(r.message ?? "Could not create the login"); if (/taken/i.test(r.message ?? "")) setAvailable(false); }
        })}>Create login</Button></>}>
        {created ? (
          <div className="space-y-4" data-testid="staff-login-ready">
            <p className="text-sm text-muted">Give these login details to {created.name}. They choose &ldquo;Login as staff&rdquo; and enter their PIN. For security the PIN is not shown again; you can set a new one at any time.</p>
            <div className="rounded-xl border border-gold/40 bg-ivory p-4">
              <p className="eyebrow">Staff login</p>
              <p className="code mt-1 text-lg font-semibold" data-testid="created-email">{created.email}</p>
              <p className="mt-1 text-sm text-muted">PIN: the 6 digits you just set</p>
            </div>
            <Button variant="secondary" icon={copied ? <Check className="size-4" /> : <Copy className="size-4" />} onClick={() => { void navigator.clipboard?.writeText(created.email).then(() => setCopied(true)); }}>{copied ? "Copied" : "Copy login"}</Button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><Field label="Full name" required><Input value={name} autoFocus onChange={(e) => { setName(e.target.value); if (!edited) suggest(e.target.value); }} placeholder="e.g. Ivan Kayanja" /></Field></div>
            <div className="sm:col-span-2"><Field label="Login" required error={loginErr ?? (available === false ? "Already taken. Try adding the surname initial." : undefined)} hint={!loginErr && available ? (taken ? `${taken} is already used, so ${login} was chosen. You can change it.` : "Available") : undefined}>
              <div className="flex items-stretch">
                <Input aria-label="Login name" value={login} className="code rounded-r-none" onChange={(e) => { const v = normaliseLoginName(e.target.value); setEdited(true); editedRef.current = true; if (suggestTimer.current) clearTimeout(suggestTimer.current); setTaken(null); setLogin(v); check(v); }} />
                <span className="code flex items-center rounded-r-lg border border-l-0 border-line bg-paper px-2.5 text-sm text-muted" aria-hidden="true">@{STAFF_EMAIL_DOMAIN}</span>
              </div>
            </Field></div>
            <Field label="Role" required><Select value={roleId} onChange={(e) => setRoleId(e.target.value)}><option value="">Choose…</option>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></Field>
            <Field label="Branch" hint="Limit to one branch, or all"><Select value={branch} onChange={(e) => setBranch(e.target.value)}><option value="">All branches</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
            <Field label="PIN (6 digits)" required error={pinErr ?? undefined}><PinInput value={pin} onChange={setPin} label="PIN" /></Field>
            <Field label="Confirm PIN" required error={mismatch ? "The PINs don't match." : undefined}><PinInput value={pin2} onChange={setPin2} label="Confirm PIN" /></Field>
          </div>
        )}
      </Modal>
    </>
  );
}

export function ResetPin({ userId, name, locked, open: openProp, onOpenChange }: { userId: string; name: string; locked: boolean; open?: boolean; onOpenChange?: (open: boolean) => void }) {
  const [openState, setOpenState] = useState(false);
  const controlled = openProp !== undefined;
  const open = controlled ? openProp : openState;
  const setOpen = (v: boolean) => (controlled ? onOpenChange?.(v) : setOpenState(v));
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const err = pin.length === 6 ? pinError(pin) : null;
  return (
    <>
      {!controlled && <Button size="sm" variant="ghost" icon={<KeyRound className="size-3.5" />} onClick={() => setOpen(true)}>{locked ? "Unlock / PIN" : "Reset PIN"}</Button>}
      <Modal open={open} onClose={() => setOpen(false)} title={`New PIN for ${name}`} description="Setting a new PIN also clears a lockout after too many wrong attempts." size="sm"
        footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button loading={pending} disabled={!!pinError(pin) || pin !== pin2} onClick={() => start(async () => { const r = await resetStaffPin(userId, pin); if (r.ok) { toast.success(r.message!); setOpen(false); setPin(""); setPin2(""); router.refresh(); } else toast.error(r.message!); })}>Save PIN</Button></>}>
        <div className="grid gap-3">
          <Field label="New PIN (6 digits)" required error={err ?? undefined}><PinInput value={pin} onChange={setPin} label="New PIN" autoFocus /></Field>
          <Field label="Confirm PIN" required error={pin2.length === 6 && pin !== pin2 ? "The PINs don't match." : undefined}><PinInput value={pin2} onChange={setPin2} label="Confirm new PIN" /></Field>
        </div>
      </Modal>
    </>
  );
}
