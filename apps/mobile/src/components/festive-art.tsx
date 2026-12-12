import { View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle, Path, Rect, Text as SvgText } from "react-native-svg";
import { FESTIVE_ART, FESTIVE_SET, type ArtShape, type FestiveArtName, type HolidaySeason } from "@pharmaxis/core";

/** Native drawing of a shared festive art (same pictures as the web app). */
export function ArtView({ name, width, height, style }: { name: FestiveArtName; width: number; height?: number; style?: StyleProp<ViewStyle> }) {
  const art = FESTIVE_ART[name];
  const h = height ?? (width * art.h) / art.w;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={style}>
      <Svg width={width} height={h} viewBox={`0 0 ${art.w} ${art.h}`}>
        {art.shapes.map((sh, i) => shape(sh, i))}
      </Svg>
    </View>
  );
}

function shape(sh: ArtShape, key: number) {
  if (sh.k === "t") return <SvgText key={key} x={sh.x} y={sh.y} fontSize={sh.size} fill={sh.f} fontWeight={String(sh.weight ?? 400) as "400"} textAnchor="middle" transform={sh.tf}>{sh.text}</SvgText>;
  const paint = { fill: sh.f ?? "none", stroke: sh.s, strokeWidth: sh.s ? (sh.w ?? 1) : undefined, opacity: sh.o, transform: sh.tf };
  if (sh.k === "p") return <Path key={key} d={sh.d} {...paint} strokeLinecap={sh.cap ?? "round"} strokeLinejoin="round" strokeDasharray={sh.dash} />;
  if (sh.k === "c") return <Circle key={key} cx={sh.cx} cy={sh.cy} r={sh.r} {...paint} />;
  return <Rect key={key} x={sh.x} y={sh.y} width={sh.width} height={sh.height} rx={sh.rx} {...paint} />;
}

/** Edge-to-edge garland strip for the top of a screen. */
export function FestiveGarland({ season, height = 30 }: { season: HolidaySeason; height?: number }) {
  const name = FESTIVE_SET[season].garland;
  const art = FESTIVE_ART[name];
  const tileW = (art.w * height) / art.h;
  return (
    <View testID="festive-garland" pointerEvents="none" style={{ height, overflow: "hidden", flexDirection: "row", marginHorizontal: -16 }}>
      {Array.from({ length: Math.ceil(520 / tileW) }, (_, i) => <ArtView key={i} name={name} width={tileW} height={height} />)}
    </View>
  );
}

/** Corner ornament for a KPI tile (index picks one of the phase's four). */
export function FestiveOrnament({ season, index, size = 30 }: { season: HolidaySeason; index: number; size?: number }) {
  return <ArtView name={FESTIVE_SET[season].cards[index % 4]!} width={size} style={{ position: "absolute", right: 10, bottom: 10 }} />;
}
