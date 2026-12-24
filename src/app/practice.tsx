import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, Text } from 'react-native';
import { Button, Panel, SectionBar } from '../components/ui';
import { useT } from '../i18n';
import { CHALLENGE_ROUTE, getDueCount, REVIEW_ROUTE, useEnrolled, useUserDataVersion } from '../learning';
import { useSettings } from '../lib/settings';
import { useAsync } from '../lib/useAsync';
import { colors, font, spacing } from '@quiz/theme';

export default function Practice() {
  const t = useT();
  const { challengeSize } = useSettings();
  const enrolled = useEnrolled();
  const version = useUserDataVersion();
  const [retry, setRetry] = useState(0);
  const { data: due, error } = useAsync(getDueCount, [version, retry]);
  const canStart = enrolled.length > 0;

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg }}>
      <SectionBar title={t('challenge.header')} />
      <Panel style={{ gap: spacing.md }}>
        <Text style={{ color: colors.text, fontSize: font.sm }}>{t('challenge.desc', { n: challengeSize })}</Text>
        <Text style={{ color: colors.textDim, fontSize: font.xs }}>
          {canStart ? t('challenge.enrolledCount', { n: enrolled.length }) : t('challenge.none')}
        </Text>
        {canStart ? (
          <Button label={t('challenge.start')} onPress={() => router.push(`/quiz/${CHALLENGE_ROUTE}`)} />
        ) : (
          <Button label={t('home.pickCourse')} variant="outline" onPress={() => router.push('/courses')} />
        )}
      </Panel>

      <SectionBar title={t('challenge.reviewHeader')} />
      <Panel style={{ gap: spacing.md }}>
        {error !== null ? (
          <>
            <Text style={{ color: colors.errorBorder }}>{t('challenge.reviewError')}: {error}</Text>
            <Button label={t('quiz.again')} variant="outline" icon="refresh" onPress={() => setRetry(n => n + 1)} />
          </>
        ) : due === null ? <ActivityIndicator /> : (
          <>
            <Text style={{ color: colors.text, fontSize: font.sm }}>{due > 0 ? t('challenge.reviewDesc', { n: due }) : t('challenge.reviewNone')}</Text>
            <Button label={t('challenge.reviewStart')} variant="outline" icon="refresh" disabled={due === 0} onPress={() => router.push(`/quiz/${REVIEW_ROUTE}`)} />
          </>
        )}
      </Panel>
    </ScrollView>
  );
}
