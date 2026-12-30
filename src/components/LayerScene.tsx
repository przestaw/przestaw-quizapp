import { useEffect, useId, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Image as SvgImage, Line, LinearGradient, Mask, Path, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { LayerParams, Mode, SceneShape } from '../db/types';
import { useT } from '../i18n';
import { getSceneImages } from '../learning';
import { useAccent } from '../lib/settings';
import { useAsync } from '../lib/useAsync';
import { colors, font, radius, spacing } from '@quiz/theme';

function Bitmap({ uri, rect: [x, y, width, height] }: { uri: string; rect: number[] }) {
  return <SvgImage href={uri} x={x} y={y} width={width} height={height} preserveAspectRatio="none" />;
}

function wavePath(x0: number, x1: number, y: number, amp: number, step: number) {
  let d = `M${x0},${y}`;
  for (let i = 1; i <= Math.ceil((x1 - x0) / step); i++) {
    const x = Math.min(x0 + i * step, x1);
    const yy = y + amp * Math.sin(i * 2.3) * (i % 3 === 0 ? 0.4 : 1);
    d += ` Q${x - step / 2},${yy - amp} ${x},${yy}`;
  }
  return d;
}

function glintPath(cx: number, y: number, r: number) {
  let d = `M${cx},${y}`;
  for (let k = 1; k <= 8; k++) d += ` L${cx + (k % 2 ? 0.6 : -0.6) * r},${y + k * r * 0.9}`;
  return d;
}

function Shape({ s, uid }: { s: SceneShape; uid: string }) {
  const paint = {
    fill: s.g ? `url(#${uid}${s.g})` : (s.fill ?? (s.t === 'path' ? 'none' : '#111')),
    stroke: s.s?.[0], strokeWidth: s.s?.[1],
  };
  if (s.t === 'path') return <Path d={s.d} {...paint} />;
  const [x, y, w, h] = s.p;
  switch (s.t) {
    case 'line': return <Line x1={x} y1={y} x2={w} y2={h} stroke="#3a3f47" strokeWidth={s.w ?? 2} />;
    case 'circle': return <Circle cx={x} cy={y} r={w} {...paint} />;
    case 'ellipse': return <Ellipse cx={x} cy={y} rx={w} ry={h} {...paint} />;
    case 'rect': return <Rect x={x} y={y} width={w} height={h} {...paint} />;
    case 'poly': return <Polygon points={s.p.join(' ')} {...paint} />;
  }
}

function Layers({ p, mode }: { p: LayerParams; mode: Mode }) {
  const t = useT();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const { data, error } = useAsync(() => getSceneImages(p, mode), [p, mode]);
  useEffect(() => {
    if (error) console.warn('LayerScene:', error);
  }, [error]);
  if (error) return <Text style={styles.error} accessibilityRole="alert">{t('common.missingImage')}</Text>;
  if (!data) return <ActivityIndicator color={colors.textDim} />;

  const [width, height] = p.view;
  const night = mode === 'night';
  const veil = p.overlay?.veil?.[mode];
  return (
    <Svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`}>
      <Defs>
        {p.items.map((item, i) => (
          <LinearGradient key={i} id={`${uid}g${i}`} x1="0" y1="0" x2="0" y2="100%">
            {item.fade.map(([offset, opacity], k) => <Stop key={k} offset={offset} stopColor="#fff" stopOpacity={opacity} />)}
          </LinearGradient>
        ))}
        {p.items.map(({ rect: [x, y, w, h] }, i) => (
          <Mask key={i} id={`${uid}m${i}`} maskUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
            <Rect x={x} y={y} width={w} height={h} fill={`url(#${uid}g${i})`} />
          </Mask>
        ))}
        <RadialGradient id={`${uid}ball`} cx="30%" cy="24%" r="80%">
          <Stop offset={0} stopColor="#34373a" />
          <Stop offset={0.48} stopColor="#16191c" />
          <Stop offset={1} stopColor="#030405" />
        </RadialGradient>
        <LinearGradient id={`${uid}side`} x1="0" y1="0" x2="100%" y2="0">
          <Stop offset={0} stopColor="#292d30" />
          <Stop offset={0.38} stopColor="#191c1f" />
          <Stop offset={1} stopColor="#030405" />
        </LinearGradient>
        <LinearGradient id={`${uid}cap`} x1="0" y1="0" x2="0" y2="100%">
          <Stop offset={0} stopColor="#33383c" />
          <Stop offset={1} stopColor="#101315" />
        </LinearGradient>
      </Defs>
      <Bitmap uri={data.background} rect={p.background[mode].rect} />
      {night && p.items.map((item, i) => item.lights.map(([cx, , r, color], k) => (
        <Path key={`${i}-${k}`} d={glintPath(cx, item.foam[2], r)} fill="none" stroke={color} strokeWidth={r * 0.9}
          strokeLinecap="round" strokeLinejoin="round" opacity={0.4} />
      )))}
      {p.items.map((item, i) => {
        const [x0, x1, y, amp, step] = item.foam;
        return (
          <G key={i}>
            <G mask={`url(#${uid}m${i})`}>
              <Bitmap uri={data.items[i]} rect={item.rect} />
            </G>
            <Path d={wavePath(x0 - step * 0.3, x1 + step * 0.3, y, amp, step)} fill="none" stroke="#fff"
              strokeWidth={Math.max(3, item.rect[3] * 0.03)} strokeLinecap="round" opacity={night ? 0.07 : 0.3} />
            <Path d={wavePath(x0, x1, y - amp * 0.5, amp, step * 0.8)} fill="none" stroke="#fff"
              strokeWidth={Math.max(1.4, item.rect[3] * 0.009)} strokeLinecap="round" opacity={night ? 0.16 : 0.78} />
          </G>
        );
      })}
      {[[0.93, 5, 55], [0.96, 7, 80], [0.99, 9, 110]].map(([fraction, amp, step], k) => {
        const d = wavePath(-20, width + 20, fraction * height, amp, step);
        return (
          <G key={k}>
            <Path d={`${d} L${width + 20},${height} L-20,${height} Z`} fill={night ? '#02050a' : '#123049'} opacity={(night ? 0.45 : 0.24) * (k + 1) / 3} />
            <Path d={d} fill="none" stroke={night ? '#8aa0b8' : '#fff'} strokeWidth={1.5 + k * 0.5} opacity={night ? 0.07 : 0.16} />
          </G>
        );
      })}
      {p.own && data.own && <Bitmap uri={data.own} rect={p.own.rect} />}
      {p.lines?.map(([x1, y1, x2, y2, w], i) => (
        <Line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={night ? '#0d1016' : '#2a2f36'} strokeWidth={w ?? 3} />
      ))}
      {p.items.map((item, i) => night ? item.lights.map(([cx, cy, r, color], k) => (
        <G key={`${i}-${k}`}>
          <Circle cx={cx} cy={cy} r={r * 3.2} fill={color} opacity={0.3} />
          <Circle cx={cx} cy={cy} r={r} fill={color} />
          <Circle cx={cx} cy={cy} r={r * 0.45} fill="#fff" opacity={0.85} />
        </G>
      )) : item.shapes.map((s, k) => <Shape key={`${i}-${k}`} s={s} uid={uid} />))}
      {p.overlay && data.overlay && (
        <G opacity={p.overlay.opacity?.[mode] ?? 1}>
          <Bitmap uri={data.overlay} rect={[0, 0, width, height]} />
        </G>
      )}
      {veil && <Rect width={width} height={height} fill={veil[0]} opacity={veil[1]} />}
    </Svg>
  );
}

export function LayerScene({ p }: { p: LayerParams }) {
  const t = useT();
  const accent = useAccent();
  const [mode, setMode] = useState<Mode>(() => p.start === 'random' ? (Math.random() < 0.5 ? 'day' : 'night') : p.start);
  return (
    <View style={styles.chart}>
      {p.title ? <Text style={styles.title}>{p.title}</Text> : null}
      <View style={[styles.viewport, { aspectRatio: p.view[0] / p.view[1] }]}>
        <Layers key={mode} p={p} mode={mode} />
      </View>
      <View style={styles.controls}>
        {(['day', 'night'] as const).map(value => (
          <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: mode === value }} onPress={() => setMode(value)}
            style={[styles.button, { borderColor: accent.accentText }, mode === value && { backgroundColor: accent.fill }]}>
            <Text style={[styles.title, { color: mode === value ? accent.onFill : accent.accentText }]}>
              {t(value === 'night' ? 'widget.night' : 'widget.day')}
            </Text>
          </Pressable>
        ))}
      </View>
      {p.note ? <Text style={styles.note}>{p.note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { backgroundColor: colors.panel, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.sm },
  title: { color: colors.text, fontSize: font.sm, fontWeight: '700' },
  viewport: { width: '100%', backgroundColor: '#000', borderRadius: radius.control, overflow: 'hidden', justifyContent: 'center' },
  controls: { flexDirection: 'row', gap: spacing.sm },
  button: { flex: 1, minHeight: 48, borderRadius: radius.control, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  note: { color: colors.textDim, fontSize: font.xs, lineHeight: 16 },
  error: { color: colors.errorBorder, textAlign: 'center' },
});
