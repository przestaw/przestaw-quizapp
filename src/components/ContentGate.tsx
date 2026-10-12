import { ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { getContentDb } from '../db/content';
import { colors, font, spacing } from '../theme/theme';

/** Czeka na przygotowanie bazy treści (przy pierwszym starcie kopiowanie assetu ~20 MB). */
export function ContentGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');

  useEffect(() => {
    getContentDb()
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
          <Text style={{ color: colors.textDim, fontSize: font.sm }}>Przygotowuję bazę pytań…</Text>
        </>
      ) : (
        <>
          <Text style={{ color: colors.errorBorder, fontSize: font.md, fontWeight: '700' }}>Nie udało się otworzyć bazy</Text>
          <Text style={{ color: colors.textDim, fontSize: font.xs }}>{error}</Text>
        </>
      )}
    </View>
  );
}
