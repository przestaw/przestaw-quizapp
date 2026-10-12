import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, SectionBar } from '../../components/ui';
import { getCourse, getModules, getQuestionIdsByModule, RANDOM_ID } from '../../db/repo';
import { useProgress } from '../../lib/progress';
import { useAsync } from '../../lib/useAsync';
import { colors, font, radius, spacing } from '../../theme/theme';

export default function CourseModules() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = useProgress();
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
          <SectionBar title={data.course?.title ?? 'Kurs'} />
          <Button label="Losowe pytania z kursu" variant="ghost" onPress={() => router.push(`/quiz/${RANDOM_ID}:${id}`)} />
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
              {disabled ? 'Wkrótce' : `${good} / ${item.questionCount} pytań`}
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
