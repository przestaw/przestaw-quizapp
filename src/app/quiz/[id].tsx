import { router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cancelAudioScope, playUiEvent, type AudioScope } from '../../audio/player';
import { completionSounds } from '../../audio/policy';
import { DbImage } from '../../components/DbImage';
import { GlossaryText } from '../../components/GlossaryText';
import { ExplanationBlock, OptionCard } from '../../components/QuizParts';
import { MascotImage } from '../../components/MascotImage';
import { ResultView } from '../../components/ResultView';
import { Button, Panel } from '../../components/ui';
import { tNow, useT } from '../../i18n';
import { answerQuestion, canRevealAnswer, EXAM_ROUTE, examQueue, finishSession, getExamInfo, isCorrect, openSession, revealQuestion, type AnswerOutcome, type ExamAnswer, type ExamQueueState, type Session, type SessionResult } from '../../learning';
import { setLeaveGuard } from '../../lib/leaveGuard';
import { consumeKeepQuizOnBlur } from '../../lib/quizKeep';
import { SeeInTheory } from '../../components/TheoryLinks';
import { useAccent, useSettings } from '../../lib/settings';
import { useAsync } from '../../lib/useAsync';
import { colors, font, spacing } from '@quiz/theme';

// Drawer zachowuje ekran w tle. Nie montujemy tam nowej próby.
export default function QuizScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [active, setActive] = useState(false);
  useFocusEffect(useCallback(() => {
    setActive(true);
    return () => { if (!consumeKeepQuizOnBlur()) setActive(false); };
  }, []));
  return active ? <QuizEntry key={id} id={id} /> : null;
}

function QuizEntry({ id }: { id: string }) {
  const [run, setRun] = useState(0);
  const [started, setStarted] = useState(false);
  const abandon = useCallback(() => setStarted(false), []);
  const t = useT();
  const examCourseId = id.startsWith(`${EXAM_ROUTE}:`) ? id.slice(EXAM_ROUTE.length + 1) : null;
  const { data: exam, error: examError } = useAsync(() => (examCourseId ? getExamInfo(examCourseId) : Promise.resolve(null)), [examCourseId]);
  // Egzamin: najpierw zasady, dopiero „Start” otwiera próbę i uruchamia zegar.
  if (id.startsWith(`${EXAM_ROUTE}:`) && !started) {
    return (
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
        <View style={{ alignItems: 'center' }}>
          <MascotImage situation="exam_intro" size={140} />
        </View>
        <Panel style={{ gap: spacing.sm }}>
          <Text style={styles.question}>{t('exam.title')}</Text>
          {exam && <Text style={styles.text}>{t('exam.rules', { q: exam.questions, m: exam.minutes, p: exam.passPercent })}</Text>}
          {examError && <Text style={styles.err}>{examError}</Text>}
        </Panel>
        <Button label={t('exam.start')} disabled={!exam || exam.questions === 0 || !!examError} onPress={() => setStarted(true)} />
      </ScrollView>
    );
  }
  return <QuizSession key={run} id={id} onAbandon={abandon} onAgain={() => setRun((r) => r + 1)} />;
}

const fmtTime = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

function QuizSession({ id, onAbandon, onAgain }: { id: string; onAbandon: () => void; onAgain: () => void }) {
  const t = useT();
  const navigation = useNavigation();
  const { bottom } = useSafeAreaInsets();
  const { instantAnswer } = useSettings();
  const accent = useAccent();
  const opening = useRef<Promise<Session> | null>(null);
  const { data: session, error } = useAsync(() => opening.current ??= openSession(id), [id]);

  // Nagłówek wg rodzaju sesji (lekcja / wyzwanie / powtórka)
  useEffect(() => {
    if (!session) return;
    const key = session.kind === 'lesson' ? 'nav.lesson' : session.kind === 'review' ? 'quiz.review' : session.kind === 'exam' ? 'quiz.exam' : 'quiz.challenge';
    navigation.setOptions({ headerTitle: t(key).toUpperCase() });
  }, [session, navigation, t]);

  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [outcome, setOutcome] = useState<AnswerOutcome | null>(null);
  const [result, setResult] = useState<SessionResult | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const finishing = useRef(false);

  const [timeUp, setTimeUp] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const isExam = session?.kind === 'exam';
  const audioScope = useRef<AudioScope>({ active: false });
  const actionQuestion = useRef<string | null>(null);
  useFocusEffect(useCallback(() => {
    audioScope.current = { active: true };
    return () => cancelAudioScope(audioScope.current);
  }, []));

  // Zegar egzaminu liczony od chwili otwarcia sesji; po czasie kończymy z tym, co odpowiedziano.
  useEffect(() => {
    if (!session?.examLimitSec) return;
    const end = Date.now() + session.examLimitSec * 1000;
    const tick = () => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) setTimeUp(true);
    };
    tick();
    const h = setInterval(tick, 1000);
    return () => clearInterval(h);
  }, [session]);

  const total = session?.questions.length ?? 0;
  // Egzamin: odpowiedzi robocze w kolejce (examQueue), do user.db dopiero przy zakończeniu — jednorazowo.
  const [exam, setExam] = useState<{ session: Session; queue: ExamQueueState } | null>(null);
  const [answers, setAnswers] = useState<ExamAnswer[]>();
  const examRef = useRef(exam);
  examRef.current = exam;
  useEffect(() => {
    if (session?.kind === 'exam' && total) setExam({ session, queue: examQueue.createExamQueue(session.questions.map((x) => x.id)) });
  }, [session]);
  const queue = exam && exam.session === session ? exam.queue : null;

  const finishExam = useCallback(() => {
    const cur = examRef.current;
    if (!cur || cur.session !== session || !audioScope.current.active) return;
    const snapshot = examQueue.finalize(cur.queue);
    if (snapshot) setAnswers(snapshot);
  }, [session]);

  // Po upływie czasu kończymy egzamin z tym, co zaznaczono (bez potwierdzenia).
  useEffect(() => {
    if (timeUp && queue) finishExam();
  }, [timeUp, queue, finishExam]);

  // Wyjście w trakcie egzaminu: potwierdzenie, odpowiedzi robocze przepadają.
  const examInProgress = isExam && !!queue && !result && !session.log.length;
  useFocusEffect(useCallback(() => {
    if (!examInProgress) return;
    const ask = (leave: () => void) => {
      if (finishing.current) return;
      Alert.alert(tNow('exam.leaveTitle'), tNow('exam.leaveBody'), [
        { text: tNow('exam.resume'), style: 'cancel' },
        { text: tNow('exam.leaveConfirm'), style: 'destructive', onPress: () => {
          if (!finishing.current) { leave(); onAbandon(); }
        } },
      ]);
    };
    const removeGuard = setLeaveGuard(ask);
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      ask(() => (router.canGoBack() ? router.back() : router.replace('/')));
      return true;
    });
    return () => {
      removeGuard();
      sub.remove();
    };
  }, [examInProgress, onAbandon]));

  const finished = total > 0 && (isExam ? !!answers : index >= total);

  // Po ostatnim pytaniu zamykamy próbę (idempotentnie); wynik pochodzi z user.db.
  const finish = useCallback(() => {
    if (!finished || !session || finishing.current) return;
    finishing.current = true;
    setActionError(null);
    const scope = audioScope.current;
    finishSession(session, answers)
      .then((completed) => {
        if (!scope.active) return;
        setResult(completed);
        if (completed) playUiEvent(`attempt:${session.attemptId}:result`, completionSounds({
          kind: session.kind,
          correct: completed.exam?.correct ?? completed.summary.correct,
          total: completed.exam?.total ?? completed.summary.total,
          answered: completed.summary.total,
          revealedCount: completed.revealedCount,
          previousBestPercent: session.previousBestPercent ?? null,
          leveledUp: completed.summary.leveledUp,
        }), scope);
      })
      .catch((e) => {
        finishing.current = false;
        if (scope.active) setActionError(String(e?.message ?? e));
      });
  }, [finished, session, answers]);
  useEffect(finish, [finish]);

  if (error) return <Text style={styles.err}>{error}</Text>;
  if (!session) return <ActivityIndicator style={{ marginTop: spacing.xl }} color={accent.accentText} />;

  if (total === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.text}>{t('quiz.empty')}</Text>
      </View>
    );
  }

  if (finished) {
    if (!result) return (
      <View style={styles.center}>
        {actionError !== null ? <>
          <Text style={styles.err}>{actionError}</Text>
          <Button label={t('quiz.again')} onPress={finish} />
        </> : <ActivityIndicator color={accent.accentText} />}
      </View>
    );
    return (
      <ResultView
        result={result}
        correct={result.summary.correct}
        total={result.summary.total}
        error={null}
        onAgain={onAgain}
        onClose={() => router.replace('/courses')}
      />
    );
  }

  if (isExam) {
    if (!queue) return <ActivityIndicator style={{ marginTop: spacing.xl }} color={accent.accentText} />;
    return (
      <ExamView
        session={session}
        queue={queue}
        left={left}
        onUpdate={(fn) => setExam((cur) => (cur && cur.session === session ? { ...cur, queue: fn(cur.queue) } : cur))}
        onFinish={finishExam}
      />
    );
  }

  const q = session.questions[index];
  const ok = checked && isCorrect(q, selected);
  // Odpowiedź po dotknięciu dotyczy tylko pytań jednokrotnego wyboru.
  const auto = instantAnswer && !q.multi && !isExam;
  const showReveal = !checked && canRevealAnswer(session.kind);
  // „Sprawdź” znika przy odpowiedzi po dotknięciu; wtedy „Pokaż odpowiedź” zajmuje całą stopkę.
  const mainVisible = checked || !auto || actionError !== null;

  const check = (sel: string[]) => {
    if (checked || actionQuestion.current === q.id) return;
    actionQuestion.current = q.id;
    const scope = audioScope.current;
    setSaving(true);
    setActionError(null);
    answerQuestion(session, q, sel)
      .then((answer) => {
        setSaving(false);
        setChecked(true);
        setOutcome(answer);
        playUiEvent(`attempt:${session.attemptId}:question:${q.id}`, [answer.correct ? 'correct' : 'incorrect'], scope);
      }, (e) => {
        actionQuestion.current = null;
        setSaving(false);
        setActionError(String(e?.message ?? e));
      });
  };

  const reveal = () => {
    if (checked || actionQuestion.current === q.id) return;
    try {
      setSelected(revealQuestion(session, q));
      setActionError(null);
      actionQuestion.current = q.id;
      setRevealed(true);
      setChecked(true);
      setOutcome(null);
    } catch (e) {
      setActionError(String(e));
    }
  };

  const toggle = (optId: string) => {
    if (checked || actionQuestion.current === q.id) return;
    if (!q.multi) {
      setSelected([optId]);
      if (auto) check([optId]);
      return;
    }
    setSelected((s) => (s.includes(optId) ? s.filter((x) => x !== optId) : [...s, optId]));
  };

  const next = () => {
    setIndex(index + 1);
    setSelected([]);
    setChecked(false);
    setRevealed(false);
    setOutcome(null);
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.progressRow}>
        <Text style={[styles.dim, { flexShrink: 1 }]} numberOfLines={1}>
          {session.title}
        </Text>
        <Text style={styles.dim}>
          {left != null ? `${fmtTime(left)}  ·  ` : ''}
          {index + 1}/{total}
        </Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { backgroundColor: accent.line, width: `${((index + (checked && !isExam ? 1 : 0)) / total) * 100}%` }]} />
      </View>

      <ScrollView key={index} contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}>
        <GlossaryText text={q.text} lang={q.lang} suppress={q.glossarySuppress} revealed={checked} style={styles.question} />
        <DbImage imageId={q.imageId} alt={q.imageAlt} />
        {q.hint && <Text style={styles.hint}>💡 {q.hint}</Text>}
        {q.multi && <Text style={styles.dim}>{t('quiz.multi')}</Text>}

        {q.options.map((o, i) => (
          <OptionCard key={o.id} option={o} index={i} selected={selected.includes(o.id)} checked={checked} onPress={() => toggle(o.id)} />
        ))}
        {checked && q.options.map((o, i) => o.feedback && (selected.includes(o.id) || o.correct) ? (
          <Text key={o.id} style={styles.feedback}>{String.fromCharCode(65 + i)}. {o.feedback}</Text>
        ) : null)}

        {checked && !isExam && (
          <>
            <Panel style={{ borderColor: ok ? colors.successBorder : colors.errorBorder, backgroundColor: ok ? colors.successSoft : colors.errorSoft, gap: 4 }}>
              <Text style={[styles.verdict, { color: ok ? colors.successBorder : colors.errorBorder }]}>{revealed ? t('quiz.answerShown') : ok ? t('quiz.correct') : t('quiz.incorrect')}</Text>
              {revealed && <Text style={styles.next}>{t('quiz.revealNoProgress')}</Text>}
              {outcome && (
                <Text style={styles.next}>
                  {outcome.nextReviewInDays <= 1 ? t('quiz.nextReviewTomorrow') : t('quiz.nextReviewDays', { n: outcome.nextReviewInDays })}
                  {`  ·  ${t('quiz.xpEarned', { n: outcome.xpGained })}`}
                </Text>
              )}
            </Panel>
            <ExplanationBlock
              text={q.explanation}
              images={q.explanationImages}
              lang={q.lang}
              footer={session.kind === 'lesson' || session.kind === 'challenge' ? <SeeInTheory questionId={q.id} /> : undefined}
            />
            {q.mnemonic && (
              <Panel style={{ borderColor: colors.gold, backgroundColor: colors.goldSoft }}>
                <Text style={[styles.label, { color: colors.gold }]}>{t('quiz.memoryAid')}</Text>
                <Text style={styles.text}>{q.mnemonic}</Text>
              </Panel>
            )}
          </>
        )}
      </ScrollView>

      {actionError !== null && <Text style={styles.err}>{actionError}</Text>}
      {saving ? <ActivityIndicator color={accent.accentText} /> : (showReveal || mainVisible) && (
        <View style={[styles.footer, { paddingBottom: Math.max(spacing.lg, bottom + spacing.sm) }, showReveal && mainVisible && styles.footerSplit]}>
          {showReveal && (
            <View style={mainVisible ? { flex: 1 } : undefined}>
              <Button label={t('quiz.showAnswer')} variant="secondary" icon="eye-outline" onPress={reveal} />
            </View>
          )}
          {mainVisible && (
            <View style={showReveal ? { flex: 1 } : undefined}>
              {checked ? (
                <Button label={index + 1 === total ? t('quiz.finish') : t('quiz.next')} onPress={next} />
              ) : (
                <Button label={t(actionError !== null ? 'quiz.again' : 'quiz.check')} onPress={() => check(selected)} disabled={selected.length === 0} />
              )}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

/** Egzamin próbny: Wstecz | Dalej; wybór to tylko wersja robocza (bez sprawdzania i dźwięków).
 *  „Na koniec” (postpone) celowo bez przycisku — logika w examQueue czeka na decyzję o UX (doc/PLAN_KROK_1_GUI.md). */
function ExamView({ session, queue, left, onUpdate, onFinish }: {
  session: Session;
  queue: ExamQueueState;
  left: number | null;
  onUpdate: (fn: (queue: ExamQueueState) => ExamQueueState) => void;
  onFinish: () => void;
}) {
  const t = useT();
  const total = session.questions.length;
  const { bottom } = useSafeAreaInsets();
  const accent = useAccent();
  const qid = examQueue.current(queue);
  const q = session.questions.find((x) => x.id === qid)!;
  const selected = examQueue.selected(queue);
  const last = examQueue.isLast(queue);
  const answered = total - examQueue.unanswered(queue).length;

  const toggle = (optId: string) => {
    onUpdate((s) => {
      const cur = examQueue.selected(s, q.id);
      const sel = !q.multi ? [optId] : cur.includes(optId) ? cur.filter((x) => x !== optId) : [...cur, optId];
      return examQueue.select(s, q.id, sel);
    });
  };

  const finish = () => {
    const n = examQueue.unanswered(queue).length;
    if (n === 0) return onFinish();
    Alert.alert(tNow('exam.finishTitle'), tNow('exam.finishUnanswered', { n }), [
      { text: tNow('exam.resume'), style: 'cancel' },
      { text: tNow('exam.finishConfirm'), onPress: onFinish },
    ]);
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.progressRow}>
        <Text style={styles.dim}>{t('exam.position', { x: examQueue.drawNumber(queue), n: total })}</Text>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          {left != null && <Text style={styles.dim}>{fmtTime(left)}</Text>}
        </View>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { backgroundColor: accent.line, width: `${(answered / total) * 100}%` }]} />
      </View>

      <ScrollView key={q.id} contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}>
        <GlossaryText text={q.text} lang={q.lang} suppress={q.glossarySuppress} revealed={false} style={styles.question} />
        <DbImage imageId={q.imageId} alt={q.imageAlt} />
        {q.hint && <Text style={styles.hint}>💡 {q.hint}</Text>}
        {q.multi && <Text style={styles.dim}>{t('quiz.multi')}</Text>}
        {q.options.map((o, i) => (
          <OptionCard key={o.id} option={o} index={i} selected={selected.includes(o.id)} checked={false} onPress={() => toggle(o.id)} />
        ))}
      </ScrollView>

      <View style={[styles.footer, styles.footerSplit, { paddingBottom: Math.max(spacing.lg, bottom + spacing.sm) }]}>
        <View style={{ flex: 1 }}>
          <Button label={t('exam.back')} variant="outline" onPress={() => onUpdate(examQueue.back)} disabled={examQueue.position(queue) === 0} />
        </View>
        <View style={{ flex: 1.3 }}>
          {last ? <Button label={t('exam.finish')} onPress={finish} /> : <Button label={t('quiz.next')} onPress={() => onUpdate(examQueue.next)} />}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  err: { color: colors.errorBorder, padding: spacing.lg },
  big: { color: colors.text, fontSize: 56, fontWeight: '800' },
  dim: { color: colors.textDim, fontSize: font.xs, letterSpacing: 0.5, fontVariant: ['tabular-nums'] },
  xp: { color: colors.successBorder, fontSize: font.lg, fontWeight: '800' },
  levelUp: { color: colors.gold, fontSize: font.md, fontWeight: '800' },
  text: { color: colors.text, fontSize: font.sm, lineHeight: 20 },
  label: { fontSize: font.xs, fontWeight: '800', letterSpacing: 1.2, marginBottom: 4 },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.md },
  track: { height: 3, backgroundColor: colors.border, marginTop: spacing.sm },
  fill: { height: 3 },
  question: { color: colors.text, fontSize: font.lg, fontWeight: '700', lineHeight: 26 },
  hint: { color: colors.textDim, fontSize: font.sm, fontStyle: 'italic' },
  feedback: { color: colors.textDim, fontSize: font.sm, lineHeight: 20 },
  verdict: { fontSize: font.md, fontWeight: '800' },
  next: { color: colors.textDim, fontSize: font.xs },
  footer: { padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bg },
  footerSplit: { flexDirection: 'row', gap: spacing.sm },
});
