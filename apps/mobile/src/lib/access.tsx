import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { accessBanner, type AccessBanner, type OrgAccess } from "@pharmaxis/core";
import { supabase } from "./supabase";
import { fetchCached } from "./cache";
import { useSession } from "./session";
import { Banner, Card } from "@/components/ui";
import { colors } from "./theme";

/** The pharmacy's access (trial, paid, ended, on hold), refreshed when the screen gains focus. Cached for offline use. */
export function useOrgAccess(): AccessBanner | null {
  const { org } = useSession();
  const [banner, setBanner] = useState<AccessBanner | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!org) return;
      let alive = true;
      fetchCached<OrgAccess | null>(`access:${org.id}`, async () => {
        const { data, error } = await supabase.rpc("my_org_access", { p_org: org.id });
        if (error) throw error;
        return data as unknown as OrgAccess;
      })
        .then((r) => alive && setBanner(accessBanner(r.value, org.timezone)))
        .catch(() => alive && setBanner(null));
      return () => {
        alive = false;
      };
    }, [org]),
  );
  return banner;
}

/** Trial countdown, renewal reminder or read-only notice. */
export function AccessNotice({ banner }: { banner: AccessBanner | null }) {
  if (!banner) return null;
  return (
    <View testID="access-notice" style={{ gap: 6 }}>
      <Banner tone={banner.tone} text={`${banner.title}. ${banner.body}`} />
      {banner.payment ? (
        <Card>
          <Text style={{ color: colors.fg, fontWeight: "700", marginBottom: 4 }}>How to pay</Text>
          <Text style={{ color: colors.fg, lineHeight: 20 }}>{banner.payment}</Text>
        </Card>
      ) : null}
    </View>
  );
}
