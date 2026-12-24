import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { DbImage } from '../../components/DbImage';
import { SectionBar } from '../../components/ui';
import { getTheory } from '../../learning';
import { useT } from '../../i18n';
import { useAccent } from '../../lib/settings';
import { cardListMeta, flattenCards } from '../../lib/theory';
import { useAsync } from '../../lib/useAsync';
import { colors, font, radius, spacing } from '@quiz/theme';

/** Dział Teorii: jedna lista kart; podrozdział jest etykietą karty. Nagłówek, wstęp i miniatury wg opcji działu z bazy. */
export default function TheorySection() {
  const t = useT();
  const accent = useAccent();
  const navigation = useNavigation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error } = useAsync(getTheory, []);
  const group = data?.find((g) => g.id === id);

  useEffect(() => {
    if (group) navigation.setOptions({ headerTitle: group.title.toUpperCase() });
  }, [group, navigation]);

  if (error) return <Text style={styles.err}>{error}</Text>;
  if (!data) return <ActivityIndicator style={{ marginTop: spacing.xl }} color={accent.accentText} />;
  if (!group) return <Text style={styles.err}>{t('theory.empty')}</Text>;
  const cards = flattenCards(group);
  const o = group.options;

  return (
    <FlatList
      contentContainerStyle={{ padding: spacing.lg }}
      ListHeaderComponent={
        <View style={{ marginBottom: o.intro !== false ? spacing.md : 0 }}>
          <SectionBar title={o.listLabel ? o.listLabel.split('{n}').join(String(cards.length)) : t('theory.cards', { n: cards.length })} />
          {o.intro !== false && (group.description || group.iconImageId != null) && (
            <View style={styles.head}>
              {group.iconImageId != null && <DbImage imageId={group.iconImageId} alt={group.title} fixedSize={56} />}
              {group.description && <Text style={[styles.note, { flex: 1 }]}>{group.description}</Text>}
            </View>
          )}
        </View>
      }
      data={cards}
      keyExtractor={(c) => c.figure.id}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      renderItem={({ item, index }) => (
        <Pressable style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]} onPress={() => router.push(`/card/${item.figure.id}`)}>
          {o.listThumbs !== false && <DbImage imageId={item.figure.imageId} alt={item.figure.title} fixedSize={48} style={styles.thumb} />}
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>
              {index + 1}. {item.figure.title}
            </Text>
            <Text style={[styles.meta, { color: accent.accentText }]}>{cardListMeta(item)}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textDim} />
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  note: { color: colors.textDim, fontSize: font.xs, lineHeight: 17 },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.panelAlt, borderColor: colors.border, borderWidth: 1, borderRadius: radius.card, padding: spacing.md },
  title: { color: colors.text, fontSize: font.md, fontWeight: '700' },
  meta: { fontSize: font.xs, marginTop: 2 },
  thumb: { borderRadius: radius.control },
  err: { color: colors.errorBorder, padding: spacing.lg },
});
