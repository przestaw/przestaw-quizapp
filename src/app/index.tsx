import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, Panel, SectionBar, Stat } from '../components/ui';
import { getTotals, RANDOM_ID } from '../db/repo';
import { useProgress } from '../lib/progress';
import { useAsync } from '../lib/useAsync';
import { colors, font, spacing } from '../theme/theme';

export default function Home() {
  const p = useProgress();
  const { data: totals } = useAsync(getTotals, []);
  const total = totals?.questions ?? 0;
  const done = Object.keys(p.answered).length;
  const good = Object.values(p.answered).filter(Boolean).length;

  return (
    <ScrollView contentContainerStyle={styles.c}>
      <Text style={styles.h1}>Cześć!</Text>
      <Text style={styles.sub}>Ucz się z pytaniami quizowymi.</Text>

      <View style={styles.row}>
        <Stat label="XP" value={p.xp} />
        <Stat label="PASSA" value={p.streak} />
        <Stat label="REKORD" value={p.bestStreak} />
      </View>

      <SectionBar title="Cel na dziś" />
      <Panel>
        <Text style={styles.text}>
          Opanowane: {good} / {total} pytań ({done} odpowiedzianych)
        </Text>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${total ? Math.min(100, (good / total) * 100) : 0}%` }]} />
        </View>
      </Panel>

      <SectionBar title="Szybki start" />
      <View style={{ gap: spacing.sm }}>
        <Button label="Wyzwanie: 20 losowych pytań" onPress={() => router.push(`/quiz/${RANDOM_ID}`)} />
        <Button label="Wybierz kurs" variant="ghost" onPress={() => router.push('/courses')} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  c: { padding: spacing.lg, paddingBottom: spacing.xl * 2 },
  h1: { color: colors.text, fontSize: font.xl, fontWeight: '800' },
  sub: { color: colors.textDim, fontSize: font.sm, marginTop: 4, marginBottom: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.sm },
  text: { color: colors.text, fontSize: font.sm },
  track: { height: 6, backgroundColor: colors.border, marginTop: spacing.sm },
  fill: { height: 6, backgroundColor: colors.success },
});
