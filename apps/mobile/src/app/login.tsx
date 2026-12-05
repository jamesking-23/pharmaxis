import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, Vibration, View } from "react-native";
import { Redirect } from "expo-router";
import { STAFF_EMAIL_DOMAIN, isStaffEmail, normaliseLoginName, parseDbError, toStaffEmail } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { forgetStaff, rememberedStaff, signInWithPin, takeLockReason } from "@/lib/staff-login";
import { colors, radius } from "@/lib/theme";
import { Banner, Button, s } from "@/components/ui";
import { Icon } from "@/components/icons";
import { Input, LabelText } from "@/components/info";

type Mode = "owner" | "staff";

function PinPad({ pin, onChange, busy }: { pin: string; onChange: (v: string) => void; busy: boolean }) {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"];
  return (
    <View style={{ gap: 18 }}>
      <View style={{ flexDirection: "row", justifyContent: "center", gap: 14 }} accessibilityLabel={`${pin.length} of 6 digits entered`}>
        {Array.from({ length: 6 }, (_, i) => <View key={i} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: i < pin.length ? colors.accent : "transparent", borderWidth: 2, borderColor: i < pin.length ? colors.accent : colors.outline }} />)}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 12, opacity: busy ? 0.5 : 1 }}>
        {keys.map((k, i) => k === "" ? <View key={i} style={{ width: "29%", height: 60 }} /> : (
          <Pressable key={i} disabled={busy} accessibilityRole="button" accessibilityLabel={k === "del" ? "Delete digit" : k} testID={`pin-${k}`}
            onPress={() => onChange(k === "del" ? pin.slice(0, -1) : (pin + k).slice(0, 6))}
            style={({ pressed }) => ({ width: "29%", height: 60, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? colors.accentSoft : k === "del" ? "transparent" : colors.surface2 })}>
            {k === "del" ? <Icon name="backspace" color={colors.fg} size={24} /> : <Text style={{ fontSize: 24, fontWeight: "500", color: colors.fg }}>{k}</Text>}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export default function Login() {
  const { session, refresh } = useSession();
  const [mode, setMode] = useState<Mode>("owner");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [staffName, setStaffName] = useState("");
  const [remembered, setRemembered] = useState<{ email: string; name: string } | null>(null);
  const [staffStep, setStaffStep] = useState<"login" | "pin">("login");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const [r, reason] = await Promise.all([rememberedStaff(), takeLockReason()]);
      if (r) { setRemembered(r); setMode("staff"); setStaffStep("pin"); }
      if (reason === "idle") setNotice("You were signed out after 5 minutes without activity. Enter your PIN to continue.");
    })();
  }, []);

  const staffEmail = remembered?.email ?? toStaffEmail(staffName);

  useEffect(() => {
    if (pin.length !== 6 || !staffEmail || busy) return;
    void (async () => {
      setBusy(true); setError(null);
      const r = await signInWithPin(staffEmail, pin);
      if (r.ok) { await refresh(); }
      else { setError(r.message); setPin(""); Vibration.vibrate(60); }
      setBusy(false);
    })();
  }, [pin, staffEmail, busy, refresh]);

  if (session) return <Redirect href="/" />;

  const submitOwner = async () => {
    if (isStaffEmail(email)) { setError(`${STAFF_EMAIL_DOMAIN} logins use a PIN. Choose “Login as staff”.`); return; }
    setBusy(true); setError(null);
    const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (e) {
      setPassword("");
      setError(e.message === "Invalid login credentials" ? "Incorrect email or password." : /rate limit|too many/i.test(e.message) ? "Too many sign-in attempts. Please wait a few minutes and try again." : parseDbError(e).message);
    } else {
      await supabase.rpc("accept_pending_invitations");
      await refresh();
    }
    setBusy(false);
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 24, gap: 18 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: "center", gap: 10 }}>
          <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" }}><Icon name="pill" color={colors.white} size={28} /></View>
          <Text style={{ color: colors.fg, fontSize: 28, fontWeight: "600" }}>PharmAxis</Text>
          <Text style={{ color: colors.muted, fontSize: 14 }}>Run smarter. Control better. Grow stronger.</Text>
        </View>

        <View accessibilityRole="tablist" style={{ flexDirection: "row", backgroundColor: colors.surface2, borderRadius: radius.pill, padding: 4 }}>
          {([["owner", "Email & password"], ["staff", "Login as staff"]] as const).map(([m, label]) => (
            <Pressable key={m} accessibilityRole="tab" accessibilityState={{ selected: mode === m }} onPress={() => { setMode(m); setError(null); setPin(""); }}
              style={{ flex: 1, height: 42, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: mode === m ? colors.navActive : "transparent" }}>
              <Text style={{ color: mode === m ? colors.white : colors.muted, fontWeight: "700", fontSize: 14 }}>{label}</Text>
            </Pressable>
          ))}
        </View>

        {notice ? <Banner text={notice} tone="info" /> : null}
        {error ? <Banner text={error} tone="danger" /> : null}

        {mode === "owner" ? (
          <View style={{ gap: 12 }}>
            <Input style={s.input} placeholder="Email" placeholderTextColor={colors.muted} autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} accessibilityLabel="Email" />
            <View style={{ justifyContent: "center" }}>
              <Input style={[s.input, { paddingRight: 56 }]} placeholder="Password" placeholderTextColor={colors.muted} secureTextEntry={!showPassword} autoComplete="password" autoCapitalize="none" value={password} onChangeText={setPassword} onSubmitEditing={() => email && password && submitOwner()} returnKeyType="go" accessibilityLabel="Password" />
              <Pressable onPress={() => setShowPassword((v) => !v)} style={{ position: "absolute", right: 0, padding: 14 }} accessibilityRole="button" accessibilityLabel={showPassword ? "Hide password" : "Show password"} hitSlop={8}>
                <Icon name={showPassword ? "eyeOff" : "eye"} color={colors.muted} size={22} />
              </Pressable>
            </View>
            <Button title="Sign in" onPress={submitOwner} loading={busy} disabled={!email || !password} />
            <LabelText style={[s.small, { textAlign: "center" }]}>New pharmacies are created on the PharmAxis web app.</LabelText>
          </View>
        ) : staffStep === "login" || !staffEmail ? (
          <View style={{ gap: 12 }}>
            <Text style={{ color: colors.fg, fontSize: 15 }}>Enter the staff login your administrator gave you.</Text>
            <View style={{ flexDirection: "row", alignItems: "stretch" }}>
              <Input style={[s.input, { flex: 1, borderTopRightRadius: 0, borderBottomRightRadius: 0, fontFamily: "monospace" }]} placeholder="ivankayanja" placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} value={staffName} onChangeText={(v) => setStaffName(normaliseLoginName(v))} accessibilityLabel="Staff login" returnKeyType="next" onSubmitEditing={() => toStaffEmail(staffName) && setStaffStep("pin")} />
              <View style={{ justifyContent: "center", paddingHorizontal: 12, borderWidth: 1, borderLeftWidth: 0, borderColor: colors.outline, borderTopRightRadius: radius.sm, borderBottomRightRadius: radius.sm, backgroundColor: colors.surface2 }}>
                <Text style={{ color: colors.muted, fontFamily: "monospace", fontSize: 13 }}>@{STAFF_EMAIL_DOMAIN}</Text>
              </View>
            </View>
            <Button title="Continue" onPress={() => setStaffStep("pin")} disabled={!toStaffEmail(staffName)} />
          </View>
        ) : (
          <View style={{ gap: 18 }}>
            <View style={{ alignItems: "center", gap: 4 }}>
              <Text style={{ color: colors.fg, fontSize: 20, fontWeight: "500" }}>{remembered?.name ? `Welcome back, ${remembered.name.split(" ")[0]}` : "Enter your PIN"}</Text>
              <Text style={{ color: colors.muted, fontFamily: "monospace", fontSize: 13 }}>{staffEmail}</Text>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => { void forgetStaff(); setRemembered(null); setStaffName(""); setStaffStep("login"); setPin(""); setError(null); }}>
                <Text style={{ color: colors.accent, fontWeight: "600", marginTop: 4 }}>{remembered ? "Not you?" : "Change login"}</Text>
              </Pressable>
            </View>
            <PinPad pin={pin} onChange={setPin} busy={busy} />
            <LabelText style={[s.small, { textAlign: "center" }]}>Forgot your PIN? Ask your administrator to set a new one.</LabelText>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
