import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useT } from '../i18n';
import type { ExplanationImage, Option } from '../db/types';
import { useAccent } from '../lib/settings';
import { colors, font, radius, spacing } from '../theme/theme';
import { DbImage } from './DbImage';

type OptionProps = {
  option: Option;
  index: number;
  selected: boolean;
  checked: boolean;
  onPress: () => void;
};

/** Odpowiedź: sam tekst, sama grafika albo tekst + grafika. */
export function OptionCard({ option, index, selected, checked, onPress }: OptionProps) {
  const right = checked && option.correct;
  const wrong = checked && selected && !option.correct;
  return (
    <View>
      <Pressable
        onPress={onPress}
        style={[styles.option, selected && styles.optionSel, right && styles.optionRight, wrong && styles.optionWrong]}
      >
        <View style={[styles.letter, selected && { borderColor: colors.primary }]}>
          <Text style={styles.letterText}>{String.fromCharCode(65 + index)}</Text>
        </View>
        <View style={{ flex: 1, gap: spacing.sm }}>
          {option.text != null && <Text style={styles.optionText}>{option.text}</Text>}
          {option.imageId != null && <DbImage imageId={option.imageId} alt={option.imageAlt ?? option.text} maxHeight={200} />}
        </View>
      </Pressable>
      {checked && option.feedback && (selected || option.correct) && <Text style={styles.feedback}>{option.feedback}</Text>}
    </View>
  );
}

export function ExplanationBlock({ text, images }: { text: string | null; images: ExplanationImage[] }) {
  const t = useT();
  const accent = useAccent();
  if (!text && images.length === 0) return null;
  return (
    <View style={[styles.expl, { borderColor: accent.line }]}>
      <Text style={[styles.label, { color: accent.line }]}>{t('quiz.explanation')}</Text>
      {text && <Text style={styles.text}>{text}</Text>}
      {images.map((im) => (
        <View key={im.imageId} style={{ gap: 4 }}>
          <DbImage imageId={im.imageId} alt={im.alt ?? im.caption} />
          {im.caption && <Text style={styles.caption}>{im.caption}</Text>}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.border, borderRadius: radius },
  optionSel: { borderColor: colors.primary, backgroundColor: colors.panelAlt },
  optionRight: { borderColor: colors.successBorder, backgroundColor: colors.successSoft },
  optionWrong: { borderColor: colors.errorBorder, backgroundColor: colors.errorSoft },
  letter: { width: 28, height: 28, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  letterText: { color: colors.text, fontWeight: '700', fontSize: font.sm },
  optionText: { color: colors.text, fontSize: font.sm, lineHeight: 20 },
  feedback: { color: colors.textDim, fontSize: font.xs, marginTop: 4, marginLeft: spacing.sm, fontStyle: 'italic' },
  expl: { backgroundColor: colors.panel, borderWidth: 1, borderRadius: radius, padding: spacing.md, gap: spacing.sm },
  label: { fontSize: font.xs, fontWeight: '800', letterSpacing: 1.2 },
  text: { color: colors.text, fontSize: font.sm, lineHeight: 20 },
  caption: { color: colors.textDim, fontSize: font.xs },
});
