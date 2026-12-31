import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, AppState, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useIsFocused } from 'expo-router/react-navigation';
import Svg, { Circle, ClipPath, Defs, G, Image as SvgImage, Line, Path, Polygon, Polyline, Text as SvgText } from 'react-native-svg';
import { toggleSound, usePlayingSound } from '../audio/sounds';
import type { SoundRow, VectorPanel, WidgetKind, WidgetParams } from '../db/types';
import { getPanelImages } from '../learning';
import { useAsync } from '../lib/useAsync';
import { useT } from '../i18n';
import { lampColor, windowSegments } from '../lib/lightRhythm';
import { useAccent, useSettings } from '../lib/settings';
import { colors, font, radius, reading, spacing } from '@quiz/theme';
import { LayerScene } from './LayerScene';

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
function TimedPattern({ row, time }: { row: SoundRow; time: number | null }) {
  const { lang } = useSettings();
  const accent = useAccent();
  const t = useT();
  const spans = row.spans ?? [];
  const index = time == null ? -1 : spans.findIndex(([a, b]) => time >= a && time < b);
  return (
    <View style={{ flex: 1, gap: spacing.xs }}>
      <Text style={styles.sectorName}>{row.label}</Text>
      <View style={styles.pulses}>
        {spans.map(([a, b], i) => {
          const duration = Math.round((b - a) * 100) / 100;
          const progress = time == null ? 0 : Math.max(0, Math.min(1, (time - a) / (b - a)));
          return (
            <View key={i} style={[styles.pulse, { minWidth: Math.min(72, 20 + duration * 10) },
              i === index && { borderColor: accent.accentText, backgroundColor: accent.bar }]}>
              <View style={[styles.elapsed, { backgroundColor: accent.fill, width: `${progress * 100}%` }]} />
              <Text style={[styles.sectorName, { color: accent.onFill }]}>{lang === 'pl' ? String(duration).replace('.', ',') : duration} s</Text>
            </View>
          );
        })}
        <Text style={styles.dim}>{time == null ? t('widget.count', { n: spans.length })
          : index < 0 ? t('widget.gap') : t('widget.position', { i: index + 1, n: spans.length })}</Text>
      </View>
    </View>
  );
}

function SoundList({ p }: { p: WidgetParams['sound-list'] }) {
  const t = useT();
  const accent = useAccent();
  const playing = usePlayingSound();
  return (
    <View style={styles.chart}>
      {p.title ? <Text style={styles.chartTitle}>{p.title}</Text> : null}
      {p.rows.map((row, i) => {
        const on = row.soundId != null && playing.id === row.soundId;
        return (
          <View key={i} style={[styles.sigRow, i > 0 && styles.sigBorder]}>
            <Pressable
              onPress={() => row.soundId != null && toggleSound(row.soundId, !!row.spans)}
              disabled={row.soundId == null}
              accessibilityRole="button"
              accessibilityLabel={`${t(on ? 'widget.stop' : 'widget.play')}: ${row.label}`}
              style={[styles.play, { borderColor: accent.accentText }, on && { backgroundColor: accent.fill }]}
            >
              <Text style={[styles.playIcon, { color: on ? accent.onFill : accent.accentText }]}>{on ? '■' : '▶'}</Text>
            </Pressable>
            {row.spans ? <TimedPattern row={row} time={on ? playing.seconds : null} /> : (
              <>
                <Pattern pattern={row.pattern} tokens={p.tokens ?? {}} color={colors.text} />
                <Text style={styles.sigLabel}>{row.label}</Text>
              </>
            )}
          </View>
        );
      })}
      {p.note ? <Text style={styles.note}>{p.note}</Text> : null}
    </View>
  );
}

function FlowSteps({ p }: { p: WidgetParams['flow-steps'] }) {
  const accent = useAccent();
  return (
    <View style={styles.chart}>
      {p.title ? <Text style={styles.chartTitle}>{p.title}</Text> : null}
      {p.steps.map((step, i) => (
        <View key={i}>
          {i > 0 && <Text style={{ color: accent.accentText, textAlign: 'center' }}>↓</Text>}
          <View style={[styles.flowBox, { borderLeftColor: accent.line }]}>
            <Text style={[styles.chartTitle, { color: accent.accentText }]}>{i + 1}.</Text>
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Text style={styles.chartTitle}>{step.label}</Text>
              {step.text ? <Text style={styles.flowText}>{step.text}</Text> : null}
            </View>
          </View>
        </View>
      ))}
      {p.note ? <Text style={styles.note}>{p.note}</Text> : null}
    </View>
  );
}

function LightRhythm({ p }: { p: WidgetParams['light-rhythm'] }) {
  const t = useT();
  const { lang } = useSettings();
  const accent = useAccent();
  const focused = useIsFocused();
  const speeds = p.speeds ?? [1, 0.5];
  const [playing, setPlaying] = useState(false);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [speed, setSpeed] = useState(speeds[0]);
  const [time, setTime] = useState(0);
  const trackWidth = useRef(0);
  const manual = useRef(false);
  const span = p.span_s;
  const strips = useMemo(() => p.rows.map(row => windowSegments(row, span)), [p.rows, span]);
  const decimal = (s: string) => lang === 'pl' ? s.replace('.', ',') : s;
  const seek = (seconds: number) => {
    manual.current = true;
    setPlaying(false);
    setTime(Math.max(0, Math.min(span - 0.01, seconds)));
  };
  const seekAt = (x: number) => {
    if (trackWidth.current > 0) seek(span * x / trackWidth.current);
  };

  useEffect(() => {
    let auto = p.autoplay !== false;
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', reduce => {
      if (reduce) {
        auto = false;
        setPlaying(false);
      }
    });
    if (auto) AccessibilityInfo.isReduceMotionEnabled().then(reduce => {
      if (auto && !reduce && !manual.current) setPlaying(true);
    }).catch(error => console.warn('LightRhythm: reduce motion', error));
    const app = AppState.addEventListener('change', state => setActive(state === 'active'));
    return () => {
      auto = false;
      motion.remove();
      app.remove();
    };
  }, [p.autoplay]);

  useEffect(() => {
    if (!playing || !active || !focused) return;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      const dt = (now - last) * speed / 1000;
      last = now;
      setTime(previous => (previous + dt) % span);
    }, 40);
    return () => clearInterval(timer);
  }, [playing, active, focused, speed, span]);

  return (
    <View style={styles.chart}>
      {p.title ? <Text style={styles.chartTitle}>{p.title}</Text> : null}
      <Text style={styles.note}>{t('widget.rhythmHint')}</Text>
      {p.rows.map((row, i) => (
        <View key={i} style={[styles.sigRow, i > 0 && styles.sigBorder]}>
          <View style={[styles.lamp, { backgroundColor: lampColor(row, time) ?? '#2C3443' }]} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <View style={styles.legend}>
              <Text style={styles.sectorName}>{row.code}</Text>
              {row.name ? <Text style={styles.dim}>{row.name}</Text> : null}
              <Text style={styles.dim}>{row.bracket ?? decimal(`${row.period_s} s`)}</Text>
            </View>
            <View style={{ height: 6 }}>
              <View style={[styles.flash, { left: `${100 * time / span}%`, width: 2, backgroundColor: accent.accentText }]} />
            </View>
            <View style={styles.strip}>
              {strips[i].map((s, k) => (
                <View key={k} style={[styles.flash, { left: `${100 * s.start / span}%`, width: `${100 * s.len / span}%`, backgroundColor: s.color }]} />
              ))}
            </View>
          </View>
        </View>
      ))}
      <View style={[styles.legend, { alignItems: 'center' }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t(playing ? 'widget.pause' : 'widget.resume')}
          onPress={() => { manual.current = true; setPlaying(x => !x); }} style={[styles.play, { borderColor: accent.accentText }]}>
          <Text style={[styles.playIcon, { color: accent.accentText }]}>{playing ? '❚❚' : '▶'}</Text>
        </Pressable>
        {speeds.map(s => (
          <Pressable key={s} accessibilityRole="button" accessibilityState={{ selected: speed === s }}
            accessibilityLabel={`${t('widget.speed')} ${decimal(String(s))}×`} onPress={() => setSpeed(s)}
            style={[styles.play, { borderColor: accent.accentText }, speed === s && { backgroundColor: accent.fill }]}>
            <Text style={[styles.sectorName, { color: speed === s ? accent.onFill : accent.accentText }]}>{decimal(String(s))}×</Text>
          </Pressable>
        ))}
        <Text style={[styles.dim, styles.clock]}>{t('widget.time', { s: `${decimal(time.toFixed(1))} / ${decimal(String(span))}` })}</Text>
      </View>
      <View accessible accessibilityRole="adjustable" accessibilityLabel={t('widget.seek')}
        accessibilityValue={{ min: 0, now: time, max: span, text: `${decimal(time.toFixed(2))} s` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => seek(time + (nativeEvent.actionName === 'increment' ? 0.1 : -0.1))}
        onLayout={({ nativeEvent }) => { trackWidth.current = nativeEvent.layout.width; }}
        onStartShouldSetResponder={() => true}
        onResponderGrant={({ nativeEvent }) => seekAt(nativeEvent.locationX)}
        onResponderMove={({ nativeEvent }) => seekAt(nativeEvent.locationX)}
        style={{ height: 44, justifyContent: 'center' }}>
        <View pointerEvents="none" style={{ height: 4, backgroundColor: colors.borderStrong }}>
          <View style={{ position: 'absolute', left: `${100 * time / span}%`, top: -7, marginLeft: -9,
            width: 18, height: 18, borderRadius: 9, backgroundColor: accent.accentText }} />
        </View>
      </View>
      {p.note ? <Text style={styles.note}>{p.note}</Text> : null}
    </View>
  );
}

type XY = [number, number];

function arrowHead([x, y]: XY, [dx, dy]: XY, length: number, halfWidth: number) {
  const bx = x - dx * length;
  const by = y - dy * length;
  return `${x},${y} ${bx - dy * halfWidth},${by + dx * halfWidth} ${bx + dy * halfWidth},${by - dx * halfWidth}`;
}

function SceneLabel({ x, y, size = 30, color = '#2B3A4A', halo, text }: NonNullable<VectorPanel['labels']>[number]) {
  const props = { x, y, fontSize: size, textAnchor: 'middle', fontWeight: '700' } as const;
  return (
    <G>
      {halo && <SvgText {...props} fill={halo} stroke={halo} strokeWidth={size * 0.22} strokeLinejoin="round">{text}</SvgText>}
      <SvgText {...props} fill={color}>{text}</SvgText>
    </G>
  );
}

function ScenePanel({ d, expanded, onZoom }: { d: VectorPanel; expanded?: boolean; onZoom?: () => void }) {
  const t = useT();
  const clip = useId().replace(/[^a-zA-Z0-9]/g, '');
  const { data, error } = useAsync(() => getPanelImages(d), [d.background, d.sprites]);
  const bg = d.background?.rect;
  const guides = d.guides;
  const polygons = (list: VectorPanel['polygons']) => list?.map((pg, i) => (
    <Polygon key={i} points={pg.points} fill={pg.color} stroke={pg.stroke} strokeWidth={pg.strokeWidth} />
  ));
  return (
    <View style={{ gap: spacing.xs }}>
      {d.title ? <Text style={styles.sectorName}>{d.title}</Text> : null}
      {d.subtitle ? <Text style={styles.dim}>{d.subtitle}</Text> : null}
      <Pressable style={[styles.sceneBox, { maxWidth: expanded ? undefined : d.maxWidth, aspectRatio: d.aspectRatio }, !d.circle && styles.scenePaper]}
        onPress={onZoom} disabled={!onZoom} accessibilityRole={onZoom ? 'button' : 'image'} accessibilityLabel={onZoom ? t('theory.zoom') : d.title}>
        {error ? <Text style={styles.sceneError} accessibilityRole="alert">{t('common.missingImage')}</Text> :
          !data && (bg || d.sprites) ? <ActivityIndicator color={colors.textDim} /> : (
        <Svg viewBox={d.viewBox} width="100%" height="100%">
          {d.circle && <Circle r={d.circle.r} fill={d.circle.color} />}
          {d.circle && bg && <Defs><ClipPath id={clip}><Circle r={d.circle.r} /></ClipPath></Defs>}
          {bg && data?.background && (
            <SvgImage href={data.background} x={bg[0]} y={bg[1]} width={bg[2]} height={bg[3]}
              preserveAspectRatio="xMidYMid slice" clipPath={d.circle ? `url(#${clip})` : undefined} />
          )}
          {polygons(d.areas)}
          {guides && (
            <G stroke="#9AABBC" strokeWidth={2}>
              {guides.lines?.map(a => {
                const [x, y] = xy(a, guides.radius);
                return <Line key={a} x1={-x} y1={-y} x2={x} y2={y} />;
              })}
              {guides.rays?.map(a => {
                const [x, y] = xy(a, guides.radius);
                return <Line key={a} x1={0} y1={0} x2={x} y2={y} />;
              })}
            </G>
          )}
          {d.polylines?.map(({ points, color, width = 6, dashed }, i) => (
            <Polyline key={i} points={points.map(q => q.join(',')).join(' ')} stroke={color}
              strokeWidth={width} strokeDasharray={dashed ? [width * 2.5, width * 2] : undefined} strokeLinejoin="round" fill="none" />
          ))}
          {polygons(d.polygons)}
          {data && d.sprites?.map(({ rect: [x, y, w, h], angle, opacity, outline }, i) => (
            <G key={i} transform={`rotate(${angle} ${x + w / 2} ${y + h / 2})`}>
              <SvgImage href={data.sprites[i]} x={x} y={y} width={w} height={h} opacity={opacity} />
              {outline && <Path d={outline} fill="none" stroke="#000" strokeWidth={1} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
            </G>
          ))}
          {d.arcs?.map((a, i) => {
            const w = a.width ?? 11;
            const at = (angle: number): XY => {
              const [x, y] = xy(angle, a.r);
              return [a.cx + x, a.cy + y];
            };
            const start = at(a.from), end = at(a.to);
            const large = ((a.to - a.from) % 360 + 360) % 360 > 180;
            const [dx, dy] = xy(a.arrow === 'start' ? a.from - 90 : a.to + 90, 1);
            return (
              <G key={i}>
                <Path d={`M${start} A${a.r},${a.r} 0 ${large ? 1 : 0} 1 ${end}`} fill="none" stroke={a.color} strokeWidth={w} />
                {a.arrow && <Polygon points={arrowHead(a.arrow === 'start' ? start : end, [dx, dy], w * 3, w * 1.7)} fill={a.color} />}
              </G>
            );
          })}
          {d.vectors?.map(({ from: [x, y], to, color, width = 10, head = 40, hw = 18, dashed }, i) => {
            const distance = Math.hypot(to[0] - x, to[1] - y);
            const dx = (to[0] - x) / distance, dy = (to[1] - y) / distance;
            const len = Math.min(head, distance);
            return (
              <G key={i}>
                <Line x1={x} y1={y} x2={to[0] - dx * len} y2={to[1] - dy * len} stroke={color}
                  strokeWidth={width} strokeDasharray={dashed ? [width * 2.5, width * 2] : undefined} />
                <Polygon points={arrowHead(to, [dx, dy], len, hw)} fill={color} />
              </G>
            );
          })}
          {d.points?.map(({ x, y, r = 12, color }, i) => (
            <Circle key={i} cx={x} cy={y} r={r} fill={color} stroke="#fff" strokeWidth={Math.max(2, r * 0.3)} />
          ))}
          {d.vectors?.map((v, i) => v.label ? (
            <SceneLabel key={i} text={v.label} size={v.size ?? 36} color={v.color} halo={v.halo ?? d.circle?.color}
              x={v.lx ?? (v.from[0] + v.to[0]) / 2 + (v.dx ?? 0)} y={v.ly ?? (v.from[1] + v.to[1]) / 2 + (v.dy ?? 0)} />
          ) : null)}
          {d.labels?.map((l, i) => <SceneLabel key={i} {...l} halo={l.halo ?? d.circle?.color} />)}
        </Svg>
        )}
      </Pressable>
      {d.caption ? <Text style={styles.note}>{d.caption}</Text> : null}
    </View>
  );
}

function VectorScene({ p }: { p: WidgetParams['vector-scene'] }) {
  const t = useT();
  const [zoom, setZoom] = useState<VectorPanel | null>(null);
  const narrow = useWindowDimensions().width < 600;
  const panels = 'panels' in p ? p.panels : [{ ...p, title: undefined }];
  const cols = narrow ? 1 : Math.min(p.columns ?? 2, panels.length);
  const legend = p.legend?.length ? (
    <View style={styles.sectorLegend}>
      {p.legend.map((l, i) => (
        <View key={i} style={[styles.sectorItem, narrow && { width: '100%' }]}>
          <View style={[styles.dot, { backgroundColor: l.color }]} />
          <View style={{ flex: 1 }}>
            <Text style={styles.sectorName}>{l.label}</Text>
            {l.detail ? <Text style={styles.dim}>{l.detail}</Text> : null}
          </View>
        </View>
      ))}
    </View>
  ) : null;
  return (
    <View style={styles.chart}>
      {p.title ? <Text style={styles.chartTitle}>{p.title}</Text> : null}
      {p.legendPosition === 'top' && legend}
      <View style={styles.scenePanels}>
        {panels.map((panel, i) => (
          <View key={i} style={{ width: cols === 1 ? '100%' : `${98 / cols}%` }}>
            <ScenePanel d={panel} onZoom={() => setZoom(panel)} />
          </View>
        ))}
      </View>
      {p.legendPosition !== 'top' && legend}
      {p.note ? <Text style={styles.note}>{p.note}</Text> : null}
      {zoom && (
        <Modal visible onRequestClose={() => setZoom(null)}>
          <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.zoom}>
            <Pressable accessibilityRole="button" style={{ alignSelf: 'flex-end', padding: spacing.md }} onPress={() => setZoom(null)}>
              <Text style={styles.chartTitle}>{t('theory.close')} ×</Text>
            </Pressable>
            <ScenePanel d={zoom} expanded />
          </ScrollView>
        </Modal>
      )}
    </View>
  );
}

const REGISTRY: { [K in WidgetKind]: (props: { p: WidgetParams[K] }) => React.JSX.Element } = {
  'bar-chart': BarChart,
  'sector-diagram': SectorDiagram,
  'sound-list': SoundList,
  'flow-steps': FlowSteps,
  'light-rhythm': LightRhythm,
  'vector-scene': VectorScene,
  'layer-scene': LayerScene,
};

export function TheoryWidget<K extends WidgetKind>({ kind, params }: { kind: K; params: WidgetParams[K] }) {
  const Widget: (props: { p: WidgetParams[K] }) => React.JSX.Element = REGISTRY[kind];
  return <Widget p={params} />;
}

const styles = StyleSheet.create({
  chart: { backgroundColor: colors.panel, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.sm },
  chartTitle: reading.subheading,
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  swatch: { width: 10, height: 10, borderRadius: 2 },
  dim: { color: colors.textDim, fontSize: font.xs },
  note: { ...reading.meta, maxWidth: reading.measure },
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
  pulses: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, alignItems: 'center' },
  pulse: { padding: 3, borderRadius: radius.badge, backgroundColor: colors.panelAlt, overflow: 'hidden', alignItems: 'center', borderWidth: 1, borderColor: colors.borderStrong },
  elapsed: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  flowBox: { flexDirection: 'row', gap: spacing.sm, backgroundColor: colors.panelAlt, borderRadius: radius.control, borderLeftWidth: 3, padding: spacing.md },
  flowText: { ...reading.inset, maxWidth: reading.measure },
  lamp: { width: 22, height: 22, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong },
  strip: { height: 12, borderRadius: 3, backgroundColor: '#2C3443', overflow: 'hidden' },
  flash: { position: 'absolute', top: 0, bottom: 0, minWidth: 2 },
  clock: { marginLeft: 'auto', fontVariant: ['tabular-nums'] },
  scenePanels: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.md },
  sceneBox: { alignSelf: 'center', width: '100%' },
  scenePaper: { backgroundColor: '#F1F6FC', borderRadius: radius.control, overflow: 'hidden' },
  sceneError: { color: colors.errorBorder, backgroundColor: colors.bg, padding: spacing.md },
  zoom: { flexGrow: 1, justifyContent: 'center', padding: spacing.sm },
});
