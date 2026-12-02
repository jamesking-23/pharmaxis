import type { Category, ConceptMeta } from "./types";
import { SET_A } from "./set-a";
import { SET_B } from "./set-b";
import { SET_C } from "./set-c";

export const CONCEPTS: ConceptMeta[] = [...SET_A, ...SET_B, ...SET_C].sort((a, b) => a.num - b.num);
const ORDER: Category[] = ["Minimal", "Futuristic", "Luxury", "Material", "Glass", "Editorial", "Data", "Healthcare", "Experimental", "Brand-native"];
export const CATEGORIES: Category[] = ORDER.filter((c) => CONCEPTS.some((x) => x.category === c));
