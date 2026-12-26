import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';
import { SurveyForm } from '../../components/SurveyForm';
import { Button } from '../../components/ui';
import { tNow, useT } from '../../i18n';
import { useAccent } from '../../lib/settings';
import { useAsync } from '../../lib/useAsync';
import { deleteSurveySession, getSurvey, getSurveySession } from '../../surveys';
import { colors, spacing } from '@quiz/theme';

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
  return (
    <SurveyForm
      survey={data.survey}
      record={data.session}
      mode="autosave"
      onClose={close}
      listFooter={() => (
        <>
          <Button label={t('surveys.backToList')} onPress={close} />
          <Button label={t('surveys.delete')} variant="secondary" onPress={remove} />
        </>
      )}
    />
  );
}
