import { artToCssUrl, FESTIVE_ART, FESTIVE_SET, HOLIDAY_PHASES, type FestiveArtName } from "@pharmaxis/core";

/*
 * One stylesheet for every festive decoration outside the greeting banner: garland, title hat,
 * card ornaments, empty-state pictures, background flakes and the eyebrow wish. Every rule hangs
 * off html[data-holiday="<phase>"], so with the theme off none of it applies (positions live in
 * globals.css). Built once on the server from the shared art in @pharmaxis/core.
 */
const url = (n: FestiveArtName) => artToCssUrl(FESTIVE_ART[n]);

function skyLayers(names: FestiveArtName[]) {
  let x = 17;
  const rnd = () => (x = (x * 9301 + 49297) % 233280) / 233280;
  const spots = Array.from({ length: 22 }, (_, i) => {
    const edge = i % 2 === 0;
    const left = edge ? (i % 4 === 0 ? 0.5 + rnd() * 3.5 : 96 + rnd() * 3) : 6 + rnd() * 88;
    return { name: names[i % names.length]!, left, top: 4 + rnd() * 92, size: 12 + Math.round(rnd() * 12) };
  });
  return {
    image: spots.map((s) => url(s.name)).join(","),
    position: spots.map((s) => `${s.left.toFixed(1)}% ${s.top.toFixed(1)}%`).join(","),
    size: spots.map((s) => `${s.size}px ${s.size}px`).join(","),
  };
}

function css() {
  return HOLIDAY_PHASES.map((ph) => {
    const set = FESTIVE_SET[ph];
    const h = `html[data-holiday="${ph}"]`;
    const g = FESTIVE_ART[set.garland];
    const gh = Math.min(44, g.h);
    const sky = skyLayers(set.sky);
    return [
      `${h} main::before{background-image:${url(set.garland)};background-size:${Math.round((g.w * gh) / g.h)}px ${gh}px}`,
      `${h} [data-page-title]::before{background-image:${url(set.hat)}}`,
      `${h} [data-festive-eyebrow]::after{content:" · ${set.eyebrow}"}`,
      ...set.cards.map((n, i) => `${h} .stat-card:nth-child(4n+${i + 1} of .stat-card) .festive-orn{background-image:${url(n)}}`),
      ...set.empty.map((n, i) => `${h} .festive-empty[data-orn="${i}"]{background-image:${url(n)}}`),
      `${h} .festive-sky{background-image:${sky.image};background-position:${sky.position};background-size:${sky.size}}`,
      ph === "christmas" ? `${h} .festive-snow{background-image:${url("snowCap")}}` : "",
    ].join("\n");
  }).join("\n");
}

const CSS = css();

export function FestiveStyles() {
  return <style id="festive-styles" dangerouslySetInnerHTML={{ __html: CSS }} />;
}
