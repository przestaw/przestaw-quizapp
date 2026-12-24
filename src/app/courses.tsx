import { router } from 'expo-router';
import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { DbImage } from '../components/DbImage';
import { Chips, SectionBar } from '../components/ui';
import { useT } from '../i18n';
import { getCourseList, useUserDataVersion } from '../learning';
import { useAccent } from '../lib/settings';
import { useAsync } from '../lib/useAsync';
import { colors, font, radius, spacing } from '@quiz/theme';

export default function Courses() {
  const t = useT();
  const accent = useAccent();
  const version = useUserDataVersion();
  const [lang, setLang] = useState<'all' | 'pl' | 'en'>('all');
  const { data, error } = useAsync(getCourseList, [version], { keepPrevious: true });

  if (error) return <Text style={styles.err}>{error}</Text>;
  if (!data) return <ActivityIndicator style={{ marginTop: spacing.xl }} color={accent.accentText} />;
  const visible = data.filter(({ course }) => lang === 'all' || course.lang === lang);

  return (
    <FlatList
      contentContainerStyle={{ padding: spacing.lg }}
      ListHeaderComponent={
        <View style={{ gap: spacing.sm, marginBottom: spacing.md }}>
          <SectionBar title={t('courses.header', { n: visible.length })} />
          <Chips
            options={[{ value: 'all' as const, label: t('courses.allLanguages') }, { value: 'pl' as const, label: 'PL' }, { value: 'en' as const, label: 'EN' }]}
            value={lang}
            onChange={setLang}
          />
        </View>
      }
      data={visible}
      keyExtractor={(c) => c.course.id}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      renderItem={({ item: { course, enrolled } }) => (
        <Pressable style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]} onPress={() => router.push(`/course/${course.id}`)}>
          <DbImage imageId={course.iconImageId} fixedSize={56} />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{course.title}</Text>
            <Text style={[styles.meta, { color: accent.accentText }]}>
              {t('courses.counts', { m: course.moduleCount, q: course.questionCount })}
              {` · ${course.lang.toUpperCase()}`}
              {enrolled ? ` · ✓ ${t('courses.enrolled')}` : ''}
            </Text>
            {course.description && (
              <Text style={styles.desc} numberOfLines={2}>
                {course.description}
              </Text>
            )}
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textDim} />
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: spacing.md, backgroundColor: colors.panelAlt, borderColor: colors.border, borderWidth: 1, borderRadius: radius.card, padding: spacing.md },
  title: { color: colors.text, fontSize: font.md, fontWeight: '700' },
  meta: { fontSize: font.xs, marginTop: 2 },
  desc: { color: colors.textDim, fontSize: font.xs, marginTop: 4 },
  err: { color: colors.errorBorder, padding: spacing.lg },
});
