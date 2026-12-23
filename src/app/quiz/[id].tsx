import { router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import { cancelAudioScope, playUiEvent, type AudioScope } from '../../audio/player';
import { completionSounds } from '../../audio/policy';
import { DbImage } from '../../components/DbImage';
import { GlossaryText } from '../../components/GlossaryText';
import { ExplanationBlock, OptionCard } from '../../components/QuizParts';
import { MascotImage } from '../../components/MascotImage';
import { ResultView } from '../../components/ResultView';
import { Button, Panel } from '../../components/ui';
import { tNow, useT } from '../../i18n';
import { answerQuestion, canRevealAnswer, EXAM_ROUTE, examQueue, finishSession, getExamInfo, isCorrect, openSession, revealQuestion, type AnswerOutcome, type ExamQueueState, type Session, type SessionResult } from '../../learning';
import { setLeaveGuard } from '../../lib/leaveGuard';
import { consumeKeepQuizOnBlur } from '../../lib/quizKeep';
import { SeeInTheory } from '../../components/TheoryLinks';
import { useAccent, useSettings } from '../../lib/settings';
import { useAsync } from '../../lib/useAsync';
import { colors, font, spacing } from '@quiz/theme';

// Ekran w drawerze nie jest odmontowywany po wyjściu, więc po każdym opuszczeniu startujemy z czystą sesją.
export default function QuizScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [epoch, setEpoch] = useState(0);
  useFocusEffect(useCallback(() => () => { if (!consumeKeepQuizOnBlur()) setEpoch((e) => e + 1); }, []));
  const abandon = useCallback(() => setEpoch((e) => e + 1), []);
  const [started, setStarted] = useState(false);
  const t = useT();
  const examCourseId = id.startsWith(`${EXAM_ROUTE}:`) ? id.slice(EXAM_ROUTE.length + 1) : null;
  const { data: exam, error: examError } = useAsync(() => (examCourseId ? getExamInfo(examCourseId) : Promise.resolve(null)), [examCourseId]);
  // Egzamin: najpierw zasady, dopiero „Start” otwiera próbę i uruchamia zegar.
  useEffect(() => setStarted(false), [epoch]);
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
  return <QuizSession key={`${id}-${epoch}`} id={id} onAbandon={abandon} />;
}

const fmtTime = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

function QuizSession({ id, onAbandon }: { id: string; onAbandon: () => void }) {
  const t = useT();
  const navigation = useNavigation();
  const { instantAnswer } = useSettings();
  const accent = useAccent();
  const [run, setRun] = useState(0); // zmiana = nowa sesja ("Jeszcze raz")
  const { data: session, error } = useAsync(() => openSession(id), [id, run]); // bez keepPrevious: nowa sesja = nowe pytania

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
  const [results, setResults] = useState<boolean[]>([]);
  const [outcome, setOutcome] = useState<AnswerOutcome | null>(null);
  const [result, setResult] = useState<SessionResult | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const finishing = useRef(false);

  const [timeUp, setTimeUp] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const pending = useRef<Promise<unknown>[]>([]);
  const isExam = session?.kind === 'exam';
  const audioScope = useRef<AudioScope>({ active: false });
  const actionQuestion = useRef<string | null>(null);
  const visibleQuestion = useRef<string | null>(null);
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
  const [examDone, setExamDone] = useState(false);
  const examRef = useRef(exam);
  examRef.current = exam;
  const examSaved = useRef(false);
  useEffect(() => {
    if (session?.kind === 'exam') setExam({ session, queue: examQueue.createExamQueue(session.questions.map((x) => x.id)) });
  }, [session]);
  const queue = exam && exam.session === session ? exam.queue : null;

  const finishExam = useCallback(() => {
    const cur = examRef.current;
    if (!cur || cur.session !== session || examSaved.current) return;
    const answers = examQueue.finalize(cur.queue);
    if (!answers) return;
    examSaved.current = true;
    const scope = audioScope.current;
    const byId = new Map(cur.session.questions.map((x) => [x.id, x]));
    // Zapis po kolei: każde pytanie dokładnie raz, brak odpowiedzi = błędna.
    pending.current.push((async () => {
      for (const a of answers) {
        const question = byId.get(a.questionId);
        if (!question) continue;
        try {
          await answerQuestion(cur.session, question, a.optionIds);
        } catch (e: any) {
          if (scope.active) setActionError(String(e?.message ?? e));
        }
      }
    })());
    setExamDone(true);
  }, [session]);

  // Po upływie czasu kończymy egzamin z tym, co zaznaczono (bez potwierdzenia).
  useEffect(() => {
    if (timeUp && queue) finishExam();
  }, [timeUp, queue, finishExam]);

  // Wyjście w trakcie egzaminu: potwierdzenie, odpowiedzi robocze przepadają.
  const examInProgress = isExam && !!queue && !examDone;
  useFocusEffect(useCallback(() => {
    if (!examInProgress) return;
    const ask = (leave: () => void) =>
      Alert.alert(tNow('exam.leaveTitle'), tNow('exam.leaveBody'), [
        { text: tNow('exam.resume'), style: 'cancel' },
        { text: tNow('exam.leaveConfirm'), style: 'destructive', onPress: () => { leave(); onAbandon(); } },
      ]);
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

  const finished = total > 0 && (isExam ? examDone : index >= total || timeUp);
  visibleQuestion.current = finished ? null : session?.questions[index]?.id ?? null;

  // Po ostatnim pytaniu zamykamy próbę (idempotentnie); wynik pochodzi z user.db.
  useEffect(() => {
    if (!finished || !session || finishing.current) return;
    finishing.current = true;
    const scope = audioScope.current;
    Promise.allSettled(pending.current)
      .then(() => finishSession(session))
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
      .catch((e) => { if (scope.active) setActionError(String(e?.message ?? e)); });
  }, [finished, session]);

  if (error) return <Text style={styles.err}>{error}</Text>;
  if (!session) return <ActivityIndicator style={{ marginTop: spacing.xl }} color={accent.line} />;

  if (total === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.text}>{t('quiz.empty')}</Text>
      </View>
    );
  }

  if (finished) {
    return (
      <ResultView
        result={result}
        correct={result?.exam?.correct ?? results.filter(Boolean).length}
        total={isExam ? total : result?.summary.total ?? results.length}
        error={actionError}
        onAgain={() => {
          cancelAudioScope(audioScope.current);
          audioScope.current = { active: true };
          actionQuestion.current = null;
          finishing.current = false;
          setIndex(0);
          setResults([]);
          setSelected([]);
          setChecked(false);
          setRevealed(false);
          setOutcome(null);
          setResult(null);
          setActionError(null);
          pending.current = [];
          setTimeUp(false);
          setExam(null);
          setExamDone(false);
          examSaved.current = false;
          setRun((r) => r + 1);
        }}
        onClose={() => router.replace('/courses')}
      />
    );
  }

  if (isExam) {
    if (!queue) return <ActivityIndicator style={{ marginTop: spacing.xl }} color={accent.line} />;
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

  const check = (sel: string[]) => {
    if (checked || actionQuestion.current === q.id) return;
    actionQuestion.current = q.id;
    const scope = audioScope.current;
    setChecked(true);
    setOutcome(null);
    setResults((r) => [...r, isCorrect(q, sel)]);
    const recording = answerQuestion(session, q, sel)
      .then((answer) => {
        if (!scope.active || visibleQuestion.current !== q.id) return;
        setOutcome(answer);
        playUiEvent(`attempt:${session.attemptId}:question:${q.id}`, [answer.correct ? 'correct' : 'incorrect'], scope);
      })
      .catch((e) => { if (scope.active) setActionError(String(e?.message ?? e)); });
    pending.current.push(recording);
  };

  const reveal = () => {
    if (checked || actionQuestion.current === q.id) return;
    try {
      setSelected(revealQuestion(session, q));
      actionQuestion.current = q.id;
      setRevealed(true);
      setChecked(true);
      setOutcome(null);
    } catch (e) {
      setActionError(String(e));
    }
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
    setRevealed(false);
    setOutcome(null);
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.progressRow}>
        <Text style={styles.dim} numberOfLines={1}>
          {session.title}
        </Text>
        <Text style={styles.dim}>
          {left != null ? `${fmtTime(left)}  ·  ` : ''}
          {index + 1}/{total}
        </Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${((index + (checked && !isExam ? 1 : 0)) / total) * 100}%` }]} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}>
        <GlossaryText text={q.text} lang={q.lang} suppress={q.glossarySuppress} revealed={checked} style={styles.question} />
        <DbImage imageId={q.imageId} alt={q.imageAlt} />
        {q.hint && <Text style={styles.hint}>💡 {q.hint}</Text>}
        {q.multi && <Text style={styles.dim}>{t('quiz.multi')}</Text>}

        {q.options.map((o, i) => (
          <OptionCard key={o.id} option={o} index={i} selected={selected.includes(o.id)} checked={checked} onPress={() => toggle(o.id)} />
        ))}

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
            {actionError && <Text style={styles.err}>{actionError}</Text>}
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

      {(checked || !auto || canRevealAnswer(session.kind)) && (
        <View style={[styles.footer, !checked && canRevealAnswer(session.kind) && styles.footerSplit]}>
          {!checked && canRevealAnswer(session.kind) && (
            <View style={{ flex: 1 }}>
              <Button label={t('quiz.showAnswer')} variant="text" icon="eye-outline" onPress={reveal} />
            </View>
          )}
          <View style={!checked && canRevealAnswer(session.kind) ? { flex: 1 } : undefined}>
            {checked ? (
              <Button label={index + 1 === total ? t('quiz.finish') : t('quiz.next')} onPress={next} />
            ) : !auto ? (
              <Button label={t('quiz.check')} onPress={() => check(selected)} disabled={selected.length === 0} />
            ) : null}
          </View>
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
        <View style={[styles.fill, { width: `${(answered / total) * 100}%` }]} />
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

      <View style={[styles.footer, styles.footerSplit, { gap: spacing.sm }]}>
        <View style={{ flex: 1 }}>
          <Button label={t('exam.back')} variant="text" onPress={() => onUpdate(examQueue.back)} disabled={examQueue.position(queue) === 0} />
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
  dim: { color: colors.textDim, fontSize: font.xs, letterSpacing: 0.5 },
  xp: { color: colors.successBorder, fontSize: font.lg, fontWeight: '800' },
  levelUp: { color: colors.gold, fontSize: font.md, fontWeight: '800' },
  text: { color: colors.text, fontSize: font.sm, lineHeight: 20 },
  label: { fontSize: font.xs, fontWeight: '800', letterSpacing: 1.2, marginBottom: 4 },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.md },
  track: { height: 3, backgroundColor: colors.border, marginTop: spacing.sm },
  fill: { height: 3, backgroundColor: colors.success },
  question: { color: colors.text, fontSize: font.lg, fontWeight: '700', lineHeight: 26 },
  hint: { color: colors.textDim, fontSize: font.sm, fontStyle: 'italic' },
  verdict: { fontSize: font.md, fontWeight: '800' },
  next: { color: colors.textDim, fontSize: font.xs },
  footer: { padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bg },
  footerSplit: { flexDirection: 'row', alignItems: 'center' },
});
