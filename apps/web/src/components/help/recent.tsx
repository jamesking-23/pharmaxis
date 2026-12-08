"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { History } from "lucide-react";
import { recentArticles } from "@/lib/help-client";

const subscribe = (cb: () => void) => { window.addEventListener("storage", cb); return () => window.removeEventListener("storage", cb); };
let cache: { key: string; value: string[] } = { key: "", value: [] };
const snapshot = () => { const v = recentArticles(); const key = v.join("|"); if (key !== cache.key) cache = { key, value: v }; return cache.value; };
const empty: string[] = [];

/** Articles this browser opened recently (kept on this device only). */
export function RecentlyViewed({ articles }: { articles: { slug: string; title: string }[] }) {
  const slugs = useSyncExternalStore(subscribe, snapshot, () => empty);
  const items = slugs.map((s) => articles.find((a) => a.slug === s)).filter((a): a is { slug: string; title: string } => !!a).slice(0, 6);
  if (!items.length) return null;
  return (
    <section aria-labelledby="recent" className="mb-8">
      <h2 id="recent" className="eyebrow mb-2 flex items-center gap-1.5"><History className="size-3.5" aria-hidden />Recently viewed</h2>
      <ul className="flex flex-wrap gap-2">
        {items.map((a) => (
          <li key={a.slug}><Link href={`/help/article/${a.slug}`} className="inline-flex rounded-full border border-line bg-white px-3 py-1.5 text-sm text-ink-2 shadow-card hover:border-gold-500 hover:text-brand-700">{a.title}</Link></li>
        ))}
      </ul>
    </section>
  );
}
