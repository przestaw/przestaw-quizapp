import { StyleSheet, Text, View } from 'react-native';
import { hasText, textKeys, useT, type TextKey } from '../i18n';
import type { CoachView } from '../learning';
import { useAccent, useSettings } from '../lib/settings';
import { colors, font, radius, spacing } from '@quiz/theme';
import { MascotImage } from './MascotImage';
import { Button } from './ui';

type Props = {
  view: CoachView;
  hasCourses: boolean; // czy użytkownik jest zapisany na jakiś kurs
  onReview: () => void;
  onChallenge: () => void;
  onCourses: () => void;
};

/**
 * Karta dnia na Starcie: maskotka + wpis z puli sytuacji (hierarchia w learning/coach.ts). Pula `coach.<sytuacja>.<n>`
 * (z bazy lub domyślna), wybór stały w ciągu dnia; opcjonalny podtytuł `….sub`. Brak puli = pojedynczy tekst `coach.<sytuacja>`.
 */
export function CoachCard({ view, hasCourses, onReview, onChallenge, onCourses }: Props) {
  const t = useT();
  const accent = useAccent();
  const { lang } = useSettings();

  const pool = textKeys(lang, `coach.${view.situation}.`);
  const key: TextKey = pool.length > 0 ? pool[view.dayHash % pool.length] : `coach.${view.situation}`;
  const subKey = `${key}.sub` as TextKey;
  const sub = pool.length > 0 && hasText(lang, subKey) ? t(subKey, view.params) : null;

  const cta =
    view.state === 'goal_complete'
      ? null
      : view.state === 'review_due'
        ? { label: t('challenge.reviewStart'), onPress: onReview }
        : hasCourses
          ? { label: t('coach.cta'), onPress: onChallenge }
          : { label: t('home.pickCourse'), onPress: onCourses };

  return (
    <View style={[styles.card, { backgroundColor: accent.bar }]}>
      <View style={{ flex: 1, gap: spacing.sm }}>
        <Text style={[styles.title, { color: accent.accentText }]}>{t('coach.title')}</Text>
        <Text style={styles.text}>{t(key, view.params)}</Text>
        {sub && <Text style={styles.sub}>{sub}</Text>}
        {cta && <Button label={cta.label} onPress={cta.onPress} />}
      </View>
      <MascotImage situation={view.situation} size={92} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.sm, paddingTop: spacing.md, borderRadius: radius.insetCard, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.lg },
  title: { fontFamily: 'monospace', fontSize: font.xs, fontWeight: '700', letterSpacing: 1 },
  text: { color: colors.text, fontSize: font.md, fontWeight: '600', lineHeight: 22 },
  sub: { color: colors.textDim, fontSize: font.sm, lineHeight: 19, marginTop: -spacing.xs },
});
