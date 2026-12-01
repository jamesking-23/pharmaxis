import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SessionProvider } from "@/lib/session";
import { colors } from "@/lib/theme";
import { UpdateProvider } from "@/lib/updates";
import { UpdatePrompt } from "@/components/update-ui";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <UpdateProvider>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerStyle: { backgroundColor: colors.navy }, headerTintColor: colors.white, contentStyle: { backgroundColor: colors.cloud } }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="product/[id]" options={{ title: "Product" }} />
          <Stack.Screen name="purchase/[id]" options={{ title: "Purchase order" }} />
          <Stack.Screen name="sale/[id]" options={{ title: "Sale details" }} />
        </Stack>
        <UpdatePrompt />
        </UpdateProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
