import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { DbImage } from '../../components/DbImage';
import { Badge, Button, SectionBar } from '../../components/ui';
import { Key, useT } from '../../i18n';
import { CHALLENGE_ROUTE, EXAM_ROUTE, getCourseView, setEnrolled, useUserDataVersion } from '../../learning';
import { useAccent } from '../../lib/settings';
import { useAsync } from '../../lib/useAsync';
import { colors, font, radius, spacing } from '@quiz/theme';

export default function CourseModules() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Course key={id} id={id} />;
}

function Course({ id }: { id: string }) {
  const t = useT();
  const accent = useAccent();
  const version = useUserDataVersion();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const { data, error } = useAsync(() => getCourseView(id), [id, version], { keepPrevious: true });

  if (error) return <Text style={styles.err}>{error}</Text>;
  if (!data) return <ActivityIndicator style={{ marginTop: spacing.xl }} color={accent.accentText} />;

  const toggleEnrollment = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      await setEnrolled(id, !data.enrolled);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FlatList
      contentContainerStyle={{ padding: spacing.lg }}
      ListHeaderComponent={
        <View style={{ gap: spacing.sm }}>
          <SectionBar title={data.course?.title ?? ''} />
          <Button
            label={data.enrolled ? `✓ ${t('courses.enrolled')} — ${t('courses.unenroll')}` : t('courses.enroll')}
            variant={data.enrolled ? 'secondary' : 'accent'}
            icon={data.enrolled ? 'checkmark-circle' : 'add-circle'}
            disabled={saving}
            onPress={toggleEnrollment}
          />
          {saveError !== null && <Text style={styles.err}>{t('courses.saveError')}: {saveError}</Text>}
          <Button label={t('courses.random')} variant="outline" icon="shuffle" onPress={() => router.push(`/quiz/${CHALLENGE_ROUTE}:${id}`)} />
          {data.course?.exam && <Button label={t('courses.exam')} variant="outline" icon="school" onPress={() => router.push(`/quiz/${EXAM_ROUTE}:${id}`)} />}
          {data.dueCount > 0 && <Text style={styles.due}>{t('courses.due', { n: data.dueCount })}</Text>}
          <View style={{ height: spacing.sm }} />
        </View>
      }
      data={data.modules}
      keyExtractor={(m) => m.module.id}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      renderItem={({ item: { module, counts, bestPercent, badge } }) => {
        const disabled = counts.total === 0;
        return (
          <Pressable
            disabled={disabled}
            style={({ pressed }) => [styles.card, disabled && { opacity: 0.5 }, pressed && { opacity: 0.8 }]}
            onPress={() => router.push(`/quiz/${module.id}`)}
          >
            <DbImage imageId={module.imageId} fixedSize={48} />
            <View style={{ flex: 1 }}>
            <Text style={styles.title}>{module.title}</Text>
            <Text style={styles.meta}>
              {disabled ? t('courses.soon') : t('courses.progress', { good: counts.mastered, total: counts.total })}
              {counts.due > 0 ? ` · ${t('courses.due', { n: counts.due })}` : ''}
              {module.kind !== 'quiz' ? ` · ${module.kind}` : ''}
            </Text>
            {badge && (
              <View style={styles.badgeRow}>
                <Badge label={t(`badge.${badge}` as Key)} tone={BADGE_TONE[badge]} />
                <Text style={styles.meta}>{t('courses.best', { n: bestPercent ?? 0 })}</Text>
              </View>
            )}
            {!disabled && (
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${(counts.mastered / counts.total) * 100}%` }]} />
              </View>
            )}
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textDim} />
          </Pressable>
        );
      }}
    />
  );
}

const BADGE_TONE = { exam_ready: 'success', almost: 'gold', in_progress: 'neutral' } as const;

const styles = StyleSheet.create({
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 6 },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.panelAlt, borderColor: colors.border, borderWidth: 1, borderRadius: radius.card, padding: spacing.md },
  title: { color: colors.text, fontSize: font.md, fontWeight: '700' },
  meta: { color: colors.textDim, fontSize: font.xs, marginTop: 4 },
  due: { color: colors.gold, fontSize: font.xs },
  track: { height: 4, backgroundColor: colors.border, marginTop: spacing.sm },
  fill: { height: 4, backgroundColor: colors.success },
  err: { color: colors.errorBorder, padding: spacing.lg },
});
