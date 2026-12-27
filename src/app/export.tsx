// Wspólny ekran eksportu: rodzaj danych, zakres, format i folder docelowy; po zapisie lista plików i pominiętych ankiet.
import { useEffect, useState } from 'react';
import { useIsFocused } from 'expo-router/react-navigation';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';
import { Button, Chips, Field, Panel, SectionBar } from '../components/ui';
import { tNow, useT, type Key } from '../i18n';
import { getCourseList, getExamRecords, getExportQuestions, type QuestionFilter } from '../learning';
import { examsCsv, examsJsonl } from '../export/exams';
import { ankiPackage, existingNames, pickDirectory, writeFile } from '../export/files';
import { surveyDefinitionFiles, surveyResultFiles, type SkippedSession } from '../export/surveys';
import { getSurveys, getSurveySessions, surveysEnabled } from '../surveys';
import { availableExportName, exportName } from '../surveys/export';
import { useAccent } from '../lib/settings';
import { APP_CONFIG } from '@quiz/appConfig';
import { colors, font, spacing } from '@quiz/theme';

type DataType = 'anki' | 'exams' | 'results' | 'definitions';
type Format = 'apkg' | 'csv' | 'jsonl' | 'json';
type Saved = { name: string; count: number; media?: number };
type Outcome = { files: Saved[]; skipped: SkippedSession[] };

const ALL = '*';
const TYPES: { value: DataType; label: Key; enabled: boolean }[] = [
  { value: 'anki', label: 'export.typeAnki', enabled: APP_CONFIG.learning },
  { value: 'exams', label: 'export.typeExams', enabled: APP_CONFIG.learning },
  { value: 'results', label: 'export.typeResults', enabled: surveysEnabled },
  { value: 'definitions', label: 'export.typeDefinitions', enabled: surveysEnabled },
];
const FORMATS: Record<DataType, Format[]> = { anki: ['apkg'], exams: ['jsonl', 'csv'], results: ['csv', 'jsonl'], definitions: ['json'] };
const FILTERS: { value: QuestionFilter; label: Key }[] = [
  { value: 'all', label: 'export.filterAll' },
  { value: 'wrong', label: 'export.filterWrong' },
  { value: 'skipped', label: 'export.filterSkipped' },
];
const MIME: Record<Format, string> = { apkg: 'application/octet-stream', csv: 'text/csv', jsonl: 'application/jsonl', json: 'application/json' };

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export default function Export() {
  const t = useT();
  const accent = useAccent();
  const types = TYPES.filter((x) => x.enabled);
  const surveys = surveysEnabled ? getSurveys() : [];
  const [type, setType] = useState<DataType>(types[0]?.value ?? 'definitions');
  const [format, setFormat] = useState<Format>(FORMATS[type][0]);
  const [courses, setCourses] = useState<{ id: string; title: string }[]>([]);
  const [course, setCourse] = useState(ALL);
  const [survey, setSurvey] = useState(ALL);
  const [filter, setFilter] = useState<QuestionFilter>('all');
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const focused = useIsFocused();

  useEffect(() => {
    if (!APP_CONFIG.learning || !focused) return;
    let alive = true;
    getCourseList()
      .then((list) => {
        if (!alive) return;
        setCourses(list.map(({ course: c }) => ({ id: c.id, title: c.title })));
        setCourse((cur) => (type === 'anki' && cur === ALL && list[0] ? list[0].course.id : cur));
      })
      .catch((e) => Alert.alert(tNow('export.error'), message(e)));
    return () => {
      alive = false;
    };
  }, [focused, type]);

  const chooseType = (v: DataType) => {
    setType(v);
    setFormat(FORMATS[v][0]);
    setOutcome(null);
    if (v === 'anki' && course === ALL && courses[0]) setCourse(courses[0].id);
  };

  const courseTitle = courses.find((c) => c.id === course)?.title ?? '';

  /** Pliki do zapisu; pusta lista = brak danych w zakresie (folder nie jest wtedy wybierany). */
  async function prepare(when: Date): Promise<{ files: { name: string; mime: string; content: string | Uint8Array; count: number; media?: number }[]; skipped: SkippedSession[] }> {
    if (type === 'anki') {
      const questions = await getExportQuestions(course, filter);
      if (questions.length === 0) return { files: [], skipped: [] };
      const pkg = await ankiPackage(questions, { name: courseTitle || course, key: course, filter });
      return { files: [{ name: exportName(`${courseTitle || course} ${filter}`, when, '.apkg'), mime: MIME.apkg, content: pkg.bytes, count: pkg.notes, media: pkg.media }], skipped: [] };
    }
    if (type === 'exams') {
      const records = await getExamRecords(course === ALL ? undefined : course);
      if (records.length === 0) return { files: [], skipped: [] };
      const name = exportName(`exams ${course === ALL ? '' : courseTitle}`, when, `.${format}`);
      return { files: [{ name, mime: MIME[format], content: format === 'csv' ? examsCsv(records) : examsJsonl(records), count: records.length }], skipped: [] };
    }
    const chosen = survey === ALL ? surveys : surveys.filter((s) => s.id === survey);
    if (type === 'definitions') return { files: surveyDefinitionFiles(chosen, when), skipped: [] };
    const sessions = (await getSurveySessions()).filter((s) => survey === ALL || s.surveyId === survey);
    return surveyResultFiles(chosen, sessions, format === 'csv' ? 'csv' : 'jsonl', (id) => tNow('export.unknownSurvey', { id }), when);
  }

  const save = async () => {
    setBusy(true);
    setOutcome(null);
    try {
      const { files, skipped } = await prepare(new Date());
      if (files.length === 0) {
        if (skipped.length) setOutcome({ files: [], skipped });
        else Alert.alert(t('export.nothing'));
        return;
      }
      const dir = await pickDirectory();
      if (!dir) return;
      const used = await existingNames(dir);
      const saved: Saved[] = [];
      for (const f of files) {
        const name = await writeFile(dir, availableExportName(f.name, used), f.mime, f.content);
        if (name) used.add(name.toLowerCase());
        saved.push({ name: name ?? t('export.unknownName'), count: f.count, media: f.media });
      }
      setOutcome({ files: saved, skipped });
    } catch (e) {
      Alert.alert(tNow('export.error'), message(e));
    } finally {
      setBusy(false);
    }
  };

  if (types.length === 0) return null;
  const courseOptions = [...(type === 'exams' ? [{ value: ALL, label: t('export.allCourses') }] : []), ...courses.map((c) => ({ value: c.id, label: c.title }))];
  const surveyOptions = [{ value: ALL, label: t('export.allSurveys') }, ...surveys.map((s) => ({ value: s.id, label: s.title }))];

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xl * 2 }}>
      <Text style={styles.desc}>{t('export.desc')}</Text>

      <SectionBar title={t('export.type')} />
      <Panel>
        <Chips options={types.map((x) => ({ value: x.value, label: t(x.label) }))} value={type} onChange={chooseType} />
      </Panel>

      <SectionBar title={t('export.scope')} />
      <Panel>
        {type === 'anki' || type === 'exams' ? (
          <>
            <Chips options={courseOptions} value={course} onChange={(v) => (setCourse(v), setOutcome(null))} />
            {type === 'anki' && (
              <Field title={t('export.filter')} desc={filter === 'skipped' ? t('export.filterSkippedDesc') : undefined}>
                <Chips options={FILTERS.map((f) => ({ value: f.value, label: t(f.label) }))} value={filter} onChange={(v) => (setFilter(v), setOutcome(null))} />
              </Field>
            )}
            {type === 'exams' && <Text style={[styles.small, { marginTop: spacing.sm }]}>{t('export.examsDesc')}</Text>}
          </>
        ) : (
          <Chips options={surveyOptions} value={survey} onChange={(v) => (setSurvey(v), setOutcome(null))} />
        )}
      </Panel>

      <SectionBar title={t('export.format')} />
      <Panel>
        <Chips options={FORMATS[type].map((f) => ({ value: f, label: `.${f}` }))} value={format} onChange={(v) => (setFormat(v), setOutcome(null))} />
      </Panel>

      <SectionBar title={t('export.destination')} />
      <Panel style={{ gap: spacing.sm }}>
        <Text style={styles.desc}>{t('export.destinationDesc')}</Text>
        <Button label={t('export.save')} icon="download-outline" disabled={busy || (type === 'anki' && !courses.length)} onPress={save} />
        {busy && <ActivityIndicator color={accent.accentText} />}
      </Panel>

      {outcome && (
        <>
          <SectionBar title={t('export.saved', { n: outcome.files.length })} />
          <Panel style={{ gap: spacing.xs }}>
            {outcome.files.map((f, index) => (
              <View key={index}>
                <Text style={styles.file}>{f.name}</Text>
                {f.count > 0 && (
                  <Text style={styles.small}>
                    {t('export.records', { n: f.count })}
                    {f.media ? ` · ${t('export.media', { n: f.media })}` : ''}
                  </Text>
                )}
              </View>
            ))}
          </Panel>
          {outcome.skipped.length > 0 && (
            <>
              <SectionBar title={t('export.skipped', { n: outcome.skipped.length })} />
              <Panel style={{ gap: spacing.xs }}>
                {outcome.skipped.map((s) => (
                  <Text key={s.id} style={styles.skipped}>
                    {s.reason}
                  </Text>
                ))}
              </Panel>
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = {
  desc: { color: colors.textDim, fontSize: font.sm },
  small: { color: colors.textDim, fontSize: font.xs },
  file: { color: colors.text, fontSize: font.sm, fontWeight: '700' as const },
  skipped: { color: colors.errorBorder, fontSize: font.sm },
};
