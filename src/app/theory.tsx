import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { DbImage } from '../components/DbImage';
import { Chips, SectionBar } from '../components/ui';
import { getTheory } from '../learning';
import type { TheoryChapter } from '../db/types';
import { useT } from '../i18n';
import { useAccent, useSettings } from '../lib/settings';
import { useAsync } from '../lib/useAsync';
import { colors, radius, reading, spacing } from '@quiz/theme';

/** Liczba kart działu (z podrozdziałami). */
function cardCount(ch: TheoryChapter): number {
  return ch.figures.length + ch.children.reduce((n, c) => n + cardCount(c), 0);
}

/** Teoria: działy jako karty (jak lista kursów). */
export default function Theory() {
  const t = useT();
  const accent = useAccent();
  const { lang } = useSettings();
  const [selected, setSelected] = useState<string>();
  const { data, error } = useAsync(getTheory, []);

  if (error) return <Text style={styles.err}>{error}</Text>;
  if (!data) return <ActivityIndicator style={{ marginTop: spacing.xl }} color={accent.accentText} />;
  if (data.length === 0) return <Text style={styles.note}>{t('theory.empty')}</Text>;
  const languages = [...new Set(data.map(ch => ch.lang))];
  const active = selected ?? (languages.includes(lang) ? lang : languages[0]);

  return (
    <FlatList
      contentContainerStyle={{ padding: spacing.lg }}
      ListHeaderComponent={
        <View style={{ gap: spacing.sm, marginBottom: spacing.md }}>
          <SectionBar title={t('nav.theory')} />
          {languages.length > 1 && (
            <Chips options={languages.map(value => ({ value, label: value.toUpperCase() }))}
              value={active} onChange={setSelected} />
          )}
        </View>
      }
      data={data.filter(ch => ch.lang === active)}
      keyExtractor={(g) => g.id}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      renderItem={({ item: g }) => (
        <Pressable
          style={({ pressed }) => [styles.card, pressed && { borderColor: accent.line }]}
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
  title: reading.subheading,
  meta: { ...reading.meta, marginTop: 2 },
  desc: { ...reading.meta, marginTop: 4, maxWidth: reading.measure },
  note: { ...reading.meta, padding: spacing.lg },
  err: { color: colors.errorBorder, padding: spacing.lg },
});
