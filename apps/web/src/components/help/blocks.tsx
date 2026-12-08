import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, Lightbulb, MonitorSmartphone, Ban, FlaskConical } from "lucide-react";
import { plainText, slugify, type HelpBlock } from "@pharmaxis/core/help-center";
import figures from "../../../public/help/figures.json";
import { cn } from "@/components/ui/cn";

const DIMS = figures as unknown as Record<string, [number, number]>;

/** Resolves a manual section/chapter number ("7.3", "18") to the Help article URL. */
export type SectionLinker = (n: string) => string | undefined;

/** Inline markup: **bold**, `code`, _italic_, and "Section 7.3" / "Chapter 18" references as links. */
export function RichText({ text, link }: { text: string; link?: SectionLinker }): ReactNode {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|(?<![\w])_[^_]+_(?![\w])|(?:Sections?|Chapters?) \d+(?:\.\d+)?)/g;
  let last = 0; let m: RegExpExecArray | null; let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("**")) out.push(<strong key={k++} className="font-semibold text-ink">{t.slice(2, -2)}</strong>);
    else if (t.startsWith("`")) out.push(<code key={k++} className="rounded bg-cloud px-1 py-0.5 font-mono text-[0.85em] text-brand-700">{t.slice(1, -1)}</code>);
    else if (t.startsWith("_")) out.push(<em key={k++}>{t.slice(1, -1)}</em>);
    else {
      const href = link?.(t.replace(/^\D+/, ""));
      out.push(href ? <Link key={k++} href={href} className="font-medium text-brand-700 underline decoration-gold-500/60 underline-offset-2 hover:decoration-brand-700">{t}</Link> : t);
    }
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}

const CALLOUT = {
  note: { label: "Note", icon: Info, cls: "border-brand-600 bg-brand-50 text-brand-800" },
  tip: { label: "Good practice", icon: Lightbulb, cls: "border-gold-500 bg-gold-50 text-gold-800" },
  warn: { label: "Important", icon: AlertTriangle, cls: "border-warning-600 bg-warning-50 text-warning-700" },
  diff: { label: "Web and Android", icon: MonitorSmartphone, cls: "border-info-600 bg-info-50 text-info-600" },
  example: { label: "Illustrative example", icon: FlaskConical, cls: "border-gold-600 bg-cloud text-gold-800" },
  gap: { label: "Not available in this version", icon: Ban, cls: "border-line-strong bg-cloud text-ink-2" },
  verify: { label: "How to verify", icon: CheckCircle2, cls: "border-brand-500 bg-paper text-brand-700" },
} as const;

/** Bullets use two leading spaces per nesting level (from the manual exporter). */
function BulletList({ items, link }: { items: string[]; link?: SectionLinker }) {
  return (
    <ul className="my-3 space-y-1.5">
      {items.map((raw, i) => {
        const depth = (raw.match(/^ */)?.[0].length ?? 0) / 2;
        return (
          <li key={i} className="flex gap-2.5 text-[0.9375rem] leading-relaxed text-ink-2" style={{ marginLeft: `${depth * 1.25}rem` }}>
            <span className="mt-[0.6rem] size-1.5 shrink-0 rounded-full bg-gold-500" aria-hidden />
            <span><RichText text={raw.trim()} link={link} /></span>
          </li>
        );
      })}
    </ul>
  );
}

export function HelpBlocks({ blocks, link, figureNumber = { n: 0 } }: { blocks: HelpBlock[]; link?: SectionLinker; figureNumber?: { n: number } }) {
  return (
    <div className="help-prose">
      {blocks.map((b, i) => {
        switch (b.t) {
          case "lead":
            return <p key={i} className="mb-4 text-[1.0625rem] leading-relaxed text-ink-2"><RichText text={b.text} link={link} /></p>;
          case "p":
            return <p key={i} className="my-3 text-[0.9375rem] leading-relaxed text-ink-2"><RichText text={b.text} link={link} /></p>;
          case "h3":
            return <h3 key={i} id={slugify(b.text)} className="mt-8 mb-2 scroll-mt-24 text-lg font-bold tracking-tight text-ink">{b.text}</h3>;
          case "bullets":
            return <BulletList key={i} items={b.items} link={link} />;
          case "steps":
            return (
              <ol key={i} className="my-4 space-y-2.5">
                {b.items.map((s, j) => (
                  <li key={j} className="flex gap-3 text-[0.9375rem] leading-relaxed text-ink-2">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-forest-900 text-xs font-bold text-ivory">{j + 1}</span>
                    <span className="pt-0.5"><RichText text={s} link={link} /></span>
                  </li>
                ))}
              </ol>
            );
          case "callout": {
            const c = CALLOUT[b.kind] ?? CALLOUT.note;
            const Icon = c.icon;
            return (
              <aside key={i} className={cn("my-4 rounded-lg border-l-[3px] px-4 py-3", c.cls)}>
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide"><Icon className="size-3.5" aria-hidden />{b.title ? `${c.label} — ${b.title}` : c.label}</p>
                {b.lines.every((l) => l.startsWith("- "))
                  ? <BulletList items={b.lines.map((l) => l.slice(2))} link={link} />
                  : b.lines.map((l, j) => l.startsWith("- ")
                    ? <p key={j} className="mt-1 pl-3 text-sm leading-relaxed text-ink-2">• <RichText text={l.slice(2)} link={link} /></p>
                    : <p key={j} className="mt-1 text-sm leading-relaxed text-ink-2"><RichText text={l} link={link} /></p>)}
              </aside>
            );
          }
          case "fig": {
            const [w, h] = DIMS[b.name] ?? [1280, 800];
            const n = ++figureNumber.n;
            return (
              <figure key={i} className="my-6 overflow-hidden rounded-xl border border-line bg-white shadow-card">
                <a href={`/help/img/${b.name}.webp`} target="_blank" rel="noreferrer" className="block bg-cloud" title="Open full size">
                  <Image src={`/help/img/${b.name}.webp`} alt={plainText(b.caption)} width={w} height={h} className="h-auto w-full" sizes="(min-width: 1024px) 760px, 100vw" />
                </a>
                <figcaption className="border-t border-line px-4 py-3">
                  <p className="text-sm text-ink-2"><span className="font-bold text-brand-700">Figure {n}. </span><RichText text={b.caption} link={link} /></p>
                  {b.keys.length > 0 && (
                    <ol className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
                      {b.keys.map((k, j) => (
                        <li key={j} className="flex gap-2 text-[0.8125rem] leading-snug text-ink-2">
                          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#d9541e] text-[0.7rem] font-bold text-white" aria-label={`Marker ${j + 1}`}>{j + 1}</span>
                          <span><RichText text={k} link={link} /></span>
                        </li>
                      ))}
                    </ol>
                  )}
                </figcaption>
              </figure>
            );
          }
          case "table": {
            const head = b.headers.some((x) => x.trim());
            return (
              <div key={i} className="my-4 overflow-x-auto rounded-lg border border-line">
                <table className="w-full min-w-[32rem] text-left text-sm">
                  {head && <thead className="bg-cloud"><tr>{b.headers.map((x, j) => <th key={j} className="px-3 py-2 text-xs font-bold uppercase tracking-wide text-ink-2">{x}</th>)}</tr></thead>}
                  <tbody className="divide-y divide-line bg-white">
                    {b.rows.map((r, j) => (
                      <tr key={j} id={slugify(plainText(r[0] ?? ""))} className="scroll-mt-24 align-top target:bg-gold-50">
                        {r.map((c, x) => <td key={x} className={cn("px-3 py-2 leading-relaxed text-ink-2", x === 0 && "font-semibold text-ink")}><RichText text={c} link={link} /></td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }
        }
      })}
    </div>
  );
}
