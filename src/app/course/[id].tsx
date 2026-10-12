import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, SectionBar } from '../../components/ui';
import { CHALLENGE_ID, getCourse, getModules, getQuestionIdsByModule } from '../../db/repo';
import { useT } from '../../i18n';
import { useProgress } from '../../lib/progress';
import { toggleEnrolled, useSettings } from '../../lib/settings';
import { useAsync } from '../../lib/useAsync';
import { colors, font, radius, spacing } from '../../theme/theme';

export default function CourseModules() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = useProgress();
  const { enrolled } = useSettings();
  const isEnrolled = enrolled.includes(id);
  const { data, error } = useAsync(async () => {
    const [course, modules, ids] = await Promise.all([getCourse(id), getModules(id), getQuestionIdsByModule(id)]);
    return { course, modules, ids };
  }, [id]);

  if (error) return <Text style={styles.err}>{error}</Text>;
  if (!data) return <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.primary} />;

  return (
    <FlatList
      contentContainerStyle={{ padding: spacing.lg }}
      ListHeaderComponent={
        <View style={{ gap: spacing.sm }}>
          <SectionBar title={data.course?.title ?? ''} />
          <Button
            label={isEnrolled ? `✓ ${t('courses.enrolled')} — ${t('courses.unenroll')}` : t('courses.enroll')}
            variant={isEnrolled ? 'ghost' : 'primary'}
            onPress={() => toggleEnrolled(id)}
          />
          <Button label={t('courses.random')} variant="ghost" onPress={() => router.push(`/quiz/${CHALLENGE_ID}:${id}`)} />
          <View style={{ height: spacing.sm }} />
        </View>
      }
      data={data.modules}
      keyExtractor={(m) => m.id}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      renderItem={({ item }) => {
        const qids = data.ids[item.id] ?? [];
        const good = qids.filter((q) => p.answered[q]).length;
        const disabled = item.questionCount === 0;
        return (
          <Pressable
            disabled={disabled}
            style={({ pressed }) => [styles.card, disabled && { opacity: 0.5 }, pressed && { opacity: 0.8 }]}
            onPress={() => router.push(`/quiz/${item.id}`)}
          >
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.meta}>
              {disabled ? t('courses.soon') : t('courses.progress', { good, total: item.questionCount })}
              {item.kind !== 'quiz' ? ` · ${item.kind}` : ''}
            </Text>
            {!disabled && (
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${(good / item.questionCount) * 100}%` }]} />
              </View>
            )}
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.panel, borderColor: colors.border, borderWidth: 1, borderRadius: radius, padding: spacing.md },
  title: { color: colors.text, fontSize: font.md, fontWeight: '700' },
  meta: { color: colors.textDim, fontSize: font.xs, marginTop: 4 },
  track: { height: 4, backgroundColor: colors.border, marginTop: spacing.sm },
  fill: { height: 4, backgroundColor: colors.success },
  err: { color: colors.errorBorder, padding: spacing.lg },
});
