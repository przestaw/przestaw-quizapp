import { router } from 'expo-router';
import { ScrollView, Text } from 'react-native';
import { Button, Panel, SectionBar } from '../components/ui';
import { CHALLENGE_ID } from '../db/repo';
import { useT } from '../i18n';
import { useSettings } from '../lib/settings';
import { colors, font, spacing } from '../theme/theme';

export default function Practice() {
  const t = useT();
  const { enrolled, challengeSize } = useSettings();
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
          <Button label={t('challenge.start')} onPress={() => router.push(`/quiz/${CHALLENGE_ID}`)} />
        ) : (
          <Button label={t('home.pickCourse')} variant="ghost" onPress={() => router.push('/courses')} />
        )}
      </Panel>
      <SectionBar title={t('challenge.soon')} />
      <Panel>
        <Text style={{ color: colors.textDim, fontSize: font.sm }}>{t('challenge.soonText')}</Text>
      </Panel>
    </ScrollView>
  );
}
