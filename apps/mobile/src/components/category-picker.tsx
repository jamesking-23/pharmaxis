import { useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { parseDbError } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Modal } from "@/components/keyboard-modal";
import { Dropdown } from "@/components/pickers";
import { Button, s } from "@/components/ui";
import { colors, radius } from "@/lib/theme";

const NEW = "__new__";
type Cat = { id: string; name: string };

/**
 * Required category picker. The list ends with "+ New category…", which creates the
 * category on the spot and selects it.
 */
export function CategoryPicker({ value, onChange, label = "Category *" }: { value: string; onChange: (id: string) => void; label?: string }) {
  const { org } = useSession();
  const insets = useSafeAreaInsets();
  const [cats, setCats] = useState<Cat[]>([]);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!org) return;
    void supabase.from("product_categories").select("id, name").eq("org_id", org.id).eq("status", "active").order("name").then(({ data }) => {
      if (data) setCats(data);
    });
  }, [org]);

  const create = async () => {
    const name = draft.trim().replace(/\s+/g, " ");
    if (!org || name.length < 2) { setError("Enter a category name (at least 2 letters)."); return; }
    setBusy(true); setError(null);
    const found = cats.find((c) => c.name.toLowerCase() === name.toLowerCase());
    let row: Cat | null = found ?? null;
    if (!row) {
      const { data, error: e } = await supabase.from("product_categories").insert({ org_id: org.id, name }).select("id, name").single();
      if (e) {
        // Someone else may have just added it: use theirs.
        const again = await supabase.from("product_categories").select("id, name").eq("org_id", org.id).ilike("name", name.replace(/[%_\\]/g, "\\$&")).limit(1);
        row = again.data?.[0] ?? null;
        if (!row) { setBusy(false); setError(/row-level/.test(e.message) ? "You don't have permission to add categories." : parseDbError(e).message); return; }
      } else row = data;
    }
    setCats((c) => (c.some((x) => x.id === row!.id) ? c : [...c, row!].sort((a, b) => a.name.localeCompare(b.name))));
    onChange(row.id);
    setBusy(false); setDraft(""); setAdding(false);
  };

  const options = [
    { value: "", label: "Choose a category…" },
    ...cats.map((c) => ({ value: c.id, label: c.name })),
    { value: NEW, label: "+ New category…" },
  ];

  return (
    <>
      <Dropdown label={label} value={value} options={options} onChange={(v) => { if (v === NEW) { setAdding(true); setError(null); } else onChange(v); }} />
      <Modal visible={adding} transparent animationType="slide" onRequestClose={() => setAdding(false)} statusBarTranslucent>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.32)" }} onPress={() => setAdding(false)} accessibilityLabel="Close" />
        <View style={{ backgroundColor: colors.bgRaised, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, padding: 16, paddingBottom: insets.bottom + 16, gap: 12 }}>
          <Text style={{ fontSize: 20, fontWeight: "500", color: colors.fg }}>New category</Text>
          <TextInput style={s.input} placeholder="e.g. Antibiotics" placeholderTextColor={colors.muted} value={draft} onChangeText={setDraft}
            autoFocus autoCapitalize="words" returnKeyType="done" onSubmitEditing={() => void create()} accessibilityLabel="New category name" />
          {error ? <Text style={{ color: colors.danger, fontSize: 14 }}>{error}</Text> : null}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}><Button title="Cancel" variant="secondary" onPress={() => setAdding(false)} /></View>
            <View style={{ flex: 1 }}><Button title="Add category" onPress={() => void create()} loading={busy} disabled={!draft.trim()} /></View>
          </View>
        </View>
      </Modal>
    </>
  );
}
