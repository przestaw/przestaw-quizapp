import { ReactNode } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import type { Tone } from '../db/types';
import { useAccent } from '../lib/settings';
import { colors, font, radius, spacing } from '@quiz/theme';

export function Panel({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.panel, style]}>{children}</View>;
}

const TONES: Record<Tone, { backgroundColor: string; color: string }> = {
  success: { backgroundColor: colors.successSoft, color: colors.successBorder },
  gold: { backgroundColor: colors.goldSoft, color: colors.gold },
  neutral: { backgroundColor: colors.panelAlt, color: colors.textDim },
};

/** Znacznik (odznaka modułu, tag karty) w jednym z trzech odcieni. */
export function Badge({ label, tone, style }: { label: string; tone: Tone; style?: TextStyle }) {
  return <Text style={[styles.badge, TONES[tone] ?? TONES.neutral, style]}>{label}</Text>;
}

export function SectionBar({ title }: { title: string }) {
  const accent = useAccent();
  return (
    <View style={styles.bar}>
      <Text accessibilityRole="header" style={[styles.barText, { color: accent.accentText }]}>{title.toUpperCase()}</Text>
    </View>
  );
}

type ButtonVariant = 'accent' | 'outline' | 'secondary';

export function Button({
  label,
  onPress,
  variant = 'accent',
  icon,
  disabled,
  selected,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  selected?: boolean;
}) {
  const accent = useAccent();
  const bg = variant === 'accent' ? accent.fill : variant === 'outline' ? 'transparent' : colors.panelAlt;
  const fg = variant === 'accent' ? accent.onFill : variant === 'outline' ? accent.accentText : colors.text;
  const borderColor = variant === 'outline' ? accent.accentText : variant === 'secondary' ? colors.borderStrong : bg;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, selected }}
      style={({ pressed }) => [styles.btn, { backgroundColor: bg, borderColor }, disabled && { opacity: 0.5 }, pressed && !disabled && styles.btnPressed]}
    >
      {icon && <Ionicons name={icon} size={20} color={fg} style={{ marginRight: spacing.sm, marginLeft: -2 }} />}
      <Text style={[styles.btnText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

export function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <Panel style={{ flex: 1, alignItems: 'center' }}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </Panel>
  );
}

/** Wybór jednej wartości z krótkiej listy (rozmiar lekcji, język…). */
export function Chips<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const accent = useAccent();
  return (
    <View style={styles.chips}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => onChange(o.value)}
            style={[styles.chip, active && { backgroundColor: accent.bar, borderColor: accent.accentText }]}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <Text style={[styles.chipText, active && { color: colors.text }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Próbki kolorów z podpisem. */
export function Swatches<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; bar: string; line: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.chips}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            style={[styles.swatch, { backgroundColor: o.bar, borderLeftColor: o.line }, active && styles.swatchActive]}
            accessibilityRole="button"
            accessibilityLabel={o.label}
            accessibilityState={{ selected: active }}
          >
            <Text style={styles.swatchText}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Field({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldTitle}>{title}</Text>
      {desc && <Text style={styles.fieldDesc}>{desc}</Text>}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { fontSize: font.xs, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.badge, overflow: 'hidden' },
  panel: {
    backgroundColor: colors.panel,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: spacing.md,
  },
  bar: {
    paddingBottom: 6,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  barText: { fontFamily: 'monospace', fontSize: font.xs, fontWeight: '700', letterSpacing: 1 },
  btn: {
    flexGrow: 1,
    minHeight: 48,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderWidth: 1,
    borderRadius: radius.control,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  btnPressed: { transform: [{ scale: 0.98 }] },
  btnText: { fontSize: font.md, fontWeight: '700', flexShrink: 1, textAlign: 'center' },
  statValue: { color: colors.text, fontSize: font.xl, fontWeight: '800', fontVariant: ['tabular-nums'], textAlign: 'center' },
  statLabel: { color: colors.textSubtle, fontSize: font.xs, marginTop: 2, letterSpacing: 1, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minWidth: 56,
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.panelAlt,
  },
  chipText: { color: colors.textDim, fontSize: font.md, fontWeight: '700' },
  swatch: { minHeight: 48, justifyContent: 'center', borderLeftWidth: 4, paddingVertical: 10, paddingHorizontal: spacing.md, borderRadius: radius.control, borderWidth: 1, borderColor: 'transparent' },
  swatchActive: { borderColor: colors.text },
  swatchText: { color: colors.text, fontSize: font.sm, fontWeight: '600' },
  field: { gap: spacing.sm, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  fieldTitle: { color: colors.text, fontSize: font.md, fontWeight: '700' },
  fieldDesc: { color: colors.textDim, fontSize: font.xs, lineHeight: 17 },
});
