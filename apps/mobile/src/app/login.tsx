import { useState } from "react";
import { KeyboardAvoidingView, Platform, Text, TextInput, View } from "react-native";
import { Redirect } from "expo-router";
import { parseDbError } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { colors } from "@/lib/theme";
import { Banner, Button, s } from "@/components/ui";

export default function Login() {
  const { session, refresh } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (session) return <Redirect href="/" />;
  const submit = async () => {
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (e) setError(e.message === "Invalid login credentials" ? "Incorrect email or password." : parseDbError(e).message);
    else {
      await supabase.rpc("accept_pending_invitations");
      await refresh();
    }
    setBusy(false);
  };
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: colors.navy, justifyContent: "center", padding: 24 }}>
      <Text style={{ color: colors.white, fontSize: 28, fontWeight: "700" }}>PharmAxis</Text>
      <Text style={{ color: "rgba(255,255,255,0.7)", marginTop: 6, marginBottom: 28 }}>Run smarter. Control better. Grow stronger.</Text>
      <View style={{ backgroundColor: colors.white, borderRadius: 12, padding: 18, gap: 12 }}>
        {error ? <Banner text={error} tone="danger" /> : null}
        <TextInput style={s.input} placeholder="Email" autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} accessibilityLabel="Email" />
        <TextInput style={s.input} placeholder="Password" secureTextEntry autoComplete="password" value={password} onChangeText={setPassword} accessibilityLabel="Password" />
        <Button title="Sign in" onPress={submit} loading={busy} disabled={!email || !password} />
        <Text style={s.small}>New pharmacies and staff accounts are created on the PharmAxis web app.</Text>
      </View>
    </KeyboardAvoidingView>
  );
}
