import type { Category, ConceptMeta } from "./types";
import { FLAG_A } from "./flag-a";
import { FLAG_B } from "./flag-b";
import { SET_C } from "./set-c";
import { SET_D } from "./set-d";
import { SET_E } from "./set-e";
import { SET_F } from "./set-f";

/** Registry of every concept, in number order. */
export const CONCEPTS: ConceptMeta[] = [...FLAG_A, ...FLAG_B, ...SET_C, ...SET_D, ...SET_E, ...SET_F].sort((a, b) => a.num - b.num);

const ORDER: Category[] = ["Cinematic", "Minimal", "Editorial", "Dark premium", "Bright healthcare", "Typographic", "Immersive 3D", "Experimental", "Data & product", "Pharmaceutical", "Luxury", "Brand-native"];
/** Categories that have at least one concept. */
export const CATEGORIES: Category[] = ORDER.filter((c) => CONCEPTS.some((x) => x.category === c));
