import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, SectionBar } from '../components/ui';
import { tNow, useT } from '../i18n';
import { useAccent, useSettings } from '../lib/settings';
import { createSurveySession, dayKey, getSurveys, getSurveySessions, type SurveySession } from '../surveys';
import { countAnswers, nextCode } from '../surveys/logic';
import type { Answers, Survey } from '../surveys/types';
import { colors, font, radius, spacing } from '@quiz/theme';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const codeOf = (survey: Survey, s: SurveySession) => String(s.answers[survey.participant.codeField] ?? '');

export default function Surveys() {
  const t = useT();
  const accent = useAccent();
  const { lang } = useSettings();
  const surveys = getSurveys();
  const [data, setData] = useState<SurveySession[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Ekran w drawerze zostaje zamontowany, więc listę odświeża powrót na ekran.
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      getSurveySessions()
        .then((d) => alive && (setData(d), setError('')))
        .catch((e) => alive && setError(message(e)));
      return () => {
        alive = false;
      };
    }, []),
  );

  const guarded = (fn: () => Promise<void>) => async () => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      Alert.alert(tNow('surveys.error'), message(e));
    } finally {
      setBusy(false);
    }
  };

  if (error) return <Text style={styles.err}>{error}</Text>;
  if (!data) return <ActivityIndicator style={{ marginTop: spacing.xl }} color={accent.accentText} />;

  const create = (survey: Survey) =>
    guarded(async () => {
      const own = data.filter((s) => s.surveyId === survey.id);
      const p = survey.participant;
      // Pola z `carryOver` (np. miejsce, badacz) zwykle się powtarzają, więc przechodzą z ostatniej ankiety.
      const answers: Answers = { [p.codeField]: nextCode(p, own.map((s) => codeOf(survey, s))) };
      if (p.dateField) answers[p.dateField] = dayKey(new Date());
      for (const key of p.carryOver) {
        const v = own[0]?.answers[key];
        if (v !== undefined) answers[key] = v;
      }
      const id = await createSurveySession(survey.id, answers);
      router.push(`/survey/${id}`);
    });

  return (
    <FlatList
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xl * 2 }}
      ListHeaderComponent={
        <View style={{ gap: spacing.sm }}>
          <Text style={styles.dim}>{t('surveys.desc')}</Text>
          {surveys.map((s) => (
            <Button key={s.id} icon="add" label={surveys.length === 1 ? t('surveys.new') : `${t('surveys.new')}: ${s.title}`} disabled={busy} onPress={create(s)} />
          ))}
          <SectionBar title={t('surveys.saved', { n: data.length })} />
        </View>
      }
      ListEmptyComponent={<Text style={styles.dim}>{t('surveys.empty')}</Text>}
      // Eksport rzadziej niż nowa ankieta, więc pod listą: na górze zostaje jedna główna akcja.
      ListFooterComponent={
        <View style={{ gap: spacing.sm }}>
          <SectionBar title={t('surveys.export')} />
          <Button label={t('surveys.exportOpen')} icon="download-outline" variant="secondary" disabled={busy} onPress={() => router.push('/export')} />
        </View>
      }
      data={data}
      keyExtractor={(s) => s.id}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      renderItem={({ item }) => {
        const survey = surveys.find((s) => s.id === item.surveyId);
        if (!survey) return <Text style={styles.err}>{t('surveys.unknownSurvey', { id: item.surveyId })}</Text>;
        const { done, total } = countAnswers(survey.sections, item.answers);
        const complete = done === total;
        const date = new Date(item.createdAt).toLocaleDateString(lang === 'pl' ? 'pl-PL' : 'en-GB');
        return (
          <Pressable
            style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]}
            onPress={() => router.push(`/survey/${item.id}`)}
            accessibilityRole="button"
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.code}>{codeOf(survey, item) || '—'}</Text>
              <Text style={[styles.meta, { color: complete ? colors.successBorder : accent.accentText }]}>
                {surveys.length === 1 ? '' : `${survey.title} · `}
                {date} · {complete ? `✓ ${t('surveys.complete')}` : t('surveys.answered', { done, total })}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textDim} />
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  err: { color: colors.errorBorder, padding: spacing.lg },
  dim: { color: colors.textDim, fontSize: font.sm, lineHeight: 20 },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.panel, borderColor: colors.border, borderWidth: 1, borderRadius: radius.card, padding: spacing.md, minHeight: 64 },
  code: { color: colors.text, fontSize: font.md, fontWeight: '700' },
  meta: { fontSize: font.xs, marginTop: 2 },
});




