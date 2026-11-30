import type { ReactNode } from "react";
import { FloatingWhatsApp, Mark } from "../kit";
import { Anchors, ContactSection, FAQSection, PricingSection, SiteFooter, SiteNav, SolutionsSection } from "../parts";

type MarkProps = Parameters<typeof Mark>[0];

/** Common page frame: root class, anchors, nav, then the concept's own sections, then the shared tail. */
export function Page({ k, mark, children, navCta, navExtra, ctTitle, tail = true, before }: { k: string; mark: MarkProps; children: ReactNode; navCta?: string; navExtra?: ReactNode; ctTitle?: ReactNode; tail?: boolean; before?: ReactNode }) {
  return (
    <div className={`site ${k}`}>
      <Anchors />
      {before}
      <SiteNav mark={mark} cta={navCta}>{navExtra}</SiteNav>
      {children}
      {tail && <Tail k={k} ctTitle={ctTitle} />}
      <SiteFooter className={`${k}-ft`} mark={mark} />
      <FloatingWhatsApp className={`${k}-fwa`} />
    </div>
  );
}

export function Tail({ k, ctTitle }: { k: string; ctTitle?: ReactNode }) {
  return (
    <>
      <SolutionsSection className={`${k}-sec`} />
      <PricingSection className={`${k}-sec`} />
      <FAQSection className={`${k}-sec`} />
      <ContactSection className={`${k}-ct`} title={ctTitle} />
    </>
  );
}
