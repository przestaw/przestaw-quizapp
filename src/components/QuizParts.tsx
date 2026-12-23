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
  const accent = useAccent();
  const right = checked && option.correct;
  const wrong = checked && selected && !option.correct;
  // Kwadracik z literą: zaznaczona = odwrócony (biały/czarny), po sprawdzeniu własne kolory poprawnej/błędnej.
  const letterBox = right
    ? { backgroundColor: colors.successBorder, borderColor: colors.successBorder, color: colors.successSoft }
    : wrong
      ? { backgroundColor: colors.errorBorder, borderColor: colors.errorBorder, color: colors.errorSoft }
      : selected
        ? { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF', color: '#000000' }
        : null;
  return (
    <View>
      <Pressable
        onPress={onPress}
        testID={`quiz-option-${index}`}
        accessibilityState={{ selected }}
        style={[
          styles.option,
          selected && { borderColor: accent.line, backgroundColor: colors.panelAlt },
          right && styles.optionRight,
          wrong && styles.optionWrong,
        ]}
      >
        <View style={[styles.letter, letterBox && { backgroundColor: letterBox.backgroundColor, borderColor: letterBox.borderColor }]}>
          <Text style={[styles.letterText, letterBox && { color: letterBox.color }]}>{String.fromCharCode(65 + index)}</Text>
        </View>
        <View style={{ flex: 1, gap: spacing.sm }}>
          <OptionContent option={option} />
        </View>
      </Pressable>
      {checked && option.feedback && (selected || option.correct) && <Text style={styles.feedback}>{option.feedback}</Text>}
    </View>
  );
}

/** Dymek „WYJAŚNIENIE”: tekst, ilustracje i opcjonalna stopka (np. „Zobacz w teorii”). */
export function ExplanationBlock({ text, images, lang, footer }: { text: string | null; images: ExplanationImage[]; lang?: string | null; footer?: ReactNode }) {
  const t = useT();
  const accent = useAccent();
  if (!text && images.length === 0 && !footer) return null;
  return (
    <View style={[styles.expl, { borderColor: accent.line }]}>
      <Text style={[styles.label, { color: accent.line }]}>{t('quiz.explanation')}</Text>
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
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.border, borderRadius: radius },
  // Po sprawdzeniu grubsza obramówka (2 px; padding pomniejszony, żeby karta nie rosła).
  optionRight: { borderColor: colors.successBorder, backgroundColor: colors.successSoft, borderWidth: 2, padding: spacing.md - 1 },
  optionWrong: { borderColor: colors.errorBorder, backgroundColor: colors.errorSoft, borderWidth: 2, padding: spacing.md - 1 },
  letter: { width: 28, height: 28, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  letterText: { color: colors.text, fontWeight: '700', fontSize: font.sm },
  optionText: { color: colors.text, fontSize: font.sm, lineHeight: 20 },
  feedback: { color: colors.textDim, fontSize: font.xs, marginTop: 4, marginLeft: spacing.sm, fontStyle: 'italic' },
  expl: { backgroundColor: colors.panel, borderWidth: 1, borderRadius: radius, padding: spacing.md, gap: spacing.sm },
  label: { fontSize: font.xs, fontWeight: '800', letterSpacing: 1.2 },
  text: { color: colors.text, fontSize: font.sm, lineHeight: 20 },
  caption: { color: colors.textDim, fontSize: font.xs },
});
