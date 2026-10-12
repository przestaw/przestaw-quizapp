import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, Panel, SectionBar, Stat } from '../components/ui';
import { CHALLENGE_ID, getTotals } from '../db/repo';
import { useT } from '../i18n';
import { useProgress } from '../lib/progress';
import { useSettings } from '../lib/settings';
import { useAsync } from '../lib/useAsync';
import { colors, font, spacing } from '../theme/theme';

export default function Home() {
  const t = useT();
  const p = useProgress();
  const { enrolled, challengeSize } = useSettings();
  const { data: totals } = useAsync(() => getTotals(enrolled), [enrolled.join(',')]);
  const total = totals?.questions ?? 0;
  const done = Object.keys(p.answered).length;
  const good = Object.values(p.answered).filter(Boolean).length;
  const canChallenge = enrolled.length > 0;

  return (
    <ScrollView contentContainerStyle={styles.c}>
      <Text style={styles.h1}>{t('home.hello')}</Text>
      <Text style={styles.sub}>{t('home.subtitle')}</Text>

      <View style={styles.row}>
        <Stat label={t('home.xp')} value={p.xp} />
        <Stat label={t('home.streak')} value={p.streak} />
        <Stat label={t('home.record')} value={p.bestStreak} />
      </View>

      <SectionBar title={t('home.goal')} />
      <Panel>
        <Text style={styles.text}>{t('home.mastered', { good, total, done })}</Text>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${total ? Math.min(100, (good / total) * 100) : 0}%` }]} />
        </View>
      </Panel>

      <SectionBar title={t('home.quickStart')} />
      <View style={{ gap: spacing.sm }}>
        <Button label={t('home.challengeBtn', { n: challengeSize })} disabled={!canChallenge} onPress={() => router.push(`/quiz/${CHALLENGE_ID}`)} />
        {!canChallenge && <Text style={styles.hint}>{t('home.needEnroll')}</Text>}
        <Button label={t('home.pickCourse')} variant="ghost" onPress={() => router.push('/courses')} />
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
  hint: { color: colors.textDim, fontSize: font.xs },
  track: { height: 6, backgroundColor: colors.border, marginTop: spacing.sm },
  fill: { height: 6, backgroundColor: colors.success },
});
