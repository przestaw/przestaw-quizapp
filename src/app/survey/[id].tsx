import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SurveyItem } from '../../components/SurveyParts';
import { Button, SectionBar } from '../../components/ui';
import { tNow, useT } from '../../i18n';
import { useAccent } from '../../lib/settings';
import { useAsync } from '../../lib/useAsync';
import { deleteSurveySession, getSurvey, getSurveySession, saveSurveyAnswers } from '../../surveys';
import { blockingSections, countAnswers, isVisible } from '../../surveys/logic';
import type { Answers, Survey } from '../../surveys/types';
import { colors, font, radius, spacing } from '@quiz/theme';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const close = () => router.replace('/surveys');

// Ekran w drawerze nie jest odmontowywany po wyjściu (jak quiz), więc po opuszczeniu startujemy od nowa.
export default function SurveyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [epoch, setEpoch] = useState(0);
  useFocusEffect(useCallback(() => () => setEpoch((e) => e + 1), []));
  return <SurveyLoader key={`${id}-${epoch}`} id={id} />;
}

function SurveyLoader({ id }: { id: string }) {
  const t = useT();
  const accent = useAccent();
  const { data, error } = useAsync(async () => {
    const session = await getSurveySession(id);
    if (!session) throw new Error(tNow('surveys.notFound'));
    return { session, survey: getSurvey(session.surveyId) };
  }, [id]);
  if (error)
    return (
      <View style={{ padding: spacing.lg, gap: spacing.lg }}>
        <Text style={{ color: colors.errorBorder }}>{error}</Text>
        <Button label={t('surveys.backToList')} variant="secondary" onPress={close} />
      </View>
    );
  if (!data) return <ActivityIndicator style={{ marginTop: spacing.xl }} color={accent.accentText} />;
  return <SurveyForm id={id} survey={data.survey} initial={data.session.answers} />;
}

function SurveyForm({ id, survey, initial }: { id: string; survey: Survey; initial: Answers }) {
  const t = useT();
  const accent = useAccent();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const sections = survey.sections;
  const groups = [...new Set(sections.map((s) => s.survey))];
  const [answers, setAnswers] = useState(initial);
  const latest = useRef(initial);
  const [page, setPage] = useState<number | null>(null); // null = spis części
  const [saveError, setSaveError] = useState('');

  // Systemowe „wstecz” z części formularza wraca do spisu, a nie zamyka ankiety.
  // useFocusEffect, bo ekran zostaje zamontowany także po wyjściu.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (page === null) close();
        else setPage(null);
        return true;
      });
      return () => sub.remove();
    }, [page]),
  );

  const change = (key: string, value: string | string[]) => {
    latest.current = { ...latest.current, [key]: value };
    setAnswers(latest.current);
    saveSurveyAnswers(id, latest.current)
      .then(() => setSaveError(''))
      .catch((e) => setSaveError(message(e)));
  };

  const remove = () =>
    Alert.alert(tNow('surveys.deleteTitle'), tNow('surveys.deleteBody'), [
      { text: tNow('settings.cancel'), style: 'cancel' },
      {
        text: tNow('surveys.delete'),
        style: 'destructive',
        onPress: () =>
          deleteSurveySession(id)
            .then(close)
            .catch((e) => Alert.alert(tNow('surveys.error'), message(e))),
      },
    ]);

  const errorBar = saveError !== '' && <Text style={styles.saveError}>{t('surveys.saveError', { e: saveError })}</Text>;

  if (page === null) {
    const all = countAnswers(sections, answers);
    return (
      <View style={{ flex: 1 }}>
        {errorBar}
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xl * 2 }}>
          <Text style={styles.code}>{String(answers[survey.participant.codeField] || '—')}</Text>
          <Text style={styles.dim}>{t('surveys.progress', { done: all.done, total: all.total })}</Text>
          <View style={[styles.track, { borderRadius: radius.pill }]}>
            <View style={[styles.fill, { backgroundColor: accent.line, width: `${all.total ? (all.done / all.total) * 100 : 100}%` }]} />
          </View>
          {groups.map((group) => (
            <View key={group}>
              <SectionBar title={group} />
              <View style={{ gap: spacing.sm }}>
                {sections.map((s, i) => {
                  if (s.survey !== group) return null;
                  const { done, total } = countAnswers([s], answers);
                  const complete = done === total;
                  return (
                    <Pressable
                      key={s.id}
                      style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]}
                      onPress={() => setPage(i)}
                      accessibilityRole="button"
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.cardTitle}>{s.title}</Text>
                        <Text style={[styles.meta, { color: complete ? colors.successBorder : accent.accentText }]}>
                          {complete ? `✓ ${t('surveys.complete')}` : t('surveys.answered', { done, total })}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={20} color={colors.textDim} />
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}
          <View style={{ marginTop: spacing.xl, gap: spacing.sm }}>
            <Button label={t('surveys.backToList')} onPress={close} />
            <Button label={t('surveys.delete')} variant="secondary" onPress={remove} />
          </View>
        </ScrollView>
      </View>
    );
  }

  const section = sections[page];
  const { done, total } = countAnswers([section], answers);
  const blocking = blockingSections(sections, page, answers);
  const last = page === sections.length - 1;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={headerHeight}>
      {errorBar}
      <View style={styles.progressRow}>
        <Text style={[styles.dim, { flex: 1 }]} numberOfLines={1}>
          {section.survey}
        </Text>
        <Text style={styles.dim}>
          {page + 1}/{sections.length}
        </Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { backgroundColor: accent.line, width: `${((page + 1) / sections.length) * 100}%` }]} />
      </View>
      <ScrollView key={section.id} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.lg, gap: spacing.xl, paddingBottom: spacing.xl * 2 }}>
        <Text style={styles.title}>{section.title}</Text>
        {section.items
          .filter((i) => isVisible(i, answers))
          .map((i) => (
            <SurveyItem key={i.id} item={i} answers={answers} onChange={change} />
          ))}
        {blocking.length > 0 && (
          <View style={{ gap: spacing.sm }}>
            <Text style={styles.warn}>{t('surveys.dependsOn')}</Text>
            {blocking.map((b) => (
              <Button key={sections[b].id} label={sections[b].title} variant="outline" onPress={() => setPage(b)} />
            ))}
          </View>
        )}
        {done < total && <Text style={styles.warn}>{t('surveys.missing', { n: total - done })}</Text>}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: spacing.lg + insets.bottom }]}>
        <View style={{ flex: 1 }}>
          <Button label={t('surveys.prev')} variant="secondary" onPress={() => setPage(page === 0 ? null : page - 1)} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label={last ? t('surveys.finish') : t('surveys.next')} onPress={() => setPage(last ? null : page + 1)} />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  code: { color: colors.text, fontSize: font.xl, fontWeight: '800' },
  dim: { color: colors.textDim, fontSize: font.sm },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.panel, borderColor: colors.border, borderWidth: 1, borderRadius: radius.card, padding: spacing.md, minHeight: 52 },
  cardTitle: { color: colors.text, fontSize: font.md, fontWeight: '700' },
  meta: { fontSize: font.xs, marginTop: 2 },
  title: { color: colors.text, fontSize: font.lg, fontWeight: '800' },
  progressRow: { flexDirection: 'row', gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  track: { height: 3, backgroundColor: colors.border, marginTop: spacing.sm },
  fill: { height: 3 },
  warn: { color: colors.gold, fontSize: font.sm, lineHeight: 20 },
  saveError: { color: colors.errorBorder, backgroundColor: colors.errorSoft, padding: spacing.md, fontSize: font.sm },
  footer: { flexDirection: 'row', gap: spacing.sm, padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bg },
});

