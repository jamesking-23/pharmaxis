import type { Metadata, Viewport } from "next";
import "@fontsource-variable/manrope";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/cormorant-garamond/500-italic.css";
import "./globals.css";
import { ToastProvider } from "@/components/ui/toast";
import { ServiceWorkerRegistration } from "@/components/sw-register";
import { PickerOpener } from "@/components/picker-opener";

export const metadata: Metadata = {
  title: { default: "PharmAxis", template: "%s · PharmAxis" },
  description: "Pharmacy operating system: sales, inventory, purchasing, dispensing, finance and compliance in one platform.",
  applicationName: "PharmAxis",
  manifest: "/manifest.webmanifest",
  icons: { icon: [{ url: "/favicon.ico", sizes: "48x48" }, { url: "/icon.svg", type: "image/svg+xml" }], apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "PharmAxis", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#0B2E24",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <ToastProvider>{children}</ToastProvider>
        <ServiceWorkerRegistration />
        <PickerOpener />
      </body>
    </html>
  );
}
