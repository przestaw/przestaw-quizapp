import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useT } from '../i18n';
import type { SessionResult } from '../learning';
import { useAccent } from '../lib/settings';
import { colors, font, radius, spacing } from '@quiz/theme';
import { MascotImage, type MascotSituation } from './MascotImage';
import { DbImage } from './DbImage';
import { ExplanationBlock, OptionContent } from './QuizParts';
import { Button, Panel, SectionBar } from './ui';

type Props = {
  result: SessionResult | null; // null = jeszcze zapisujemy próbę
  correct: number; // lokalny wynik na czas zapisu
  total: number;
  error: string | null;
  onAgain: () => void;
  onClose: () => void;
};

/** Ekran „Knowledge Strengthened”: trafność, XP z animowanym paskiem poziomu, ranga, bilans SRS, przegląd błędów. */
export function ResultView({ result, correct, total, error, onAgain, onClose }: Props) {
  const t = useT();
  const accent = useAccent();
  const [showMistakes, setShowMistakes] = useState(false);

  const percent = result?.exam?.percent ?? result?.summary.percent ?? (total ? Math.round((correct / total) * 100) : 0);
  const into = result?.stats.xpIntoLevel ?? 0;
  const per = result?.stats.xpPerLevel ?? 500;
  const earned = result?.summary.xpEarned ?? 0;
  const startFraction = result?.summary.leveledUp ? 0 : Math.max(0, into - earned) / per;

  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!result) return;
    anim.setValue(startFraction);
    Animated.timing(anim, { toValue: into / per, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [result, anim, startFraction, into, per]);
  const barWidth = anim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  // Sytuacja maskotki wg wyniku (progi 90/75/60%); awans rangi lub wykonanie celu dnia ma pierwszeństwo, niezaliczony egzamin
  // ma własną sytuację (chyba że wynik < 60%).
  const score: MascotSituation = percent >= 90 ? 'score_top' : percent >= 75 ? 'score_good' : percent >= 60 ? 'score_mid' : 'score_low';
  const situation: MascotSituation = result?.exam
    ? result.exam.passed
      ? 'exam_passed'
      : score === 'score_low'
        ? 'score_low'
        : 'exam_failed'
    : result?.rankChanged || result?.summary.goalJustCompleted
      ? 'celebrate'
      : score;

  return (
    <ScrollView contentContainerStyle={styles.c}>
      <View style={{ alignItems: 'center' }}>
        <MascotImage situation={situation} size={120} />
        <Text style={styles.title}>{t('result.title')}</Text>
      </View>

      <View style={styles.row}>
        <View style={[styles.ring, { borderColor: percent >= 60 ? colors.successBorder : colors.gold }]}>
          <Text style={styles.percent}>{percent}%</Text>
          <Text style={styles.dim}>{t('result.accuracy')}</Text>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.big}>
            {correct} / {total}
          </Text>
          <Text style={styles.text}>{t('result.concepts', { n: result?.strengthened ?? correct })}</Text>
          {!!result?.newlyMastered && <Text style={[styles.text, { color: colors.successBorder }]}>{t('result.mastered', { n: result.newlyMastered })}</Text>}
        </View>
      </View>

      {result?.exam && (
        <Panel style={{ gap: 4, borderColor: result.exam.passed ? colors.successBorder : colors.errorBorder }}>
          <Text style={[styles.big, { fontSize: font.lg, color: result.exam.passed ? colors.successBorder : colors.errorBorder }]}>
            {t(result.exam.passed ? 'exam.passed' : 'exam.failed')}
          </Text>
          <Text style={styles.text}>{t('exam.threshold', { p: result.exam.passPercent, a: result.exam.answered, n: result.exam.total })}</Text>
          {result.exam.byModule.map((m) => (
            <Text key={m.moduleId} style={styles.dim}>
              {m.title}: {m.correct} / {m.total}
            </Text>
          ))}
        </Panel>
      )}

      {result?.summary.goalJustCompleted && <Text style={[styles.levelUp, { textAlign: 'center' }]}>{t('result.goalDone')}</Text>}
      {!!result?.revealedCount && <Text style={styles.dim}>{t('result.revealed', { n: result.revealedCount })}</Text>}

      {!result && !error && <Text style={styles.dim}>{t('result.saving')}</Text>}
      {error && <Text style={styles.err}>{error}</Text>}

      {result && (
        <>
          <SectionBar title={`+${earned} XP`} />
          <Panel style={{ gap: spacing.sm }}>
            <Text style={styles.text}>{t('result.level', { n: result.stats.level, into, per })}</Text>
            <View style={styles.track}>
              <Animated.View style={[styles.fill, { width: barWidth, backgroundColor: accent.line }]} />
            </View>
            {result.summary.leveledUp && <Text style={styles.levelUp}>{t('result.levelUp', { n: result.summary.levelAfter })}</Text>}
            {result.rankChanged && result.rankAfter && <Text style={styles.levelUp}>{t('result.newRank', { rank: t(`rank.${result.rankAfter}`) })}</Text>}
          </Panel>

          {result.srsBalance.length > 0 && (
            <>
              <SectionBar title={t('result.srs')} />
              <Panel style={{ gap: 4 }}>
                {result.srsBalance.map((b) => (
                  <Text key={b.days} style={styles.text}>
                    {b.days <= 1 ? t('result.srsTomorrow', { n: b.count }) : t('result.srsInDays', { days: b.days, n: b.count })}
                  </Text>
                ))}
              </Panel>
            </>
          )}

          <SectionBar title={result.mistakes.length ? t('result.mistakes', { n: result.mistakes.length }) : t('result.noMistakes')} />
          {result.mistakes.length > 0 && (
            <View style={{ gap: spacing.sm }}>
              <Button label={showMistakes ? t('result.hideMistakes') : t('result.showMistakes', { n: result.mistakes.length })} variant="outline" onPress={() => setShowMistakes((s) => !s)} />
              {showMistakes &&
                result.mistakes.map(({ question }) => (
                  <Panel key={question.id} style={{ gap: 6, borderColor: colors.errorBorder }}>
                    <Text style={styles.question}>{question.text}</Text>
                    <DbImage imageId={question.imageId} alt={question.imageAlt} />
                    <Text style={styles.dim}>{t('result.correctAnswer')}</Text>
                    {question.options
                      .filter((o) => o.correct)
                      .map((o) => (
                        <OptionContent key={o.id} option={o} textStyle={{ color: colors.successBorder }} />
                      ))}
                    <ExplanationBlock text={question.explanation} images={question.explanationImages} lang={question.lang} />
                  </Panel>
                ))}
            </View>
          )}
        </>
      )}

      <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
        <Button label={t('quiz.again')} onPress={onAgain} />
        <Button label={t('quiz.finish')} variant="secondary" onPress={onClose} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  c: { padding: spacing.lg, paddingBottom: spacing.xl * 2 },
  title: { color: colors.text, fontSize: font.xl, fontWeight: '800', marginTop: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginTop: spacing.lg },
  ring: { width: 96, height: 96, borderRadius: 48, borderWidth: 5, alignItems: 'center', justifyContent: 'center' },
  percent: { color: colors.text, fontSize: font.lg, fontWeight: '800' },
  big: { color: colors.text, fontSize: 32, fontWeight: '800' },
  text: { color: colors.text, fontSize: font.sm, lineHeight: 20 },
  question: { color: colors.text, fontSize: font.sm, fontWeight: '700', lineHeight: 20 },
  dim: { color: colors.textDim, fontSize: font.xs, lineHeight: 17 },
  err: { color: colors.errorBorder, padding: spacing.sm },
  track: { height: 10, backgroundColor: colors.border, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: 10 },
  levelUp: { color: colors.gold, fontSize: font.md, fontWeight: '800' },
});
