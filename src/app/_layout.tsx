import { Ionicons } from '@expo/vector-icons';
import { Drawer } from 'expo-router/drawer';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ContentGate } from '../components/ContentGate';
import { Key, useT } from '../i18n';
import { useAccent } from '../lib/settings';
import { colors, font, spacing } from '../theme/theme';

const items: { name: string; label: Key; icon: keyof typeof Ionicons.glyphMap }[] = [
  { name: 'index', label: 'nav.start', icon: 'home-outline' },
  { name: 'courses', label: 'nav.courses', icon: 'book-outline' },
  { name: 'practice', label: 'nav.challenge', icon: 'flash-outline' },
  { name: 'theory', label: 'nav.theory', icon: 'map-outline' },
  { name: 'settings', label: 'nav.settings', icon: 'settings-outline' },
];

export default function Layout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style="light" />
      <ContentGate>
        <AppDrawer />
      </ContentGate>
    </GestureHandlerRootView>
  );
}

function AppDrawer() {
  const t = useT();
  const accent = useAccent();

  return (
    <Drawer
      screenOptions={({ navigation }) => ({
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
          <Pressable onPress={() => navigation.toggleDrawer()} hitSlop={12} style={{ paddingHorizontal: spacing.lg }}>
            <Ionicons name="menu" size={28} color={colors.text} />
          </Pressable>
        ),
        drawerStyle: { backgroundColor: colors.panel, width: 260, borderLeftWidth: 1, borderLeftColor: colors.border },
        drawerActiveTintColor: colors.text,
        drawerInactiveTintColor: colors.textDim,
        drawerActiveBackgroundColor: accent.bar,
        drawerItemStyle: { borderRadius: 3 },
        drawerLabelStyle: { fontWeight: '700', letterSpacing: 0.5 },
        sceneStyle: { backgroundColor: colors.bg },
      })}
    >
      {items.map((i) => (
        <Drawer.Screen
          key={i.name}
          name={i.name}
          options={{
            title: t(i.label),
            headerTitle: t(i.label).toUpperCase(),
            drawerIcon: ({ color, size }) => <Ionicons name={i.icon} size={size} color={color} />,
          }}
        />
      ))}
      <Drawer.Screen
        name="course/[id]"
        options={{
          drawerItemStyle: { display: 'none' },
          headerTitle: t('nav.modules').toUpperCase(),
          headerLeft: () => (
            <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/courses'))} hitSlop={12} style={{ paddingHorizontal: spacing.lg }}>
              <Text style={{ color: colors.text, fontSize: 26 }}>‹</Text>
            </Pressable>
          ),
        }}
      />
      <Drawer.Screen
        name="quiz/[id]"
        options={{
          drawerItemStyle: { display: 'none' },
          swipeEnabled: false,
          headerTitle: t('nav.lesson').toUpperCase(),
          headerLeft: () => (
            <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={12} style={{ paddingHorizontal: spacing.lg }}>
              <Text style={{ color: colors.text, fontSize: 22 }}>✕</Text>
            </Pressable>
          ),
        }}
      />
    </Drawer>
  );
}
