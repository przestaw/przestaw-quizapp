import { Redirect, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CoachCard } from '../components/CoachCard';
import { DbImage } from '../components/DbImage';
import { Button, Panel, SectionBar, Stat } from '../components/ui';
import { Key, useT } from '../i18n';
import { CHALLENGE_ROUTE, getHomeSummary, REVIEW_ROUTE, useUserDataVersion } from '../learning';
import { useAccent, useSettings } from '../lib/settings';
import { useAsync } from '../lib/useAsync';
import { colors, font, radius, spacing } from '@quiz/theme';
import { APP_CONFIG } from '@quiz/appConfig';

export default function Home() {
  // Bez nauki startem są ankiety (pozycja Start jest wtedy ukryta w menu).
  return APP_CONFIG.learning ? <LearningHome /> : <Redirect href="/surveys" />;
}

function LearningHome() {
  const t = useT();
  const accent = useAccent();
  const { challengeSize } = useSettings();
  const version = useUserDataVersion();
  const { data } = useAsync(getHomeSummary, [version], { keepPrevious: true });

  if (!data) return null;
  const { stats, courses, totals, dueCount, goal, coach } = data;
  const canChallenge = courses.length > 0;
  const streakText = t(stats.streakDays === 1 ? 'home.day' : 'home.days', { n: stats.streakDays });

  return (
    <ScrollView contentContainerStyle={styles.c}>
      <Text style={styles.h1}>{t('home.hello')}</Text>
      <Text style={styles.sub}>{t('home.subtitle')}</Text>

      <CoachCard
        view={coach}
        hasCourses={canChallenge}
        onReview={() => router.push(`/quiz/${REVIEW_ROUTE}`)}
        onChallenge={() => router.push(`/quiz/${CHALLENGE_ROUTE}`)}
        onCourses={() => router.push('/courses')}
      />

      <View style={styles.row}>
        <Stat label={t('home.xp')} value={stats.xp} />
        <Stat label={t('home.streak')} value={streakText} />
        <Stat label={t('home.record')} value={stats.bestRun} />
      </View>
      <Text style={styles.legend}>{t('home.statsLegend')}</Text>
      <Text style={[styles.legend, { color: accent.accentText }]}>
        {stats.rankId ? `${t(`rank.${stats.rankId}`)} · ` : ''}
        {t('home.level', { n: stats.level, into: stats.xpIntoLevel, per: stats.xpPerLevel })}
      </Text>

      <SectionBar title={t('home.goal')} />
      <Panel>
        {canChallenge ? (
          <>
            <Text style={styles.text}>{t('home.mastered', { good: totals.mastered, total: totals.total, done: totals.seen })}</Text>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${totals.total ? Math.min(100, (totals.mastered / totals.total) * 100) : 0}%` }]} />
            </View>
          </>
        ) : (
          <Text style={styles.hint}>{t('home.noCourses')}</Text>
        )}
        <Text style={[styles.hint, { marginTop: spacing.sm, color: goal.completed ? colors.successBorder : colors.textDim }]}>
          {goal.completed ? t('goal.done') : t('goal.progress', { done: goal.done.length, target: goal.target })}
          {goal.done.length > 0 ? ` (${goal.done.map((k) => t(`goal.${k}` as Key)).join(', ')})` : ''}
        </Text>
      </Panel>

      <SectionBar title={t('home.myCourses')} />
      {courses.length === 0 ? (
        <Text style={styles.hint}>{t('home.noCourses')}</Text>
      ) : (
        <View style={{ gap: spacing.sm }}>
          {courses.map(({ course, counts }) => (
            <Pressable key={course.id} style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]} onPress={() => router.push(`/course/${course.id}`)}>
              <DbImage imageId={course.iconImageId} fixedSize={44} />
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle} numberOfLines={1}>
                  {course.title}
                </Text>
                <Text style={[styles.meta, { color: accent.accentText }]}>{t('home.courseProgress', { good: counts.mastered, total: counts.total })}</Text>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${counts.total ? (counts.mastered / counts.total) * 100 : 0}%` }]} />
                </View>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textDim} />
            </Pressable>
          ))}
        </View>
      )}

      <SectionBar title={t('home.quickStart')} />
      <View style={{ gap: spacing.sm }}>
        {dueCount > 0 && <Button label={t('home.reviewBtn', { n: dueCount })} variant="outline" icon="refresh" onPress={() => router.push(`/quiz/${REVIEW_ROUTE}`)} />}
        <Button
          label={t('home.challengeBtn', { n: challengeSize })}
          variant="outline"
          icon="flash"
          disabled={!canChallenge}
          onPress={() => router.push(`/quiz/${CHALLENGE_ROUTE}`)}
        />
        {!canChallenge && <Text style={styles.hint}>{t('home.needEnroll')}</Text>}
        <Button label={t('home.pickCourse')} variant="secondary" onPress={() => router.push('/courses')} />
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
  legend: { color: colors.textDim, fontSize: font.xs, marginTop: spacing.sm, lineHeight: 16 },
  track: { height: 6, backgroundColor: colors.border, marginTop: spacing.sm },
  fill: { height: 6, backgroundColor: colors.success },
  card: { flexDirection: 'row', gap: spacing.md, alignItems: 'center', backgroundColor: colors.panelAlt, borderColor: colors.border, borderWidth: 1, borderRadius: radius.card, padding: spacing.md },
  cardTitle: { color: colors.text, fontSize: font.md, fontWeight: '700' },
  meta: { fontSize: font.xs, marginTop: 2 },
});
