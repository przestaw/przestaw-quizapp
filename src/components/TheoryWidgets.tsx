import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Polygon, Text as SvgText } from 'react-native-svg';
import { toggleSound, usePlayingSound } from '../audio/sounds';
import { useT } from '../i18n';
import { useAccent } from '../lib/settings';
import { colors, font, radius, spacing } from '@quiz/theme';

// Widżety kart Teorii: rejestr TYP -> komponent. Cała treść (tytuły, serie, sektory, wiersze, dźwięki) przychodzi
// w `params` z bazy (seed: content/theory_widgets_pl.json); komponenty znają tylko układ.

type Params = Record<string, any>;

/** Wykres słupkowy grup: `{title, max, series: [{name, color}], groups: [{label, values[]}], note}`. */
function BarChart({ p }: { p: Params }) {
  const series: { name: string; color: string }[] = p.series ?? [];
  const max: number = p.max || Math.max(1, ...(p.groups ?? []).flatMap((g: Params) => g.values));
  return (
    <View style={styles.chart}>
      {p.title ? <Text style={styles.chartTitle}>{p.title}</Text> : null}
      <View style={styles.legend}>
        {series.map((s) => (
          <View key={s.name} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: s.color }]} />
            <Text style={styles.dim}>{s.name}</Text>
          </View>
        ))}
      </View>
      {(p.groups ?? []).map((g: { label: string; values: number[] }) => (
        <View key={g.label} style={styles.rangeGroup}>
          <Text style={styles.rangeLabel}>{g.label}</Text>
          <View style={{ flex: 1, gap: 3 }}>
            {g.values.map((v, i) => (
              <View key={i} style={styles.rangeRow}>
                <View style={{ flex: 1 }}>
                  <View style={{ width: `${(v / max) * 100}%`, height: 12, backgroundColor: series[i]?.color ?? colors.text, borderRadius: 2 }} />
                </View>
                <Text style={styles.rangeValue}>{v}</Text>
              </View>
            ))}
          </View>
        </View>
      ))}
      {p.note ? <Text style={styles.note}>{p.note}</Text> : null}
    </View>
  );
}

// Kąt 0 = góra, rośnie zgodnie z ruchem wskazówek zegara.
const xy = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return [r * Math.sin(a), -r * Math.cos(a)] as const;
};
const pt = (deg: number, r: number) => xy(deg, r).map((n) => n.toFixed(1)).join(',');
const ring = (a1: number, a2: number, ri: number, ro: number) => {
  const large = a2 - a1 > 180 ? 1 : 0;
  return `M${pt(a1, ro)} A${ro},${ro} 0 ${large} 1 ${pt(a2, ro)} L${pt(a2, ri)} A${ri},${ri} 0 ${large} 0 ${pt(a1, ri)} Z`;
};

/**
 * Diagram sektorów kołowych: `{title, viewBox, aspectRatio, maxWidth, circle: {r, color}, rings: [{from, to, inner, outer, color}],
 * guides: {radius, lines: [kąt], rays: [kąt]}, shape: {points, color}, labels: [{text, x, y}], legend: [{label, detail, color}], note}`.
 */
function SectorDiagram({ p }: { p: Params }) {
  const g = p.guides ?? { radius: 0, lines: [], rays: [] };
  return (
    <View style={styles.chart}>
      {p.title ? <Text style={styles.chartTitle}>{p.title}</Text> : null}
      <View style={{ alignItems: 'center' }}>
        <Svg viewBox={p.viewBox} width="100%" style={{ maxWidth: p.maxWidth, aspectRatio: p.aspectRatio }}>
          {p.circle && <Circle r={p.circle.r} fill="none" stroke={p.circle.color} strokeWidth={5} strokeDasharray="14 12" opacity={0.55} />}
          {(p.rings ?? []).map((r: Params, i: number) => (
            <Path key={i} d={ring(r.from, r.to, r.inner, r.outer)} fill={r.color} />
          ))}
          <G stroke="#4A5A75" strokeWidth={2}>
            {(g.lines ?? []).map((d: number) => {
              const [x, y] = xy(d, g.radius);
              return <Line key={`l${d}`} x1={-x} y1={-y} x2={x} y2={y} />;
            })}
            {(g.rays ?? []).map((d: number) => {
              const [x, y] = xy(d, g.radius);
              return <Line key={`r${d}`} x1={0} y1={0} x2={x} y2={y} />;
            })}
          </G>
          {p.shape && <Polygon points={p.shape.points} fill={p.shape.color} />}
          {(p.labels ?? []).map((l: Params) => (
            <SvgText key={l.text} x={l.x} y={l.y} textAnchor="middle" fontSize={30} fontWeight="700" fill="#ECECF1">
              {l.text}
            </SvgText>
          ))}
        </Svg>
      </View>
      <View style={styles.sectorLegend}>
        {(p.legend ?? []).map((l: Params) => (
          <View key={l.label} style={styles.sectorItem}>
            <View style={[styles.dot, { backgroundColor: l.color }]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.sectorName}>{l.label}</Text>
              {l.detail ? <Text style={styles.sectorColor}>{String(l.detail).toUpperCase()}</Text> : null}
            </View>
          </View>
        ))}
      </View>
      {p.note ? <Text style={styles.note}>{p.note}</Text> : null}
    </View>
  );
}

type Token = { bar?: number; dot?: number; label?: string };

/** Wzór wiersza: znaki `pattern` tłumaczone przez `tokens` na kreskę (bar), kropkę (dot) albo etykietę. */
function Pattern({ pattern, tokens, color }: { pattern: string; tokens: Record<string, Token>; color: string }) {
  return (
    <View style={styles.pattern}>
      {[...pattern].map((ch, i) => {
        const tk = tokens[ch] ?? {};
        if (tk.label) {
          return (
            <Text key={i} style={styles.tokenLabel}>
              {tk.label}
            </Text>
          );
        }
        const dot = tk.dot != null;
        const size = dot ? tk.dot! : 12;
        return <View key={i} style={{ backgroundColor: color, height: size, width: dot ? size : tk.bar ?? 12, borderRadius: dot ? size / 2 : 2 }} />;
      })}
    </View>
  );
}

/** Lista dźwięków z odsłuchem: `{title, tokens, rows: [{pattern, soundId, label}], note}`. */
function SoundList({ p }: { p: Params }) {
  const t = useT();
  const accent = useAccent();
  const playing = usePlayingSound();
  return (
    <View style={styles.chart}>
      {p.title ? <Text style={styles.chartTitle}>{p.title}</Text> : null}
      {(p.rows ?? []).map((row: { pattern: string; soundId: number | null; label: string }, i: number) => {
        const on = row.soundId != null && playing === row.soundId;
        return (
          <View key={i} style={[styles.sigRow, i > 0 && styles.sigBorder]}>
            <Pressable
              onPress={() => row.soundId != null && toggleSound(row.soundId)}
              disabled={row.soundId == null}
              accessibilityRole="button"
              accessibilityLabel={`${t(on ? 'widget.stop' : 'widget.play')}: ${row.label}`}
              style={[styles.play, { borderColor: accent.accentText }, on && { backgroundColor: accent.fill }]}
            >
              <Text style={[styles.playIcon, { color: on ? accent.onFill : accent.accentText }]}>{on ? '■' : '▶'}</Text>
            </Pressable>
            <Pattern pattern={row.pattern} tokens={p.tokens ?? {}} color={colors.text} />
            <Text style={styles.sigLabel}>{row.label}</Text>
          </View>
        );
      })}
      {p.note ? <Text style={styles.note}>{p.note}</Text> : null}
    </View>
  );
}

const REGISTRY: Record<string, (props: { p: Params }) => React.JSX.Element> = {
  'bar-chart': BarChart,
  'sector-diagram': SectorDiagram,
  'sound-list': SoundList,
};

/** Widżet karty wg typu z bazy; nieznany typ = ostrzeżenie w trybie dev, nic w release. */
export function TheoryWidget({ kind, params }: { kind: string; params?: Params }) {
  const Widget = REGISTRY[kind];
  if (!Widget) {
    if (__DEV__) console.warn(`TheoryWidget: unknown widget type "${kind}"`);
    return null;
  }
  return <Widget p={params ?? {}} />;
}

const styles = StyleSheet.create({
  chart: { backgroundColor: colors.panel, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.sm },
  chartTitle: { color: colors.text, fontSize: font.sm, fontWeight: '700' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  swatch: { width: 10, height: 10, borderRadius: 2 },
  dim: { color: colors.textDim, fontSize: font.xs },
  note: { color: colors.textDim, fontSize: font.xs, lineHeight: 16 },
  rangeGroup: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.border },
  rangeLabel: { width: 84, color: colors.text, fontSize: font.xs },
  rangeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rangeValue: { width: 16, textAlign: 'right', color: colors.textDim, fontSize: 11, fontWeight: '600' },
  sectorLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  sectorItem: { width: '48.5%', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.panelAlt, borderRadius: radius.control, padding: 7 },
  dot: { width: 14, height: 14, borderRadius: 7 },
  sectorName: { color: colors.text, fontSize: 12.5, fontWeight: '700' },
  sectorColor: { color: colors.textDim, fontSize: 10.5, letterSpacing: 0.6 },
  sigRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  sigBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  play: { minWidth: 48, minHeight: 48, borderRadius: radius.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  playIcon: { fontSize: 14 },
  pattern: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5, width: 132 },
  tokenLabel: { color: colors.text, fontSize: 10, fontWeight: '600', backgroundColor: colors.panelAlt, paddingHorizontal: 6, paddingVertical: 4, borderRadius: 9 },
  sigLabel: { flex: 1, color: colors.text, fontSize: font.xs, lineHeight: 17 },
});
