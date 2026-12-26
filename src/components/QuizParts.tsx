import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import { useT } from '../i18n';
import type { ExplanationImage, Option } from '../db/types';
import { useAccent } from '../lib/settings';
import { colors, font, radius, spacing } from '@quiz/theme';
import { DbImage } from './DbImage';
import { GlossaryText } from './GlossaryText';

type OptionProps = {
  option: Option;
  index: number;
  selected: boolean;
  checked: boolean;
  onPress: () => void;
};

/** Read-only option body, shared by quiz choices and mistake review; no letter-based keys. */
export function OptionContent({ option, textStyle }: { option: Option; textStyle?: StyleProp<TextStyle> }) {
  return (
    <View style={{ gap: spacing.sm }}>
      {option.text != null && <Text style={[styles.optionText, textStyle]}>{option.text}</Text>}
      {option.imageId != null && <DbImage imageId={option.imageId} alt={option.imageAlt ?? option.text} maxHeight={200} />}
    </View>
  );
}

/** Odpowiedź: sam tekst, sama grafika albo tekst + grafika. */
export function OptionCard({ option, index, selected, checked, onPress }: OptionProps) {
  const t = useT();
  const accent = useAccent();
  const letter = String.fromCharCode(65 + index);
  const right = checked && selected && option.correct;
  const missed = checked && !selected && option.correct;
  const wrong = checked && selected && !option.correct;
  const letterBox = right
    ? { backgroundColor: colors.successBorder, borderColor: colors.successBorder, color: colors.successSoft }
    : wrong
      ? { backgroundColor: colors.errorBorder, borderColor: colors.errorBorder, color: colors.errorSoft }
      : missed
        ? { backgroundColor: 'transparent', borderColor: colors.successBorder, color: colors.successBorder }
        : selected
          ? { backgroundColor: accent.accentText, borderColor: accent.accentText, color: colors.bg }
          : null;
  return (
    <Pressable
      onPress={onPress}
      testID={`quiz-option-${index}`}
      accessibilityRole="button"
      accessibilityLabel={[letter, option.text, option.imageAlt, checked && t(right ? 'quiz.correct' : missed ? 'quiz.missed' : 'quiz.incorrect')].filter(Boolean).join(', ')}
      accessibilityState={{ selected, disabled: checked }}
      disabled={checked}
      style={[
        styles.option,
        selected && { borderColor: accent.accentText, backgroundColor: accent.bar },
        right && styles.optionRight,
        missed && styles.optionMissed,
        wrong && styles.optionWrong,
      ]}
    >
      <View style={[styles.letter, letterBox && { backgroundColor: letterBox.backgroundColor, borderColor: letterBox.borderColor }]}>
        <Text style={[styles.letterText, letterBox && { color: letterBox.color }]}>{letter}</Text>
        {(right || wrong) && <Text style={[styles.mark, { color: right ? colors.successBorder : colors.errorBorder }]}>{right ? '✓' : '✕'}</Text>}
      </View>
      <View style={{ flex: 1, gap: spacing.sm }}>
        <OptionContent option={option} />
        {missed && <Text style={styles.missed}>{t('quiz.missed')}</Text>}
      </View>
    </Pressable>
  );
}

/** Dymek „WYJAŚNIENIE”: tekst, ilustracje i opcjonalna stopka (np. „Zobacz w teorii”). */
export function ExplanationBlock({ text, images, lang, footer }: { text: string | null; images: ExplanationImage[]; lang?: string | null; footer?: ReactNode }) {
  const t = useT();
  const accent = useAccent();
  // Bez treści nie rysujemy pustej karty; stopka (np. „Zobacz w teorii”) sama decyduje, czy coś pokaże.
  if (!text && images.length === 0) return <>{footer}</>;
  return (
    <View style={[styles.expl, { borderColor: accent.line }]}>
      <Text style={[styles.label, { color: accent.accentText }]}>{t('quiz.explanation')}</Text>
      {text && <GlossaryText text={text} lang={lang ?? null} revealed style={styles.text} />}
      {images.map((im) => (
        <View key={im.imageId} style={{ gap: 4 }}>
          <DbImage imageId={im.imageId} alt={im.alt ?? im.caption} />
          {im.caption && <Text style={styles.caption}>{im.caption}</Text>}
        </View>
      ))}
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, backgroundColor: colors.panelAlt, borderWidth: 1, borderColor: colors.border, borderRadius: radius.card },
  // Po sprawdzeniu grubsza obramówka (2 px; padding pomniejszony, żeby karta nie rosła).
  optionRight: { borderColor: colors.successBorder, backgroundColor: colors.successSoft, borderWidth: 2, padding: spacing.md - 1 },
  // Poprawna, której użytkownik nie zaznaczył: sama obwódka, bez wypełnienia i bez ✓.
  optionMissed: { borderColor: colors.successBorder, borderWidth: 2, padding: spacing.md - 1 },
  optionWrong: { borderColor: colors.errorBorder, backgroundColor: colors.errorSoft, borderWidth: 2, padding: spacing.md - 1 },
  letter: { minWidth: 28, minHeight: 28, borderRadius: radius.badge, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  letterText: { color: colors.text, fontWeight: '700', fontSize: font.sm },
  mark: { position: 'absolute', right: -7, top: -8, width: 16, height: 16, lineHeight: 16, borderRadius: 8, backgroundColor: colors.bg, fontSize: 12, textAlign: 'center' },
  optionText: { color: colors.text, fontSize: font.sm, lineHeight: 20 },
  missed: { color: colors.successBorder, fontSize: font.xs, fontWeight: '700' },
  expl: { backgroundColor: colors.panel, borderWidth: 1, borderRadius: radius.card, padding: spacing.md, gap: spacing.sm },
  label: { fontFamily: 'monospace', fontSize: font.xs, fontWeight: '700', letterSpacing: 1 },
  text: { color: colors.text, fontSize: font.md, lineHeight: 24 },
  caption: { color: colors.textDim, fontSize: font.xs },
});
