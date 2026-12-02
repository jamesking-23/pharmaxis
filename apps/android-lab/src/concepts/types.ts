import type { ComponentType } from "react";

export type Category = "Minimal" | "Futuristic" | "Luxury" | "Material" | "Glass" | "Editorial" | "Data" | "Healthcare" | "Experimental" | "Brand-native";

export interface ConceptMeta {
  id: string;
  num: number;
  name: string;
  category: Category;
  desc: string;
  palette: string[];
  type: { display: string; body: string };
  nav: string;
  layout: string;
  motion: string;
  scanner: string;
  bg: string;
  Component: ComponentType<{ still?: boolean }>;
}
