import {
  BarChart3, Boxes, Compass, Landmark, LayoutDashboard, LifeBuoy, Lock, Pill, Route, ScanBarcode, Settings, ShieldCheck, Smartphone, Truck,
  UserCog, Users, WifiOff, type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  compass: Compass, dashboard: LayoutDashboard, pos: ScanBarcode, products: Pill, inventory: Boxes, purchasing: Truck, customers: Users,
  finance: Landmark, reports: BarChart3, compliance: ShieldCheck, staff: UserCog, settings: Settings, workflows: Route, android: Smartphone,
  offline: WifiOff, security: Lock, support: LifeBuoy,
};

export function ModuleIcon({ icon, className }: { icon: string; className?: string }) {
  const I = ICONS[icon] ?? Compass;
  return <I className={className} aria-hidden />;
}
