import { ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { getContentDb } from '../db/content';
import { useT } from '../i18n';
import { settingsReady } from '../lib/settings';
import { colors, font, spacing } from '../theme/theme';

/** Czeka na bazę treści (przy pierwszym starcie kopiowanie ~22 MB) i na wczytanie ustawień. */
export function ContentGate({ children }: { children: ReactNode }) {
  const t = useT();
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([getContentDb(), settingsReady])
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
          <ActivityIndicator color={colors.primary} size="large" />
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
