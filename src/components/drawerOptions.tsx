import { Ionicons } from '@expo/vector-icons';
import { Pressable } from 'react-native';
import { useT } from '../i18n';
import { guardedLeave } from '../lib/leaveGuard';
import { useAccent } from '../lib/settings';
import { colors, font, radius, spacing } from '@quiz/theme';

export const headerButton = { minHeight: 48, minWidth: 48, paddingHorizontal: spacing.lg, justifyContent: 'center', alignItems: 'center' } as const;

/** Wygląd menu i nagłówka wspólny dla aplikacji na silniku: menu z prawej, przycisk menu przez strażnika wyjścia. */
export function useDrawerOptions() {
  const t = useT();
  const accent = useAccent();
  // Bez typów nawigacji: aplikacja i silnik mają osobne node_modules, więc typy z obu stron się nie łączą.
  return ({ navigation }: { navigation: { toggleDrawer: () => void } }) => ({
    drawerPosition: 'right',
    drawerType: 'front',
    swipeEdgeWidth: 40,
    headerTitleAlign: 'left',
    headerStyle: { backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.border },
    headerShadowVisible: false,
    headerTintColor: colors.text,
    headerTitleStyle: { fontSize: font.md, fontWeight: '800', letterSpacing: 1 },
    headerLeft: () => null,
    headerRight: () => (
      <Pressable accessibilityRole="button" accessibilityLabel={t('nav.menu')} onPress={() => guardedLeave(() => navigation.toggleDrawer())} style={headerButton}>
        <Ionicons name="menu" size={28} color={colors.text} />
      </Pressable>
    ),
    drawerStyle: { backgroundColor: colors.panel, width: 260, borderLeftWidth: 1, borderLeftColor: colors.border },
    drawerActiveTintColor: colors.text,
    drawerInactiveTintColor: colors.textDim,
    drawerActiveBackgroundColor: accent.bar,
    drawerItemStyle: { borderRadius: radius.control },
    drawerLabelStyle: { fontWeight: '700', letterSpacing: 0.5 },
    sceneStyle: { backgroundColor: colors.bg },
  }) as const;
}
