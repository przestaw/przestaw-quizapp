import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Alert, BackHandler, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { saveSurveyAnswers, type SurveySession } from '../db/surveys';
import { useT } from '../i18n';
import { useAccent } from '../lib/settings';
import { finishForm, resumeSection, saveDraft } from '../surveys/collection';
import { blockingSections, countAnswers, isVisible } from '../surveys/logic';
import type { Answers, Item, Section, Survey } from '../surveys/types';
import { SurveyItem } from './SurveyParts';
import { Button, SectionBar } from './ui';
import { colors, font, radius, spacing } from '@quiz/theme';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Stan formularza dla wstawek klienta (np. wycinki skanu w KotnikSurvey). */
export type FormContext = {
  answers: Answers;
  page: number | null; // null = spis części
  setPage: (page: number | null, itemId?: string) => void;
  approved: boolean;
  dirty: boolean;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  setError: (e: string) => void;
  back: () => void;
};

export type FormLabels = {
  prev: string;
  next: string;
  finish: string;
  list?: string; // „wstecz” na pierwszej części, gdy wraca do spisu
  notApplicable?: string; // część bez widocznych pytań
  saveError: (e: string) => string;
};

type Slot = (ctx: FormContext) => ReactNode;

type Props = {
  survey: Survey;
  record: SurveySession;
  /** autosave: każda zmiana zatwierdza (QuizApp); drafts: szkic na bieżąco i jawne „Zatwierdź” (KotnikSurvey). */
  mode: 'autosave' | 'drafts';
  onClose: () => void;
  labels?: Partial<FormLabels>;
  /** Dopisek do pytania przed zatwierdzeniem, np. „ Bez wyniku: …”. */
  approveNote?: (ctx: FormContext) => string;
  header?: Slot;
  scrollTop?: Slot;
  listHeader?: Slot;
  listFooter?: Slot;
  sectionExtra?: (section: Section, ctx: FormContext) => ReactNode;
  itemExtra?: (item: Item, ctx: FormContext) => ReactNode;
  pageExtra?: Slot;
  onItemChange?: (item: Item, ctx: FormContext) => void;
};



export function SurveyForm(props: Props) {
  const { survey, record, mode, onClose, approveNote, header, scrollTop, listHeader, listFooter, sectionExtra, itemExtra, pageExtra, onItemChange } = props;
  const t = useT();
  const accent = useAccent();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const sections = survey.sections;
  const groups = [...new Set(sections.map((s) => s.survey))];
  const [answers, setAnswers] = useState(record.answers);
  const latest = useRef(record.answers);
  const lastSectionId = useRef(record.lastSectionId);
  const [page, setPageIndex] = useState<number | null>(() => resumeSection(survey, record));
  const scroll = useRef<ScrollView>(null);
  const target = useRef<string | undefined>(undefined);
  const setPage = (index: number | null, itemId?: string) => {
    target.current = itemId;
    setPageIndex(index);
  };
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const approved = record.ready && !dirty;
  const labels: FormLabels = {
    prev: t('surveys.prev'),
    next: t('surveys.next'),
    finish: t('surveys.finish'),
    saveError: (e) => t('surveys.saveError', { e }),
    ...props.labels,
  };

  const finish = async (approve: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      await finishForm(survey, record.id, latest.current, lastSectionId.current, dirty, approve);
      onClose();
    } catch (e) {
      setError(message(e));
      Alert.alert(t('surveys.draft.saveFailed'), message(e));
      setBusy(false);
    }
  };

  const back = () => {
    if (page !== null) setPage(null);
    else if (mode === 'drafts') void finish(false);
    else onClose();
  };
  // Systemowe „wstecz” z części formularza wraca do spisu, a nie zamyka ankiety.
  // useFocusEffect, bo ekran zostaje zamontowany także po wyjściu.
  const backRef = useRef(back);
  backRef.current = back;
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        backRef.current();
        return true;
      });
      return () => sub.remove();
    }, []),
  );

  const ctx: FormContext = { answers, page, setPage, approved, dirty, busy, setBusy, setError, back };

  const change = (key: string, value: string | string[]) => {
    latest.current = { ...latest.current, [key]: value };
    if (page !== null) lastSectionId.current = sections[page].id;
    setAnswers(latest.current);
    setDirty(true);
    const saved = mode === 'drafts' ? saveDraft(record.id, latest.current, lastSectionId.current) : saveSurveyAnswers(record.id, latest.current);
    saved.then(() => setError('')).catch((e) => setError(message(e)));
  };

  const all = countAnswers(sections, answers);
  const approve = () =>
    Alert.alert(t('surveys.draft.approveTitle'), t('surveys.draft.approveBody', { n: all.total - all.done, note: approveNote?.(ctx) ?? '' }), [
      { text: t('surveys.draft.cancel') },
      { text: t('surveys.draft.confirm'), onPress: () => void finish(true) },
    ]);

  const errorBar = error !== '' && <Text style={styles.saveError}>{labels.saveError(error)}</Text>;

  let body: ReactNode;
  if (page === null) {
    body = (
      <ScrollView key="list" keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xl * 2 }}>
        {scrollTop?.(ctx)}
        <Text style={styles.code}>{String(answers[survey.participant.codeField] || '—')}</Text>
        <Text style={styles.dim}>{t('surveys.progress', { done: all.done, total: all.total })}</Text>
        <View style={[styles.track, { borderRadius: radius.pill }]}>
          <View style={[styles.fill, { backgroundColor: accent.line, width: `${all.total ? (all.done / all.total) * 100 : 100}%` }]} />
        </View>
        {mode === 'drafts' && (
          <View style={{ marginTop: spacing.lg }}>
            {approved ? <Text style={styles.dim}>{t('surveys.draft.approved')}</Text> : <Button label={t('surveys.draft.approve')} onPress={approve} />}
          </View>
        )}
        {listHeader?.(ctx)}
        {groups.map((group) => (
          <View key={group}>
            <SectionBar title={group} />
            <View style={{ gap: spacing.sm }}>
              {sections.map((s, i) => {
                if (s.survey !== group) return null;
                const { done, total } = countAnswers([s], answers);
                const complete = done === total;
                return (
                  <Pressable key={s.id} style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]} onPress={() => setPage(i)} accessibilityRole="button">
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{s.title}</Text>
                      {total === 0 && labels.notApplicable ? (
                        <Text style={[styles.meta, { color: colors.textDim }]}>{labels.notApplicable}</Text>
                      ) : (
                        <Text style={[styles.meta, { color: complete ? colors.successBorder : accent.accentText }]}>
                          {complete ? `✓ ${t('surveys.complete')}` : t('surveys.answered', { done, total })}
                        </Text>
                      )}
                      {sectionExtra?.(s, ctx)}
                    </View>
                    <Ionicons name="chevron-forward" size={20} color={colors.textDim} />
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
        <View style={{ marginTop: spacing.xl, gap: spacing.sm }}>{listFooter?.(ctx)}</View>
      </ScrollView>
    );
  } else {
    const section = sections[page];
    const { done, total } = countAnswers([section], answers);
    const blocking = blockingSections(sections, page, answers);
    const last = page === sections.length - 1;
    body = (
      <>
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
        <ScrollView key={section.id} ref={scroll} onTouchStart={() => { target.current = undefined; }}
          keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.lg, gap: spacing.xl, paddingBottom: spacing.xl * 2 }}>
          {scrollTop?.(ctx)}
          <Text style={styles.title}>{section.title}</Text>
          {section.items
            .filter((i) => isVisible(i, answers))
            .map((i) => {
              const onChange = (k: string, v: string | string[]) => {
                change(k, v);
                onItemChange?.(i, ctx);
              };
              const field = <SurveyItem key={i.id} item={i} answers={answers} onChange={onChange} />;
              if (!itemExtra && target.current !== i.id) return field;
              return (
                <View key={i.id} style={{ gap: spacing.sm }} onLayout={target.current === i.id ? (event) => {
                  // Wczytywane wycinki skanu mogą przesunąć pytanie, zanim użytkownik zacznie przewijać.
                  if (target.current === i.id) scroll.current?.scrollTo({ y: event.nativeEvent.layout.y - spacing.sm, animated: false });
                } : undefined}>
                  {itemExtra?.(i, ctx)}
                  {field}
                </View>
              );
            })}
          {blocking.length > 0 && (
            <View style={{ gap: spacing.sm }}>
              <Text style={styles.warn}>{t('surveys.dependsOn')}</Text>
              {blocking.map((b) => (
                <Button key={sections[b].id} label={sections[b].title} variant="outline" onPress={() => setPage(b)} />
              ))}
            </View>
          )}
          {done < total && <Text style={styles.warn}>{t('surveys.missing', { n: total - done })}</Text>}
          {pageExtra?.(ctx)}
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: spacing.lg + insets.bottom }]}>
          <View style={{ flex: 1 }}>
            <Button label={page === 0 && labels.list ? labels.list : labels.prev} variant="secondary" onPress={() => setPage(page === 0 ? null : page - 1)} />
          </View>
          <View style={{ flex: 1 }}>
            <Button label={last ? labels.finish : labels.next} onPress={() => setPage(last ? null : page + 1)} />
          </View>
        </View>
      </>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={headerHeight} pointerEvents={busy ? 'none' : 'auto'}>
      {header?.(ctx)}
      {errorBar}
      {body}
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
