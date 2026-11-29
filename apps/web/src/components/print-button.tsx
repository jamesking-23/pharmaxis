"use client";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

export function PrintButton({ icon, label = "Print" }: { icon?: ReactNode; label?: string }) {
  return <Button variant="secondary" icon={icon} onClick={() => window.print()}>{label}</Button>;
}
