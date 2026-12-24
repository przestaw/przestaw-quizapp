import { router } from 'expo-router';
import { useT } from '../i18n';
import { getTheoryLinksForQuestion } from '../learning';
import { keepQuizOnBlur } from '../lib/quizKeep';
import { useAsync } from '../lib/useAsync';
import { Button } from './ui';

/** „Zobacz w teorii” pod wyjaśnieniem sprawdzonego pytania (tylko nauka i wyzwanie, nigdy egzamin).
 *  Otwiera pager powiązanych kart (/related); powrót przywraca quiz bez resetu sesji. */
export function SeeInTheory({ questionId }: { questionId: string }) {
  const t = useT();
  const { data: links } = useAsync(() => getTheoryLinksForQuestion(questionId), [questionId]);
  if (!links?.length) return null;
  return (
    <Button
      label={t('quiz.seeTheory')}
      variant="outline"
      icon="book-outline"
      onPress={() => {
        keepQuizOnBlur();
        router.push(`/related/${questionId}`);
      }}
    />
  );
}
