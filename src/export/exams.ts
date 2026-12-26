// Zapisane egzaminy (exam_records) jako JSONL (jeden egzamin w wierszu) i CSV (jedno pytanie egzaminu w wierszu).
import { toCsv } from '../surveys/csv';
import type { ExamRecord } from '../user/repo';

export const EXAM_FORMAT = 'quizapp-exam';
export const EXAM_FORMAT_VERSION = 1;

const iso = (ms: number) => new Date(ms).toISOString();
const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

export function examsJsonl(records: ExamRecord[]): string {
  return records
    .map((r) =>
      JSON.stringify({
        format: EXAM_FORMAT, version: EXAM_FORMAT_VERSION,
        attemptId: r.attemptId, courseId: r.courseId, contentVersion: r.contentVersion,
        startedAt: iso(r.startedAt), finishedAt: iso(r.finishedAt), score: r.score, total: r.total,
        questionOrder: r.questionOrder, skipped: r.skipped,
        questions: r.questions.map((q) => ({ ...q, isCorrect: q.selected.length > 0 && sameSet(q.selected, q.correct) })),
      }) + '\n',
    )
    .join('');
}

/** Opcje rozdziela `|`; `skipped` = 1 dla pytania bez wyboru, wtedy `selected` jest puste. */
export function examsCsv(records: ExamRecord[]): string {
  const header = ['attempt_id', 'course_id', 'content_version', 'started_at', 'finished_at', 'score', 'total',
    'position', 'question_id', 'module_id', 'options_shown', 'selected', 'correct', 'skipped', 'is_correct'];
  const rows = records.flatMap((r) =>
    r.questions.map((q, i) => [
      String(r.attemptId), r.courseId, r.contentVersion, iso(r.startedAt), iso(r.finishedAt), String(r.score), String(r.total),
      String(i + 1), q.id, q.moduleId ?? '', q.options.join('|'), q.selected.join('|'), q.correct.join('|'),
      q.selected.length === 0 ? '1' : '0', q.selected.length > 0 && sameSet(q.selected, q.correct) ? '1' : '0',
    ]),
  );
  return toCsv([header, ...rows]);
}
