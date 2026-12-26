import { ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useT } from '../i18n';
import { ensureAvatar, initContent, initUserDb } from '../learning';
import { settingsReady, useAccent } from '../lib/settings';
import { getSurveys } from '../surveys';
import { APP_CONFIG } from '@quiz/appConfig';
import { colors, font, spacing } from '@quiz/theme';

/** Czeka na bazę treści (przy pierwszym starcie kopiowanie bazy z APK), jej teksty UI i na wczytanie ustawień. */
export function ContentGate({ children }: { children: ReactNode }) {
  const t = useT();
  const accent = useAccent();
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');

  useEffect(() => {
    // Bez nauki content.db nie jest otwierana; ustawienia i tak są w user.db.
    const ready = APP_CONFIG.learning ? Promise.all([initContent(), initUserDb(), settingsReady]).then(ensureAvatar) : Promise.all([initUserDb(), settingsReady]);
    ready
      .then(() => getSurveys()) // błąd w definicji ankiety zatrzymuje start z opisem pola
      .then(() => setState('ready'))
      .catch((e) => {
        setError(String(e?.message ?? e));
        setState('error');
      });
  }, []);

  if (state === 'ready') return <>{children}</>;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md }}>
      {state === 'loading' ? (
        <>
          <ActivityIndicator color={accent.accentText} size="large" />
          <Text style={{ color: colors.textDim, fontSize: font.sm }}>{t('gate.loading')}</Text>
        </>
      ) : (
        <>
          <Text style={{ color: colors.errorBorder, fontSize: font.md, fontWeight: '700' }}>{t('gate.error')}</Text>
          <Text style={{ color: colors.textDim, fontSize: font.xs }}>{error}</Text>
        </>
      )}
    </View>
  );
}
