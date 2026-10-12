import { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { colors, font, radius, spacing } from '../theme/theme';

export function Panel({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.panel, style]}>{children}</View>;
}

export function SectionBar({ title }: { title: string }) {
  return (
    <View style={styles.bar}>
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

const styles = StyleSheet.create({
  panel: {
    backgroundColor: colors.panel,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius,
    padding: spacing.md,
  },
  bar: {
    backgroundColor: colors.steel,
    borderLeftWidth: 4,
    borderLeftColor: colors.steelLight,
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
});
