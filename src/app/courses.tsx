import { router } from 'expo-router';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { DbImage } from '../components/DbImage';
import { SectionBar } from '../components/ui';
import { getCourses } from '../db/repo';
import { useT } from '../i18n';
import { useAccent, useSettings } from '../lib/settings';
import { useAsync } from '../lib/useAsync';
import { colors, font, radius, spacing } from '../theme/theme';

export default function Courses() {
  const t = useT();
  const accent = useAccent();
  const { enrolled } = useSettings();
  const { data, error } = useAsync(getCourses, []);

  if (error) return <Text style={styles.err}>{error}</Text>;
  if (!data) return <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.primary} />;

  return (
    <FlatList
      contentContainerStyle={{ padding: spacing.lg }}
      ListHeaderComponent={<SectionBar title={t('courses.header', { n: data.length })} />}
      data={data}
      keyExtractor={(c) => c.id}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      renderItem={({ item }) => (
        <Pressable style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]} onPress={() => router.push(`/course/${item.id}`)}>
          <DbImage imageId={item.iconImageId} fixedSize={56} />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={[styles.meta, { color: accent.line }]}>
              {t('courses.counts', { m: item.moduleCount, q: item.questionCount })}
              {enrolled.includes(item.id) ? ` · ✓ ${t('courses.enrolled')}` : ''}
            </Text>
            {item.description && (
              <Text style={styles.desc} numberOfLines={2}>
                {item.description}
              </Text>
            )}
          </View>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: spacing.md, backgroundColor: colors.panel, borderColor: colors.border, borderWidth: 1, borderRadius: radius, padding: spacing.md },
  title: { color: colors.text, fontSize: font.md, fontWeight: '700' },
  meta: { fontSize: font.xs, marginTop: 2 },
  desc: { color: colors.textDim, fontSize: font.xs, marginTop: 4 },
  err: { color: colors.errorBorder, padding: spacing.lg },
});
