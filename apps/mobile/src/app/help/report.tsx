import { useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Switch, Text, TextInput, View, type ScrollViewInstance } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import {
  HELP_MODULES, SUPPORT_CATEGORIES, SUPPORT_LIMITS, describeDiagnostics, helpModuleForRoute, supportCategory, type SupportCategory,
} from "@pharmaxis/core/help-center";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { useOnline } from "@/lib/network";
import { colors, radius } from "@/lib/theme";
import { success, tap } from "@/lib/feedback";
import { buildDiagnostics, supportChannels, uuid } from "@/lib/help";
import { Crumbs } from "@/components/help";
import { Icon } from "@/components/icons";
import { Banner, Button, FloatingError } from "@/components/ui";

type Step = "form" | "review" | "sending" | "sent";
type Upload = { name: string; uri: string; type: string; size: number; status: "pending" | "done" | "failed"; error?: string };
const CONTACT = [
  { id: "in_app", label: "In the app (My requests)" },
  { id: "email", label: "Email" },
  { id: "phone", label: "Phone call" },
] as const;

function bytesOf(b64: string) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export default function ReportProblem() {
  const params = useLocalSearchParams<{ from?: string; module?: string; category?: string; kind?: string; subject?: string }>();
  const { org, branch, branches } = useSession();
  const online = useOnline();
  const scroll = useRef<ScrollViewInstance>(null);
  const clientId = useRef(uuid());
  const [step, setStep] = useState<Step>("form");
  const [kind, setKind] = useState<"problem" | "question">(params.kind === "question" ? "question" : "problem");
  const [category, setCategory] = useState<SupportCategory | null>((supportCategory(params.category)?.id) ?? (params.kind === "question" ? "how_to" : null));
  const [moduleId, setModuleId] = useState<string>(params.module ?? helpModuleForRoute(params.from, "android")?.id ?? "");
  const [subject, setSubject] = useState(params.subject ?? "");
  const [description, setDescription] = useState("");
  const [tryingTo, setTryingTo] = useState("");
  const [expected, setExpected] = useState("");
  const [actual, setActual] = useState("");
  const [contact, setContact] = useState<(typeof CONTACT)[number]["id"]>("in_app");
  const [includeDiag, setIncludeDiag] = useState(true);
  const [consent, setConsent] = useState(false);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [fieldError, setFieldError] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ id: string; reference: string } | null>(null);
  const diag = useMemo(() => buildDiagnostics(params.from), [params.from]);
  const cat = supportCategory(category);
  const channels = supportChannels();

  const top = () => scroll.current?.scrollTo({ y: 0, animated: true });
  const validate = () => {
    const e: Record<string, string> = {};
    if (!category) e.category = "Choose the kind of problem.";
    if (subject.trim().length < 3) e.subject = "Give your request a short title.";
    if (description.trim().length < 10) e.description = "Describe it in a little more detail (at least 10 characters).";
    setFieldError(e);
    return Object.keys(e).length === 0;
  };

  const pick = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: [...SUPPORT_LIMITS.attachmentTypes], copyToCacheDirectory: true, multiple: true });
    if (r.canceled) return;
    const next = [...uploads];
    for (const f of r.assets) {
      if (next.length >= SUPPORT_LIMITS.maxAttachments) { setError(`You can attach up to ${SUPPORT_LIMITS.maxAttachments} files.`); break; }
      const type = f.mimeType ?? "";
      if (!(SUPPORT_LIMITS.attachmentTypes as readonly string[]).includes(type)) { setError(`“${f.name}” isn’t a supported type. Use PNG, JPEG, WebP, PDF or a text file.`); continue; }
      if ((f.size ?? 0) > SUPPORT_LIMITS.maxAttachmentBytes) { setError(`“${f.name}” is larger than 5 MB.`); continue; }
      next.push({ name: f.name, uri: f.uri, type, size: f.size ?? 0, status: "pending" });
    }
    setUploads(next);
  };

  const uploadAll = async (ticketId: string, items: Upload[]) => {
    const out = [...items];
    for (let i = 0; i < out.length; i++) {
      const f = out[i]!;
      try {
        const ext = (f.name.split(".").pop() ?? "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "bin";
        const path = `${org!.id}/${ticketId}/${uuid()}.${ext}`;
        const body = bytesOf(await FileSystem.readAsStringAsync(f.uri, { encoding: FileSystem.EncodingType.Base64 }));
        const up = await supabase.storage.from("support-attachments").upload(path, body, { contentType: f.type, upsert: false });
        if (up.error) throw new Error(up.error.message);
        const reg = await supabase.rpc("add_support_attachment", { p_ticket: ticketId, p_path: path, p_file_name: f.name.slice(0, 120) });
        if (reg.error) throw new Error(reg.error.message);
        out[i] = { ...f, status: "done" };
      } catch (e) {
        out[i] = { ...f, status: "failed", error: e instanceof Error ? e.message : "Upload failed" };
      }
      setUploads([...out]);
    }
  };

  const send = async () => {
    if (!consent) { setError("Tick the box to confirm you are happy to send this report."); return; }
    if (!org) { setError("Choose a pharmacy first."); return; }
    setError(null); setStep("sending");
    const { data, error: err } = await supabase.rpc("submit_support_ticket", {
      p_client_id: clientId.current, p_org: org.id, p_branch: (branch?.id ?? (branches.length === 1 ? branches[0]!.id : null)) as never, p_kind: kind, p_category: category!,
      p_module: (moduleId || null) as never, p_subject: subject.trim(), p_description: description.trim(),
      p_trying_to: kind === "problem" ? tryingTo.trim() : "", p_expected: kind === "problem" ? expected.trim() : "", p_actual: kind === "problem" ? actual.trim() : "",
      p_diagnostics: (includeDiag ? diag : {}) as never, p_contact_preference: contact, p_consent: true,
    });
    const res = data as { id: string; reference: string } | null;
    if (err || !res) {
      setError(online ? `The report could not be sent: ${err?.message ?? "no response"}. Press Send again — it will not be sent twice.` : "You are offline. Connect and press Send again — your report will not be sent twice.");
      setStep("review");
      return;
    }
    // Best-effort email to the support team; never blocks or fails the report.
    void supabase.functions.invoke("support-notify", { body: { ticket_id: res.id } }).catch(() => {});
    success();
    setResult(res);
    setStep("sent");
    top();
    if (uploads.length) await uploadAll(res.id, uploads);
  };

  if (step === "sent" && result) return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }} testID="report-sent">
      <View style={{ alignItems: "center", gap: 10, paddingVertical: 20 }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" }}>
          <Icon name="checkCircle" color={colors.accent} size={34} />
        </View>
        <Text accessibilityRole="header" style={{ color: colors.fg, fontSize: 22, fontWeight: "700" }}>Report sent</Text>
        <Text style={{ color: colors.muted }}>Your reference number</Text>
        <Text selectable testID="report-reference" style={{ color: colors.onAccentSoft, fontSize: 26, fontWeight: "800", fontFamily: "monospace", letterSpacing: 1 }}>{result.reference}</Text>
        <Text style={{ color: colors.muted, textAlign: "center", lineHeight: 20 }}>PharmAxis Support will reply under My requests{channels.hours ? ` during support hours (${channels.hours})` : ""}. Quote the reference if you contact support another way.</Text>
      </View>
      {uploads.map((u) => (
        <Text key={u.uri} style={{ color: u.status === "failed" ? colors.danger : colors.muted, fontSize: 13 }}>
          {u.name}: {u.status === "done" ? "attached" : u.status === "failed" ? `not attached (${u.error})` : "uploading…"}
        </Text>
      ))}
      <Button title="View my request" onPress={() => router.replace(`/help/request/${result.id}`)} />
      <Button title="Back to Help" variant="secondary" onPress={() => router.dismissTo("/help")} />
    </ScrollView>
  );

  const Field = ({ label, value, onChange, error: fe, multiline, max, placeholder, testID }: { label: string; value: string; onChange: (s: string) => void; error?: string; multiline?: boolean; max: number; placeholder?: string; testID?: string }) => (
    <View style={{ gap: 6 }}>
      <Text style={{ color: colors.fg, fontWeight: "600" }}>{label}</Text>
      <TextInput value={value} onChangeText={onChange} multiline={multiline} maxLength={max} placeholder={placeholder} placeholderTextColor={colors.muted} testID={testID}
        style={{ minHeight: multiline ? 96 : 50, borderWidth: 1, borderColor: fe ? colors.danger : colors.outline, borderRadius: radius.sm, padding: 12, backgroundColor: colors.white, fontSize: 15, color: colors.fg, textAlignVertical: multiline ? "top" : "center" }} />
      {fe ? <Text style={{ color: colors.danger, fontSize: 13 }}>{fe}</Text> : null}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <FloatingError text={error} onClose={() => setError(null)} />
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 56, gap: 18 }} testID="help-report-form">
        <View style={{ gap: 8 }}>
          <Crumbs items={[{ label: "Help", href: "/help" }, { label: step === "form" ? "Report a problem" : "Review and send" }]} />
          <Text accessibilityRole="header" style={{ color: colors.fg, fontSize: 22, fontWeight: "700" }}>{step === "form" ? "Report a problem" : "Review before sending"}</Text>
          <View style={{ flexDirection: "row", gap: 6 }}>
            {["Describe", "Review", "Sent"].map((l, i) => (
              <View key={l} style={{ flex: 1, gap: 4 }}>
                <View style={{ height: 4, borderRadius: 2, backgroundColor: i <= (step === "form" ? 0 : 1) ? colors.accent : colors.line }} />
                <Text style={{ fontSize: 11, color: colors.muted, fontWeight: "600" }}>{l}</Text>
              </View>
            ))}
          </View>
        </View>

        {step === "form" ? (
          <>
            <View style={{ flexDirection: "row", borderRadius: 24, backgroundColor: colors.surface2, padding: 4 }}>
              {(["problem", "question"] as const).map((k) => (
                <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: kind === k }} onPress={() => setKind(k)} style={{ flex: 1, minHeight: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: kind === k ? colors.white : "transparent" }}>
                  <Text style={{ color: colors.fg, fontWeight: kind === k ? "700" : "500" }}>{k === "problem" ? "Report a problem" : "Ask a question"}</Text>
                </Pressable>
              ))}
            </View>

            <View style={{ gap: 8 }}>
              <Text style={{ color: colors.fg, fontWeight: "600" }}>What kind of problem?</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {SUPPORT_CATEGORIES.map((c) => (
                  <Pressable key={c.id} accessibilityRole="radio" accessibilityState={{ checked: category === c.id }} onPress={() => { tap(); setCategory(c.id); }} testID={`cat-${c.id}`}
                    style={{ minHeight: 38, paddingHorizontal: 12, borderRadius: 19, justifyContent: "center", borderWidth: 1, borderColor: category === c.id ? colors.accent : colors.outline, backgroundColor: category === c.id ? colors.accentSoft : colors.white }}>
                    <Text style={{ color: category === c.id ? colors.onAccentSoft : colors.fg, fontWeight: "600", fontSize: 13 }}>{c.label}</Text>
                  </Pressable>
                ))}
              </View>
              {fieldError.category ? <Text style={{ color: colors.danger, fontSize: 13 }}>{fieldError.category}</Text> : null}
            </View>

            {cat?.selfHelp.length ? (
              <View style={{ borderRadius: radius.md, backgroundColor: "#FBF4E2", padding: 14, gap: 6 }} testID="report-selfhelp">
                <Text style={{ color: "#6B4E00", fontWeight: "700" }}>Before you send — quick checks</Text>
                {cat.selfHelp.map((s, i) => <Text key={i} style={{ color: "#4A3B12", fontSize: 13.5, lineHeight: 20 }}>{i + 1}. {s}</Text>)}
              </View>
            ) : null}

            <View style={{ gap: 8 }}>
              <Text style={{ color: colors.fg, fontWeight: "600" }}>Where did it happen?</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {[{ id: "", title: "Not sure" }, ...HELP_MODULES].map((m) => (
                  <Pressable key={m.id || "none"} accessibilityRole="radio" accessibilityState={{ checked: moduleId === m.id }} onPress={() => setModuleId(m.id)}
                    style={{ height: 36, paddingHorizontal: 12, borderRadius: 18, justifyContent: "center", borderWidth: 1, borderColor: moduleId === m.id ? colors.accent : colors.outline, backgroundColor: moduleId === m.id ? colors.accentSoft : colors.white }}>
                    <Text style={{ color: moduleId === m.id ? colors.onAccentSoft : colors.fg, fontWeight: "600", fontSize: 13 }}>{m.title}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>

            {Field({ label: "Short title", value: subject, onChange: setSubject, error: fieldError.subject, max: SUPPORT_LIMITS.subject, placeholder: "e.g. Charge button does nothing", testID: "report-subject" })}
            {Field({ label: kind === "problem" ? "What happened?" : "Your question", value: description, onChange: setDescription, error: fieldError.description, multiline: true, max: SUPPORT_LIMITS.description, testID: "report-description" })}
            {kind === "problem" ? (
              <>
                {Field({ label: "What were you trying to do? (optional)", value: tryingTo, onChange: setTryingTo, multiline: true, max: SUPPORT_LIMITS.detail })}
                {Field({ label: "What did you expect? (optional)", value: expected, onChange: setExpected, multiline: true, max: SUPPORT_LIMITS.detail })}
                {Field({ label: "What happened instead? (optional)", value: actual, onChange: setActual, multiline: true, max: SUPPORT_LIMITS.detail })}
              </>
            ) : null}
            <Banner tone="info" text="Don’t include patient names, prescriptions, passwords or PINs. Support never needs them." />

            <View style={{ gap: 8 }}>
              <Text style={{ color: colors.fg, fontWeight: "600" }}>Screenshots or files (optional)</Text>
              {uploads.map((u, i) => (
                <View key={u.uri} style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line }}>
                  <Icon name="doc" color={colors.accent} size={18} />
                  <Text style={{ flex: 1, color: colors.fg }} numberOfLines={1}>{u.name}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${u.name}`} hitSlop={10} onPress={() => setUploads(uploads.filter((_, j) => j !== i))}><Icon name="x" color={colors.muted} size={18} /></Pressable>
                </View>
              ))}
              {uploads.length < SUPPORT_LIMITS.maxAttachments ? (
                <Pressable accessibilityRole="button" onPress={() => void pick()} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Icon name="plus" color={colors.accent} size={18} />
                  <Text style={{ color: colors.accent, fontWeight: "700" }}>Attach a file</Text>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>PNG, JPEG, WebP, PDF or text · up to 5 MB</Text>
                </Pressable>
              ) : null}
            </View>

            <View style={{ gap: 8 }}>
              <Text style={{ color: colors.fg, fontWeight: "600" }}>How should we reply?</Text>
              {CONTACT.map((c) => (
                <Pressable key={c.id} accessibilityRole="radio" accessibilityState={{ checked: contact === c.id }} onPress={() => setContact(c.id)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40 }}>
                  <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: contact === c.id ? colors.accent : colors.outline, alignItems: "center", justifyContent: "center" }}>
                    {contact === c.id ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }} /> : null}
                  </View>
                  <Text style={{ color: colors.fg }}>{c.label}</Text>
                </Pressable>
              ))}
              {contact !== "in_app" ? <Text style={{ color: colors.muted, fontSize: 12.5 }}>Support uses the email or phone number on your PharmAxis profile.</Text> : null}
            </View>

            <Button title="Next: review" onPress={() => { if (validate()) { setStep("review"); top(); } else top(); }} />
          </>
        ) : (
          <>
            <Summary rows={[
              ["Type", kind === "problem" ? "Problem" : "Question"], ["Kind", cat?.label ?? ""], ["Where", HELP_MODULES.find((m) => m.id === moduleId)?.title ?? "Not sure"],
              ["Title", subject.trim()], [kind === "problem" ? "What happened" : "Question", description.trim()],
              ...(kind === "problem" ? ([["Trying to", tryingTo.trim()], ["Expected", expected.trim()], ["Instead", actual.trim()]] as [string, string][]) : []),
              ["Attachments", uploads.length ? uploads.map((u) => u.name).join(", ") : "None"], ["Reply by", CONTACT.find((c) => c.id === contact)!.label],
            ]} />
            <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, padding: 14, gap: 8 }} testID="report-diagnostics">
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.fg, fontWeight: "700" }}>Technical details</Text>
                  <Text style={{ color: colors.muted, fontSize: 12.5, lineHeight: 18 }}>Helps support find the problem. No customer, patient, sales or stock data is included.</Text>
                </View>
                <Switch value={includeDiag} onValueChange={setIncludeDiag} accessibilityLabel="Include technical details" thumbColor={includeDiag ? colors.accent : undefined} trackColor={{ true: colors.accentSoft, false: colors.outline }} />
              </View>
              {includeDiag ? describeDiagnostics(diag).map(([k, v]) => (
                <View key={k} style={{ flexDirection: "row", gap: 8 }}>
                  <Text style={{ width: 110, color: colors.muted, fontSize: 12.5 }}>{k}</Text>
                  <Text style={{ flex: 1, color: colors.fg, fontSize: 12.5 }}>{v}</Text>
                </View>
              )) : null}
            </View>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: consent }} onPress={() => { tap(); setConsent(!consent); }} testID="report-consent"
              style={{ flexDirection: "row", gap: 12, alignItems: "flex-start", padding: 14, borderRadius: radius.md, borderWidth: 1.5, borderColor: consent ? colors.accent : colors.outline, backgroundColor: consent ? "#E8F5EE" : colors.white }}>
              <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: consent ? colors.accent : colors.outline, backgroundColor: consent ? colors.accent : colors.white, alignItems: "center", justifyContent: "center" }}>
                {consent ? <Icon name="check" color={colors.white} size={16} strokeWidth={3} /> : null}
              </View>
              <Text style={{ flex: 1, color: colors.fg, lineHeight: 20 }}>I’ve checked the report and I’m happy to send it to PharmAxis Support. Support staff can see this report, its files and the pharmacy name.</Text>
            </Pressable>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}><Button title="Back" variant="secondary" onPress={() => { setStep("form"); top(); }} disabled={step === "sending"} /></View>
              <View style={{ flex: 1.4 }}><Button title="Send report" onPress={() => void send()} loading={step === "sending"} disabled={!consent} /></View>
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Summary({ rows }: { rows: [string, string][] }) {
  return (
    <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, padding: 14, gap: 10 }} testID="report-summary">
      {rows.filter(([, v]) => v).map(([k, v]) => (
        <View key={k} style={{ gap: 2 }}>
          <Text style={{ color: colors.muted, fontSize: 11.5, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.4 }}>{k}</Text>
          <Text style={{ color: colors.fg, fontSize: 14.5, lineHeight: 21 }}>{v}</Text>
        </View>
      ))}
    </View>
  );
}
