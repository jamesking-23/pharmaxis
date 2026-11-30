import type { ComponentType } from "react";

export type Category =
  | "Cinematic" | "Minimal" | "Editorial" | "Dark premium" | "Bright healthcare" | "Typographic"
  | "Immersive 3D" | "Experimental" | "Data & product" | "Pharmaceutical" | "Luxury" | "Brand-native";

export interface ConceptMeta {
  id: string; // "c01"
  num: number;
  name: string;
  category: Category;
  desc: string;
  palette: string[]; // 4–5 swatches shown in gallery and compare
  type: { display: string; body: string };
  hero: string;
  nav: string;
  motion: string;
  /** Background colour behind the concept (used for thumbnails and frames). */
  bg: string;
  Component: ComponentType;
}
