import { Ionicons } from '@expo/vector-icons';
import { Drawer } from 'expo-router/drawer';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ContentGate } from '../components/ContentGate';
import { headerButton, useDrawerOptions } from '../components/drawerOptions';
import { AudioEffects } from '../audio/AudioEffects';
import { Key, useT } from '../i18n';
import { guardedLeave } from '../lib/leaveGuard';
import { surveysEnabled } from '../surveys';
import { APP_CONFIG } from '@quiz/appConfig';
import { colors } from '@quiz/theme';

// Samo ukrycie pozycji w menu nie blokuje bezpośrednich odnośników do tras.
const items: { name: string; label: Key; icon: keyof typeof Ionicons.glyphMap; enabled: boolean }[] = [
  { name: 'index', label: 'nav.start', icon: 'home-outline', enabled: APP_CONFIG.learning },
  { name: 'courses', label: 'nav.courses', icon: 'book-outline', enabled: APP_CONFIG.learning },
  { name: 'practice', label: 'nav.challenge', icon: 'flash-outline', enabled: APP_CONFIG.learning },
  { name: 'theory', label: 'nav.theory', icon: 'map-outline', enabled: APP_CONFIG.learning },
  { name: 'surveys', label: 'nav.surveys', icon: 'clipboard-outline', enabled: surveysEnabled },
  { name: 'export', label: 'nav.export', icon: 'download-outline', enabled: APP_CONFIG.learning || surveysEnabled },
  { name: 'settings', label: 'nav.settings', icon: 'settings-outline', enabled: true },
];

export default function Layout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style="light" />
      <ContentGate>
        {APP_CONFIG.learning && <AudioEffects />}
        <AppDrawer />
      </ContentGate>
    </GestureHandlerRootView>
  );
}

function AppDrawer() {
  const t = useT();
  const screenOptions = useDrawerOptions();

  return (
    <Drawer
      backBehavior="history"
      screenOptions={screenOptions}
    >
      {items.map((i) => (
        <Drawer.Protected key={i.name} guard={i.enabled}>
          <Drawer.Screen
            name={i.name}
            options={{
              title: t(i.label),
              headerTitle: t(i.label).toUpperCase(),
              drawerIcon: ({ color, size }) => <Ionicons name={i.icon} size={size} color={color} />,
            }}
          />
        </Drawer.Protected>
      ))}
      <Drawer.Protected guard={surveysEnabled}>
        <Drawer.Screen
          name="survey/[id]"
          options={{
            drawerItemStyle: { display: 'none' },
            swipeEnabled: false,
            headerTitle: t('nav.survey').toUpperCase(),
            headerLeft: () => (
              <Pressable accessibilityRole="button" accessibilityLabel={t('surveys.backToList')} onPress={() => router.replace('/surveys')} style={headerButton}>
                <Text style={{ color: colors.text, fontSize: 22 }}>✕</Text>
              </Pressable>
            ),
          }}
        />
      </Drawer.Protected>
      <Drawer.Protected guard={APP_CONFIG.learning}>
        <Drawer.Screen
          name="course/[id]"
          options={{
            drawerItemStyle: { display: 'none' },
            headerTitle: t('nav.modules').toUpperCase(),
            headerLeft: () => (
              <Pressable accessibilityRole="button" accessibilityLabel={t('exam.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/courses'))} style={headerButton}>
                <Text style={{ color: colors.text, fontSize: 26 }}>‹</Text>
              </Pressable>
            ),
          }}
        />
        <Drawer.Screen
          name="section/[id]"
          options={{
            drawerItemStyle: { display: 'none' },
            headerTitle: t('nav.theory').toUpperCase(),
            headerLeft: () => (
              <Pressable accessibilityRole="button" accessibilityLabel={t('exam.back')} onPress={() => router.replace('/theory')} style={headerButton}>
                <Text style={{ color: colors.text, fontSize: 26 }}>‹</Text>
              </Pressable>
            ),
          }}
        />
        <Drawer.Screen
          name="card/[id]"
          options={{
            drawerItemStyle: { display: 'none' },
            headerTitle: t('nav.theory').toUpperCase(),
            headerLeft: () => (
              <Pressable accessibilityRole="button" accessibilityLabel={t('exam.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/theory'))} style={headerButton}>
                <Text style={{ color: colors.text, fontSize: 26 }}>‹</Text>
              </Pressable>
            ),
          }}
        />
        <Drawer.Screen
          name="related/[questionId]"
          options={{
            drawerItemStyle: { display: 'none' },
            headerTitle: t('nav.theory').toUpperCase(),
            headerLeft: () => (
              <Pressable accessibilityRole="button" accessibilityLabel={t('exam.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={headerButton}>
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
              <Pressable accessibilityRole="button" accessibilityLabel={t('theory.close')} onPress={() => guardedLeave(() => (router.canGoBack() ? router.back() : router.replace('/')))} style={headerButton}>
                <Text style={{ color: colors.text, fontSize: 22 }}>✕</Text>
              </Pressable>
            ),
          }}
        />
      </Drawer.Protected>
    </Drawer>
  );
}
