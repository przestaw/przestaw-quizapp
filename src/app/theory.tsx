import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { DbImage } from '../components/DbImage';
import { SectionBar } from '../components/ui';
import { getTheory } from '../learning';
import type { TheoryChapter } from '../db/types';
import { useT } from '../i18n';
import { useAccent } from '../lib/settings';
import { useAsync } from '../lib/useAsync';
import { colors, font, radius, spacing } from '@quiz/theme';

/** Liczba kart działu (z podrozdziałami). */
function cardCount(ch: TheoryChapter): number {
  return ch.figures.length + ch.children.reduce((n, c) => n + cardCount(c), 0);
}

/** Teoria: działy jako karty (jak lista kursów). */
export default function Theory() {
  const t = useT();
  const accent = useAccent();
  const { data, error } = useAsync(getTheory, []);

  if (error) return <Text style={styles.err}>{error}</Text>;
  if (!data) return <ActivityIndicator style={{ marginTop: spacing.xl }} color={accent.accentText} />;
  if (data.length === 0) return <Text style={styles.note}>{t('theory.empty')}</Text>;

  return (
    <FlatList
      contentContainerStyle={{ padding: spacing.lg }}
      ListHeaderComponent={<SectionBar title={t('nav.theory')} />}
      data={data}
      keyExtractor={(g) => g.id}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      renderItem={({ item: g }) => (
        <Pressable
          style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
          onPress={() => router.push(`/section/${g.id}`)}
        >
          {g.iconImageId != null ? <DbImage imageId={g.iconImageId} alt={g.title} fixedSize={56} /> : <View style={styles.iconPlaceholder} />}
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{g.title}</Text>
            <Text style={[styles.meta, { color: accent.accentText }]}>{t('theory.cards', { n: cardCount(g) })}</Text>
            {g.description && (
              <Text style={styles.desc} numberOfLines={2}>
                {g.description}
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
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.panelAlt, borderColor: colors.border, borderWidth: 1, borderRadius: radius.card, padding: spacing.md },
  iconPlaceholder: { width: 56, height: 56 },
  title: { color: colors.text, fontSize: font.md, fontWeight: '700' },
  meta: { fontSize: font.xs, marginTop: 2 },
  desc: { color: colors.textDim, fontSize: font.xs, marginTop: 4 },
  note: { color: colors.textDim, fontSize: font.xs, padding: spacing.lg },
  err: { color: colors.errorBorder, padding: spacing.lg },
});
