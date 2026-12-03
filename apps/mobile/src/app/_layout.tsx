import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SessionProvider } from "@/lib/session";
import { colors } from "@/lib/theme";
import { UpdateProvider } from "@/lib/updates";
import { UpdatePrompt } from "@/components/update-ui";
import { IdleLock } from "@/components/idle-lock";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <UpdateProvider>
        <StatusBar style="dark" />
        <IdleLock>
        <Stack screenOptions={{ headerStyle: { backgroundColor: colors.bg }, headerTintColor: colors.fg, headerShadowVisible: false, headerTitleStyle: { fontWeight: "600" }, contentStyle: { backgroundColor: colors.bg } }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="product/[id]" options={{ title: "Product" }} />
          <Stack.Screen name="product/new" options={{ title: "Add product" }} />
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
          <Stack.Screen name="roles" options={{ title: "Roles" }} />
          <Stack.Screen name="settings" options={{ title: "Settings" }} />
          <Stack.Screen name="devices" options={{ title: "Devices" }} />
          <Stack.Screen name="approvals" options={{ title: "Approvals" }} />
          <Stack.Screen name="scan" options={{ title: "Scan barcode" }} />
          <Stack.Screen name="orders" options={{ title: "Purchase Orders" }} />
          <Stack.Screen name="alerts" options={{ title: "Expiry & stock alerts" }} />
          <Stack.Screen name="sales" options={{ title: "Sales history" }} />
          <Stack.Screen name="stocktakes" options={{ title: "Stocktake" }} />
          <Stack.Screen name="cash" options={{ title: "Cash & Till" }} />
        </Stack>
        </IdleLock>
        <UpdatePrompt />
        </UpdateProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
