import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { CardView, PagerFooter } from '../../components/TheoryViews';
import { useT } from '../../i18n';
import { getTheory, getTheoryLinksForQuestion } from '../../learning';
import { useAccent } from '../../lib/settings';
import { flattenCards } from '../../lib/theory';
import { useAsync } from '../../lib/useAsync';
import { colors, spacing } from '@quiz/theme';

/** „Zobacz w teorii”: pager po kartach powiązanych z pytaniem (`question_theory_links`).
 *  Ten sam widok co karty działu, tylko inny select; powrót nie resetuje quizu (quizKeep). */
export default function RelatedTheoryScreen() {
  const t = useT();
  const accent = useAccent();
  const navigation = useNavigation();
  const { questionId } = useLocalSearchParams<{ questionId: string }>();
  const [index, setIndex] = useState(0);
  const { data, error } = useAsync(() => Promise.all([getTheoryLinksForQuestion(questionId), getTheory()]), [questionId]);

  // Karty w kolejności powiązań; nieistniejące cele pomijamy (seed ich nie przepuszcza, ale bądźmy odporni).
  const cards = useMemo(() => {
    if (!data) return [];
    const [links, theory] = data;
    const byId = new Map(theory.flatMap((g) => flattenCards(g)).map((c) => [c.figure.id, c]));
    return links.flatMap((l) => byId.get(l.targetId) ?? []);
  }, [data]);

  useEffect(() => {
    if (cards.length > 0) navigation.setOptions({ headerTitle: `${t('nav.theory').toUpperCase()} ${index + 1}/${cards.length}` });
  }, [cards.length, index, navigation, t]);

  if (error) return <Text style={styles.err}>{error}</Text>;
  if (!data) return <ActivityIndicator style={{ marginTop: spacing.xl }} color={accent.accentText} />;
  if (cards.length === 0) return <Text style={styles.err}>{t('theory.empty')}</Text>;
  const card = cards[Math.min(index, cards.length - 1)];

  return (
    <View style={{ flex: 1 }}>
      <CardView figure={card.figure} section={card.section} options={card.options} questionId={questionId} />
      <PagerFooter index={index} count={cards.length} onGo={setIndex} />
    </View>
  );
}

const styles = StyleSheet.create({
  err: { color: colors.errorBorder, padding: spacing.lg },
});
