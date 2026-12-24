import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { CardView, PagerFooter } from '../../components/TheoryViews';
import { getTheory } from '../../learning';
import { useT } from '../../i18n';
import { useAccent } from '../../lib/settings';
import { findGroupOfFigure, flattenCards } from '../../lib/theory';
import { useAsync } from '../../lib/useAsync';
import { colors, spacing } from '@quiz/theme';

/** Karta Teorii w swoim dziale: nagłówek „ETYKIETA n/m” (etykieta z opcji działu albo jego tytuł), treść z CardView, pager po kartach działu. */
export default function TheoryCardScreen() {
  const t = useT();
  const accent = useAccent();
  const navigation = useNavigation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error } = useAsync(getTheory, []);

  const group = data ? findGroupOfFigure(data, id) : undefined;
  const cards = group ? flattenCards(group) : [];
  const index = cards.findIndex((c) => c.figure.id === id);
  const card = index >= 0 ? cards[index] : null;

  useEffect(() => {
    if (group && card) navigation.setOptions({ headerTitle: `${(group.options.itemLabel ?? group.title).toUpperCase()} ${index + 1}/${cards.length}` });
  }, [group, card, index, cards.length, navigation]);

  if (error) return <Text style={styles.err}>{error}</Text>;
  if (!data) return <ActivityIndicator style={{ marginTop: spacing.xl }} color={accent.accentText} />;
  if (!card) return <Text style={styles.err}>{t('theory.empty')}</Text>;

  return (
    <View style={{ flex: 1 }}>
      <CardView figure={card.figure} section={card.section} options={card.options} />
      <PagerFooter index={index} count={cards.length} onGo={(i) => router.setParams({ id: cards[i].figure.id })} />
    </View>
  );
}

const styles = StyleSheet.create({
  err: { color: colors.errorBorder, padding: spacing.lg },
});
