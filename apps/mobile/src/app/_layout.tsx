import { Stack, router, type ErrorBoundaryProps } from "expo-router";
import { KeyboardAvoidingView, Pressable, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SessionProvider } from "@/lib/session";
import { colors } from "@/lib/theme";
import { UpdateProvider } from "@/lib/updates";
import { UpdatePrompt } from "@/components/update-ui";
import { IdleLock } from "@/components/idle-lock";
import { TourProvider } from "@/lib/tour";
import { HelpHeaderButton } from "@/components/help";
import { useBottomInset } from "@/lib/insets";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppShell />
    </SafeAreaProvider>
  );
}

function AppShell() {
  // Every screen ends above the Android navigation bar (three-button bars are ~48 dp tall).
  const bottomInset = useBottomInset();
  return (
    <>
      <SessionProvider>
        <UpdateProvider>
        <StatusBar style="dark" />
        <IdleLock>
        {/* Edge-to-edge Android does not resize the window for the keyboard: pad every screen instead. */}
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <TourProvider>
        <Stack screenOptions={{ headerRight: () => <HelpHeaderButton />, headerStyle: { backgroundColor: colors.bg }, headerTintColor: colors.fg, headerShadowVisible: false, headerTitleStyle: { fontWeight: "600" }, contentStyle: { backgroundColor: colors.bg, paddingBottom: bottomInset } }}>
          {/* The tab screens leave room for the navigation bar themselves (tabs/_layout.tsx). */}
          <Stack.Screen name="(tabs)" options={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="product/[id]" options={{ title: "Product" }} />
          <Stack.Screen name="product/new" options={{ title: "Add product" }} />
          <Stack.Screen name="product/edit" options={{ title: "Edit product" }} />
          <Stack.Screen name="price-variations" options={{ title: "Price variations" }} />
          <Stack.Screen name="purchase/[id]" options={{ title: "Purchase order" }} />
          <Stack.Screen name="purchase/new" options={{ title: "New purchase order" }} />
          <Stack.Screen name="sale/[id]" options={{ title: "Sale details" }} />
          <Stack.Screen name="customers" options={{ title: "Customers" }} />
          <Stack.Screen name="customer/[id]" options={{ title: "Customer" }} />
          <Stack.Screen name="prescriptions" options={{ title: "Prescriptions" }} />
          <Stack.Screen name="prescription/[id]" options={{ title: "Prescription" }} />
          <Stack.Screen name="suppliers" options={{ title: "Suppliers" }} />
          <Stack.Screen name="supplier/[id]" options={{ title: "Supplier" }} />
          <Stack.Screen name="finance" options={{ title: "Finance" }} />
          <Stack.Screen name="reports" options={{ title: "Business report" }} />
          <Stack.Screen name="report-tables" options={{ title: "Report tables" }} />
          <Stack.Screen name="receivables" options={{ title: "Receivables" }} />
          <Stack.Screen name="compliance" options={{ title: "Compliance" }} />
          <Stack.Screen name="branches" options={{ title: "Branches" }} />
          <Stack.Screen name="staff" options={{ title: "Staff" }} />
          <Stack.Screen name="import" options={{ title: "Import stock list" }} />
          <Stack.Screen name="settings" options={{ title: "Settings" }} />
          <Stack.Screen name="devices" options={{ title: "Devices" }} />
          <Stack.Screen name="approvals" options={{ title: "Approvals" }} />
          <Stack.Screen name="scan" options={{ title: "Scan barcode" }} />
          <Stack.Screen name="orders" options={{ title: "Purchase Orders" }} />
          <Stack.Screen name="alerts" options={{ title: "Expiry & stock alerts" }} />
          <Stack.Screen name="sales" options={{ title: "Sales history" }} />
          <Stack.Screen name="stocktakes" options={{ title: "Stocktake" }} />
          <Stack.Screen name="cash" options={{ title: "Cash & Till" }} />
          <Stack.Screen name="help/index" options={{ title: "Help & Support", headerRight: undefined }} />
          <Stack.Screen name="help/module/[id]" options={{ title: "Help", headerRight: undefined }} />
          <Stack.Screen name="help/article/[slug]" options={{ title: "Help", headerRight: undefined }} />
          <Stack.Screen name="help/troubleshooting" options={{ title: "Troubleshooting", headerRight: undefined }} />
          <Stack.Screen name="help/report" options={{ title: "Report a problem", headerRight: undefined }} />
          <Stack.Screen name="help/requests" options={{ title: "My requests", headerRight: undefined }} />
          <Stack.Screen name="help/request/[id]" options={{ title: "Request", headerRight: undefined }} />
        </Stack>
        </TourProvider>
        </KeyboardAvoidingView>
        </IdleLock>
        <UpdatePrompt />
        </UpdateProvider>
      </SessionProvider>
    </>
  );
}

/** A screen that throws shows this instead of closing the app. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12, backgroundColor: colors.bg }}>
      <Text style={{ fontSize: 20, fontWeight: "600", color: colors.fg }}>Something went wrong on this screen</Text>
      <Text style={{ color: colors.muted, textAlign: "center" }}>{error.message}</Text>
      <Pressable accessibilityRole="button" onPress={() => void retry()} style={{ minHeight: 48, paddingHorizontal: 24, borderRadius: 24, backgroundColor: colors.accent, justifyContent: "center" }}>
        <Text style={{ color: colors.onAccent, fontWeight: "700" }}>Try again</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.dismissTo("/(tabs)")} style={{ minHeight: 44, justifyContent: "center" }}>
        <Text style={{ color: colors.accent, fontWeight: "600" }}>Go to Home</Text>
      </Pressable>
    </View>
  );
}
