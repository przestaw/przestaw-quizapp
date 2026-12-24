import { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextStyle, View } from 'react-native';
import { useT } from '../i18n';
import { segmentGlossaryText, useGlossary, type GlossaryTerm } from '../learning';
import { useAccent } from '../lib/settings';
import { colors, font, radius, spacing } from '@quiz/theme';

type Props = {
  text: string;
  lang: string | null;
  /** id terminów, których nie wyróżniamy przed sprawdzeniem odpowiedzi (żeby definicja nie zdradzała odpowiedzi) */
  suppress?: string[];
  revealed: boolean;
  style?: TextStyle;
};

/** Tekst z podkreślonymi terminami słownika; dotknięcie otwiera dymek z definicją (etykieta: tekst UI `glossary.label`). */
export function GlossaryText({ text, lang, suppress = [], revealed, style }: Props) {
  const t = useT();
  const accent = useAccent();
  const glossary = useGlossary(lang);
  const [open, setOpen] = useState<GlossaryTerm | null>(null);

  const segments = useMemo(
    () => (glossary ? segmentGlossaryText(text, glossary.matcher, suppress, revealed) : [{ text, termId: null as string | null }]),
    [glossary, text, suppress, revealed],
  );

  return (
    <>
      <Text style={style}>
        {segments.map((seg, i) =>
          seg.termId ? (
            <Text key={i} style={styles.term} onPress={() => setOpen(glossary?.byId.get(seg.termId as string) ?? null)} suppressHighlighting>
              {seg.text}
            </Text>
          ) : (
            seg.text
          ),
        )}
      </Text>
      <Modal visible={open !== null} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(null)} accessibilityLabel={t('theory.close')}>
          <View style={[styles.bubble, { borderColor: accent.line }]}>
            <Text style={[styles.label, { color: accent.accentText }]}>{t('glossary.label')}</Text>
            <Text style={styles.termTitle}>{open ? open.term.charAt(0).toUpperCase() + open.term.slice(1) : ''}</Text>
            <Text style={styles.definition}>{open?.definition}</Text>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  term: { textDecorationLine: 'underline', textDecorationStyle: 'dotted' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: spacing.xl },
  bubble: { backgroundColor: colors.panel, borderWidth: 1, borderRadius: radius.card, padding: spacing.lg, gap: spacing.sm },
  label: { fontSize: font.xs, fontWeight: '800', letterSpacing: 1.5 },
  termTitle: { color: colors.text, fontSize: font.lg, fontWeight: '800' },
  definition: { color: colors.text, fontSize: font.md, lineHeight: 22 },
});
