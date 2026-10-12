import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { DbImage } from '../components/DbImage';
import { Button, Panel, SectionBar, Stat } from '../components/ui';
import { CHALLENGE_ID, getCourses, getQuestionIdsByCourse } from '../db/repo';
import { useT } from '../i18n';
import { currentStreakDays, useProgress } from '../lib/progress';
import { useAccent, useSettings } from '../lib/settings';
import { useAsync } from '../lib/useAsync';
import { colors, font, radius, spacing } from '../theme/theme';

export default function Home() {
  const t = useT();
  const p = useProgress();
  const accent = useAccent();
  const { enrolled, challengeSize } = useSettings();
  const canChallenge = enrolled.length > 0;

  const { data } = useAsync(async () => {
    const [courses, ids] = await Promise.all([getCourses(), getQuestionIdsByCourse(enrolled)]);
    return { courses: courses.filter((c) => enrolled.includes(c.id)), ids };
  }, [enrolled.join(',')]);

  // Postęp liczymy wyłącznie po pytaniach zapisanych kursów (odpowiedzi z innych kursów nie wchodzą do licznika).
  const perCourse = (data?.courses ?? []).map((c) => {
    const ids = data?.ids[c.id] ?? [];
    return { course: c, total: ids.length, good: ids.filter((id) => p.answered[id] === true).length, done: ids.filter((id) => id in p.answered).length };
  });
  const total = perCourse.reduce((s, c) => s + c.total, 0);
  const good = perCourse.reduce((s, c) => s + c.good, 0);
  const done = perCourse.reduce((s, c) => s + c.done, 0);

  const streakDays = currentStreakDays(p);

  return (
    <ScrollView contentContainerStyle={styles.c}>
      <Text style={styles.h1}>{t('home.hello')}</Text>
      <Text style={styles.sub}>{t('home.subtitle')}</Text>

      <View style={styles.row}>
        <Stat label={t('home.xp')} value={p.xp} />
        <Stat label={t('home.streak')} value={t(streakDays === 1 ? 'home.day' : 'home.days', { n: streakDays })} />
        <Stat label={t('home.record')} value={p.bestRun} />
      </View>
      <Text style={styles.legend}>{t('home.statsLegend')}</Text>

      <SectionBar title={t('home.goal')} />
      <Panel>
        {canChallenge ? (
          <>
            <Text style={styles.text}>{t('home.mastered', { good, total, done })}</Text>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${total ? Math.min(100, (good / total) * 100) : 0}%` }]} />
            </View>
          </>
        ) : (
          <Text style={styles.hint}>{t('home.noCourses')}</Text>
        )}
      </Panel>

      <SectionBar title={t('home.myCourses')} />
      {perCourse.length === 0 ? (
        <Text style={styles.hint}>{t('home.noCourses')}</Text>
      ) : (
        <View style={{ gap: spacing.sm }}>
          {perCourse.map(({ course, total: tt, good: gg }) => (
            <Pressable key={course.id} style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]} onPress={() => router.push(`/course/${course.id}`)}>
              <DbImage imageId={course.iconImageId} fixedSize={44} />
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle} numberOfLines={1}>
                  {course.title}
                </Text>
                <Text style={[styles.meta, { color: accent.line }]}>{t('home.courseProgress', { good: gg, total: tt })}</Text>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${tt ? (gg / tt) * 100 : 0}%` }]} />
                </View>
              </View>
            </Pressable>
          ))}
        </View>
      )}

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
  legend: { color: colors.textDim, fontSize: font.xs, marginTop: spacing.sm, lineHeight: 16 },
  track: { height: 6, backgroundColor: colors.border, marginTop: spacing.sm },
  fill: { height: 6, backgroundColor: colors.success },
  card: { flexDirection: 'row', gap: spacing.md, alignItems: 'center', backgroundColor: colors.panel, borderColor: colors.border, borderWidth: 1, borderRadius: radius, padding: spacing.md },
  cardTitle: { color: colors.text, fontSize: font.md, fontWeight: '700' },
  meta: { fontSize: font.xs, marginTop: 2 },
});
