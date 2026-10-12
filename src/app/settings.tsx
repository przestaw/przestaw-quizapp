import Constants from 'expo-constants';
import { Alert, ScrollView, Switch, Text, View } from 'react-native';
import { Button, Chips, Field, Panel, SectionBar, Swatches } from '../components/ui';
import { Key, tNow, useT } from '../i18n';
import { resetProgress } from '../lib/progress';
import { ACCENTS, CHALLENGE_SIZES, LANGS, LESSON_SIZES, updateSettings, useAccent, useSettings } from '../lib/settings';
import { colors, font, spacing } from '../theme/theme';

export default function Settings() {
  const t = useT();
  const s = useSettings();
  const accent = useAccent();

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xl * 2 }}>
      <SectionBar title={t('settings.language')} />
      <Panel style={{ gap: spacing.sm }}>
        <Text style={styles.desc}>{t('settings.languageDesc')}</Text>
        <Chips options={LANGS.map((l) => ({ value: l.id, label: l.label }))} value={s.lang} onChange={(lang) => updateSettings({ lang })} />
      </Panel>

      <SectionBar title={t('nav.lesson')} />
      <Panel>
        <Field title={t('settings.lessonSize')} desc={t('settings.lessonSizeDesc')}>
          <Chips options={LESSON_SIZES.map((n) => ({ value: n, label: String(n) }))} value={s.lessonSize} onChange={(lessonSize) => updateSettings({ lessonSize })} />
        </Field>
        <Field title={t('settings.challengeSize')} desc={t('settings.challengeSizeDesc')}>
          <Chips options={CHALLENGE_SIZES.map((n) => ({ value: n, label: String(n) }))} value={s.challengeSize} onChange={(challengeSize) => updateSettings({ challengeSize })} />
        </Field>
      </Panel>

      <SectionBar title={t('settings.quiz')} />
      <Panel>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontSize: font.md, fontWeight: '700' }}>{t('settings.instantAnswer')}</Text>
            <Text style={styles.desc}>{t('settings.instantAnswerDesc')}</Text>
          </View>
          <Switch
            value={s.instantAnswer}
            onValueChange={(instantAnswer) => updateSettings({ instantAnswer })}
            trackColor={{ false: colors.border, true: accent.line }}
            thumbColor={colors.text}
          />
        </View>
      </Panel>

      <SectionBar title={t('settings.accent')} />
      <Panel style={{ gap: spacing.sm }}>
        <Text style={styles.desc}>{t('settings.accentDesc')}</Text>
        <Swatches
          options={ACCENTS.map((a) => ({ value: a.id, label: t(`accent.${a.id}` as Key), bar: a.bar, line: a.line }))}
          value={s.accent}
          onChange={(accent) => updateSettings({ accent })}
        />
      </Panel>

      <SectionBar title={t('settings.data')} />
      <Panel style={{ gap: spacing.md }}>
        <Text style={styles.desc}>{t('settings.dataDesc')}</Text>
        <Button
          label={t('settings.reset')}
          variant="ghost"
          onPress={() =>
            Alert.alert(tNow('settings.resetTitle'), tNow('settings.resetBody'), [
              { text: tNow('settings.cancel'), style: 'cancel' },
              { text: tNow('settings.confirmReset'), style: 'destructive', onPress: resetProgress },
            ])
          }
        />
      </Panel>

      <SectionBar title={t('settings.about')} />
      <Panel>
        <Text style={styles.desc}>Przestaw QuizApp · v{Constants.expoConfig?.version ?? '0.1.0'}</Text>
      </Panel>
    </ScrollView>
  );
}

const styles = {
  desc: { color: colors.textDim, fontSize: font.sm },
};
