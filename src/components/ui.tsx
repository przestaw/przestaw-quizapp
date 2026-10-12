import { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useAccent } from '../lib/settings';
import { colors, font, radius, spacing } from '../theme/theme';

export function Panel({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.panel, style]}>{children}</View>;
}

/** Belka sekcji w kolorze wybranym w ustawieniach. */
export function SectionBar({ title }: { title: string }) {
  const accent = useAccent();
  return (
    <View style={[styles.bar, { backgroundColor: accent.bar, borderLeftColor: accent.line }]}>
      <Text style={styles.barText}>{title.toUpperCase()}</Text>
    </View>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'ghost';
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.btn,
        variant === 'ghost' ? styles.btnGhost : styles.btnPrimary,
        disabled && { opacity: 0.4 },
        pressed && { opacity: 0.8 },
      ]}
    >
      <Text style={styles.btnText}>{label}</Text>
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
            style={[styles.chip, active && { backgroundColor: accent.bar, borderColor: accent.line }]}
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
  panel: {
    backgroundColor: colors.panel,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius,
    padding: spacing.md,
  },
  bar: {
    borderLeftWidth: 4,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  barText: { color: colors.text, fontSize: font.xs, fontWeight: '700', letterSpacing: 1.2 },
  btn: { paddingVertical: 14, paddingHorizontal: spacing.lg, borderRadius: radius, alignItems: 'center' },
  btnPrimary: { backgroundColor: colors.primary },
  btnGhost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.borderStrong },
  btnText: { color: colors.text, fontSize: font.md, fontWeight: '700' },
  statValue: { color: colors.text, fontSize: font.xl, fontWeight: '800' },
  statLabel: { color: colors.textDim, fontSize: font.xs, marginTop: 2, letterSpacing: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minWidth: 56,
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.panelAlt,
  },
  chipText: { color: colors.textDim, fontSize: font.md, fontWeight: '700' },
  swatch: { borderLeftWidth: 4, paddingVertical: 10, paddingHorizontal: spacing.md, borderRadius: radius, borderWidth: 1, borderColor: 'transparent' },
  swatchActive: { borderColor: colors.text },
  swatchText: { color: colors.text, fontSize: font.sm, fontWeight: '600' },
  field: { gap: spacing.sm, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  fieldTitle: { color: colors.text, fontSize: font.md, fontWeight: '700' },
  fieldDesc: { color: colors.textDim, fontSize: font.xs, lineHeight: 17 },
});
