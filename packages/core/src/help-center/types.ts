/** A block of manual/help content. Text uses the manual's inline markup: **bold**, `code`, _italic_. */
export type HelpBlock =
  | { t: "p" | "lead" | "h3"; text: string }
  | { t: "steps" | "bullets"; items: string[] }
  | { t: "callout"; kind: "note" | "tip" | "warn" | "diff" | "example" | "gap" | "verify"; title: string; lines: string[] }
  | { t: "fig"; name: string; caption: string; keys: string[] }
  | { t: "table"; headers: string[]; rows: string[][] };

export interface ManualSection { number: string; title: string; blocks: HelpBlock[] }
export interface ManualChapter { number: string; title: string; intro: HelpBlock[]; sections: ManualSection[] }

export type HelpPlatform = "web" | "android";

export interface HelpModule {
  id: string;
  title: string;
  description: string;
  /** Icon key; web maps it to a lucide icon, Android to its own icon set. */
  icon: string;
  /** Manual chapters whose sections become this module's articles. */
  chapters: string[];
  /** Web route prefixes that belong to this module (for contextual help). */
  webRoutes: string[];
  /** Android screen paths that belong to this module. */
  androidRoutes: string[];
  /** Grouping on the Help home page. */
  group: "operations" | "management" | "platform" | "basics";
}

export interface HelpArticle {
  slug: string;
  module: string;
  title: string;
  summary: string;
  /** Manual section number, e.g. "7.3". Empty for content that is not in the manual. */
  manual: string;
  blocks: HelpBlock[];
  keywords: string[];
  /** Guided tours that demonstrate this article on the real screens. */
  tours: string[];
  source: "manual" | "managed";
  /** Set when a help editor marked it outdated. */
  outdated?: string | null;
  updatedAt?: string | null;
}

export interface HelpFaq { id: string; question: string; answer: string; module: string }
export interface HelpIssue { id: string; problem: string; answer: string; module: string; category: SupportCategory }
export interface GlossaryTerm { term: string; meaning: string }

export type SupportCategory =
  | "error_message" | "not_working" | "wrong_figures" | "cannot_find" | "slow" | "sign_in" | "sync_offline"
  | "printing" | "android_app" | "how_to" | "account_billing" | "other";

export interface TourStep {
  /** `data-tour` value of the element to highlight on web. Omit for an introduction step. */
  target?: string;
  title: string;
  body: string;
  /** Android: the screen this step refers to (the guide opens it). */
  screen?: string;
}

export interface HelpTour {
  id: string;
  title: string;
  module: string;
  platform: HelpPlatform;
  /** Where the tour starts. */
  route: string;
  /** Article that explains the task in full. */
  article: string;
  /** Permission needed to use the screen; users without it are told before starting. */
  needs?: string[];
  steps: TourStep[];
}
