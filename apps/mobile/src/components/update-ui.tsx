import { Pressable, ScrollView, Switch, Text, View } from "react-native";
import { Modal } from "@/components/keyboard-modal";
import { colors, fmtDate } from "@/lib/theme";
import { Button, Card, s } from "@/components/ui";
import { currentBuild, currentVersion, useUpdates } from "@/lib/updates";
import { formatBytes, type AvailableUpdate } from "@/lib/update-feed";

function when(iso: string | null) {
  return iso ? fmtDate(iso) : "";
}

function Notes({ update }: { update: AvailableUpdate }) {
  const lines = update.notes.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 8);
  if (!lines.length) return null;
  return (
    <ScrollView style={{ maxHeight: 160 }}>
      {lines.map((l, i) => <Text key={i} style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>{l}</Text>)}
    </ScrollView>
  );
}

function ProgressBar({ value }: { value: number }) {
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.line, overflow: "hidden" }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}>
      <View style={{ width: `${Math.max(2, Math.round(value * 100))}%`, height: 8, backgroundColor: colors.teal }} />
    </View>
  );
}

/** The action area shared by the prompt and the settings card. */
function UpdateActions() {
  const { state, download, install, check, auto, silent } = useUpdates();
  switch (state.kind) {
    case "available":
      return <Button title={`Download update · ${formatBytes(state.update.apkSize)}`} onPress={() => void download()} />;
    case "downloading":
      return (
        <View style={{ gap: 6 }}>
          <ProgressBar value={state.progress} />
          <Text style={s.small}>Downloading… {Math.round(state.progress * 100)}% of {formatBytes(state.update.apkSize)}. You can leave this screen or close the app: the download carries on and shows in your notifications.</Text>
          {state.note ? <Text style={[s.small, { color: colors.warning }]}>{state.note}</Text> : null}
        </View>
      );
    case "ready":
      return (
        <View style={{ gap: 6 }}>
          <Button title="Install update" onPress={() => void install()} />
          <Text style={s.small}>{auto && silent ? "It will also install by itself the next time PharmAxis is left in the background for a couple of minutes with no sale in progress." : "Android will ask you to confirm. Your data and sign-in are kept."}</Text>
        </View>
      );
    case "error":
      return (
        <View style={{ gap: 8 }}>
          <Text style={{ color: colors.danger, fontSize: 13 }}>{state.message}</Text>
          <Button title={state.update ? "Try again" : "Check again"} variant="secondary" onPress={() => void (state.update ? download() : check())} />
        </View>
      );
    default:
      return null;
  }
}

/** Appears when an automatic check finds a new version (once per version). */
export function UpdatePrompt() {
  const { prompt, state, dismiss } = useUpdates();
  const update = prompt ?? null;
  const visible = !!update && (state.kind === "available" || state.kind === "ready");
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={dismiss}>
      <Pressable style={{ flex: 1, backgroundColor: "rgba(20,44,67,0.45)" }} onPress={dismiss} accessibilityLabel="Later" />
      {update ? (
        <View style={{ backgroundColor: colors.white, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 20, gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 10, backgroundColor: colors.teal, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: colors.white, fontWeight: "800", fontSize: 18 }}>↑</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 17, fontWeight: "700", color: colors.navy }}>A new version of PharmAxis is ready</Text>
              <Text style={s.small}>Version {update.version} (build {update.build}) · {when(update.publishedAt)} · you have build {currentBuild}</Text>
            </View>
          </View>
          <Notes update={update} />
          <UpdateActions />
          <Button title="Later" variant="secondary" onPress={dismiss} />
        </View>
      ) : null}
    </Modal>
  );
}

/** Settings → App updates. */
export function UpdatesCard() {
  const { state, check, openReleasesPage, auto, setAuto, silent, applied } = useUpdates();
  const update = "update" in state ? state.update : undefined;
  return (
    <Card>
      <Text style={s.title}>App updates</Text>
      <Text style={s.small}>Installed: version {currentVersion} (build {currentBuild})</Text>
      {applied ? <Text style={[s.small, { color: colors.success }]}>Updated automatically from build {applied.from} on {when(applied.at)}</Text> : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 4 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: "700", color: colors.navy }}>Update automatically</Text>
          <Text style={s.small}>{!auto
            ? "Off. New versions are offered for you to install."
            : silent
              ? "New versions download quietly and install while PharmAxis is in the background, never during a sale. You keep working; the next time you open the app it is up to date."
              : "On. After you install one update here, this phone can install the next ones by itself in the background (Android 12 or newer)."}</Text>
        </View>
        <Switch testID="auto-update-toggle" accessibilityLabel="Update automatically" value={auto} onValueChange={setAuto} trackColor={{ true: colors.teal, false: colors.line }} thumbColor={colors.white} />
      </View>
      {state.kind === "up-to-date" ? <Text style={{ color: colors.success, fontWeight: "600" }}>You have the latest version · checked {new Date(state.checkedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</Text> : null}
      {update ? (
        <View style={{ gap: 6, paddingVertical: 4 }}>
          <Text style={{ fontWeight: "700", color: colors.navy }}>Version {update.version} (build {update.build}) available</Text>
          <Text style={s.small}>Published {when(update.publishedAt)}</Text>
          <Notes update={update} />
        </View>
      ) : null}
      <UpdateActions />
      {state.kind !== "downloading" ? (
        <Button title={state.kind === "checking" ? "Checking…" : "Check for updates"} variant="secondary" loading={state.kind === "checking"} onPress={() => void check()} />
      ) : null}
      <Pressable onPress={openReleasesPage} accessibilityRole="link"><Text style={{ color: colors.teal, fontSize: 13, textAlign: "center", paddingTop: 4 }}>All releases</Text></Pressable>
    </Card>
  );
}
