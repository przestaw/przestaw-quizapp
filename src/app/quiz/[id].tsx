import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { DbImage } from '../../components/DbImage';
import { ExplanationBlock, OptionCard } from '../../components/QuizParts';
import { Button, Panel } from '../../components/ui';
import { CHALLENGE_ID, getChallenge, getLesson, getModule, isCorrect } from '../../db/repo';
import { tNow, useT } from '../../i18n';
import { getProgress, loadProgress, recordAnswer } from '../../lib/progress';
import { getSettings, useSettings } from '../../lib/settings';
import { useAsync } from '../../lib/useAsync';
import { colors, font, spacing } from '../../theme/theme';

// Ekran w drawerze nie jest odmontowywany po wyjściu, więc po każdym opuszczeniu startujemy z czystą sesją.
export default function QuizScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [epoch, setEpoch] = useState(0);
  useFocusEffect(useCallback(() => () => setEpoch((e) => e + 1), []));
  return <QuizSession key={`${id}-${epoch}`} id={id} />;
}

/** Lekcja (moduł) lub wyzwanie ('challenge' = zapisane kursy, 'challenge:<courseId>' = jeden kurs). */
async function loadSession(id: string) {
  await loadProgress();
  const s = getSettings();
  if (id === CHALLENGE_ID || id.startsWith(`${CHALLENGE_ID}:`)) {
    const courseIds = id.includes(':') ? [id.split(':')[1]] : s.enrolled;
    return { questions: await getChallenge(courseIds, s.challengeSize), title: tNow('quiz.challenge') };
  }
  const [questions, module] = await Promise.all([getLesson(id, s.lessonSize, getProgress().answered), getModule(id)]);
  return { questions, title: module?.title ?? tNow('quiz.lesson') };
}

function QuizSession({ id }: { id: string }) {
  const t = useT();
  const { instantAnswer } = useSettings();
  const [run, setRun] = useState(0); // zmiana = nowa sesja ("Jeszcze raz")
  const { data, error } = useAsync(() => loadSession(id), [id, run]);

  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const [results, setResults] = useState<boolean[]>([]);

  if (error) return <Text style={styles.err}>{error}</Text>;
  if (!data) return <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.primary} />;

  const { questions, title } = data;
  if (questions.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.text}>{t('quiz.empty')}</Text>
      </View>
    );
  }

  if (index >= questions.length) {
    const good = results.filter(Boolean).length;
    return (
      <View style={[styles.center, { gap: spacing.lg }]}>
        <Text style={styles.big}>
          {good} / {questions.length}
        </Text>
        <Text style={styles.dim}>{t('quiz.score')}</Text>
        <View style={{ gap: spacing.sm, alignSelf: 'stretch', paddingHorizontal: spacing.xl }}>
          <Button
            label={t('quiz.again')}
            onPress={() => {
              setIndex(0);
              setResults([]);
              setSelected([]);
              setChecked(false);
              setRun((r) => r + 1);
            }}
          />
          <Button label={t('quiz.finish')} variant="ghost" onPress={() => router.replace('/courses')} />
        </View>
      </View>
    );
  }

  const q = questions[index];
  const ok = checked && isCorrect(q, selected);
  // Odpowiedź po dotknięciu dotyczy tylko pytań jednokrotnego wyboru.
  const auto = instantAnswer && !q.multi;

  const check = (sel: string[]) => {
    const correct = isCorrect(q, sel);
    setChecked(true);
    setResults((r) => [...r, correct]);
    recordAnswer(q.id, correct);
  };

  const toggle = (optId: string) => {
    if (checked) return;
    if (!q.multi) {
      setSelected([optId]);
      if (auto) check([optId]);
      return;
    }
    setSelected((s) => (s.includes(optId) ? s.filter((x) => x !== optId) : [...s, optId]));
  };

  const next = () => {
    setIndex((i) => i + 1);
    setSelected([]);
    setChecked(false);
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.progressRow}>
        <Text style={styles.dim} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.dim}>
          {index + 1}/{questions.length}
        </Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${((index + (checked ? 1 : 0)) / questions.length) * 100}%` }]} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}>
        <Text style={styles.question}>{q.text}</Text>
        <DbImage imageId={q.imageId} alt={q.imageAlt} />
        {q.hint && <Text style={styles.hint}>💡 {q.hint}</Text>}
        {q.multi && <Text style={styles.dim}>{t('quiz.multi')}</Text>}

        {q.options.map((o, i) => (
          <OptionCard key={o.id} option={o} index={i} selected={selected.includes(o.id)} checked={checked} onPress={() => toggle(o.id)} />
        ))}

        {checked && (
          <>
            <Panel style={{ borderColor: ok ? colors.successBorder : colors.errorBorder, backgroundColor: ok ? colors.successSoft : colors.errorSoft }}>
              <Text style={[styles.verdict, { color: ok ? colors.successBorder : colors.errorBorder }]}>{ok ? t('quiz.correct') : t('quiz.incorrect')}</Text>
            </Panel>
            <ExplanationBlock text={q.explanation} images={q.explanationImages} />
            {q.mnemonic && (
              <Panel style={{ borderColor: colors.gold, backgroundColor: colors.goldSoft }}>
                <Text style={[styles.label, { color: colors.gold }]}>{t('quiz.memoryAid')}</Text>
                <Text style={styles.text}>{q.mnemonic}</Text>
              </Panel>
            )}
          </>
        )}
      </ScrollView>

      {(checked || !auto) && (
        <View style={styles.footer}>
          {checked ? (
            <Button label={index + 1 === questions.length ? t('quiz.finish') : t('quiz.next')} onPress={next} />
          ) : (
            <Button label={t('quiz.check')} onPress={() => check(selected)} disabled={selected.length === 0} />
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  err: { color: colors.errorBorder, padding: spacing.lg },
  big: { color: colors.text, fontSize: 56, fontWeight: '800' },
  dim: { color: colors.textDim, fontSize: font.xs, letterSpacing: 0.5 },
  text: { color: colors.text, fontSize: font.sm, lineHeight: 20 },
  label: { fontSize: font.xs, fontWeight: '800', letterSpacing: 1.2, marginBottom: 4 },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.md },
  track: { height: 3, backgroundColor: colors.border, marginTop: spacing.sm },
  fill: { height: 3, backgroundColor: colors.success },
  question: { color: colors.text, fontSize: font.lg, fontWeight: '700', lineHeight: 26 },
  hint: { color: colors.textDim, fontSize: font.sm, fontStyle: 'italic' },
  verdict: { fontSize: font.md, fontWeight: '800' },
  footer: { padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bg },
});
