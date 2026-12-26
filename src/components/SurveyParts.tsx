import { Ionicons } from '@expo/vector-icons';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useT } from '../i18n';
import { useAccent } from '../lib/settings';
import { cellKey, inputKey, isQuestion, isValidDate, selectedIds, toggleOption } from '../surveys/logic';
import type { Answers, ChoiceItem, Item } from '../surveys/types';
import { colors, font, radius, spacing } from '@quiz/theme';

type Change = (key: string, value: string | string[]) => void;
type Props<T> = { item: T; answers: Answers; onChange: Change };

export function SurveyItem({ item, answers, onChange }: Props<Item>) {
  const accent = useAccent();
  const t = useT();
  if (item.type === 'heading') return <Text style={[styles.heading, { borderLeftColor: accent.line }]}>{item.text}</Text>;
  if (!isQuestion(item)) return <Text style={styles.note}>{item.text}</Text>;

  const value = (key: string) => (typeof answers[key] === 'string' ? (answers[key] as string) : '');
  return (
    <View style={[styles.item, item.showIf && [styles.nested, { borderLeftColor: accent.line }]]}>
      <Text style={styles.question}>{item.text}</Text>
      {'options' in item ? (
        <Choice item={item} answers={answers} onChange={onChange} />
      ) : item.type === 'table' ? (
        Array.from({ length: item.rows }, (_, i) => i + 1).map((r) => (
          <View key={r} style={styles.tableRow}>
            <Text style={styles.rowLabel}>{t('surveys.row', { n: r })}</Text>
            {item.columns.map((c) => {
              const key = cellKey(item.id, r, c.id);
              return <Input key={key} label={c.label} a11yLabel={`${r}. ${c.label}`} value={value(key)} onChange={(v) => onChange(key, v)} />;
            })}
          </View>
        ))
      ) : item.type === 'date' ? (
        <DateField label={item.text} value={value(item.id)} onChange={(v) => onChange(item.id, v)} />
      ) : (
        <Input
          label={item.text}
          hideLabel
          unit={item.unit}
          numeric={item.type === 'number'}
          multiline={item.multiline}
          value={value(item.id)}
          onChange={(v) => onChange(item.id, v)}
        />
      )}
    </View>
  );
}

function Choice({ item, answers, onChange }: Props<ChoiceItem>) {
  const accent = useAccent();
  const selected = selectedIds(item, answers);
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={item.inline ? styles.inline : { gap: spacing.sm }}>
        {item.options.map((o) => {
          const on = selected.includes(o.id);
          const multi = item.type === 'multi';
          // Jak odpowiedź w quizie: zaznaczona ma ramkę akcentu i odwrócony (biały) znacznik, nie tylko inny kolor.
          return (
            <Pressable
              key={o.id}
              onPress={() => onChange(item.id, toggleOption(item, answers, o.id))}
              style={({ pressed }) => [
                styles.option,
                item.inline && styles.optionInline,
                on && [styles.optionOn, { borderColor: accent.line }],
                pressed && { opacity: 0.8 },
              ]}
              accessibilityRole={multi ? 'checkbox' : 'radio'}
              accessibilityState={{ checked: on }}
            >
              <View style={[styles.mark, !multi && styles.markRound, on && styles.markOn]}>
                {on && (multi ? <Ionicons name="checkmark" size={16} color="#000000" /> : <View style={styles.dot} />)}
              </View>
              <Text style={[styles.optionText, !item.inline && { flex: 1 }, on && styles.optionTextOn]}>{o.text}</Text>
            </Pressable>
          );
        })}
      </View>
      {item.options.map((o) => {
        if (!o.input || !selected.includes(o.id)) return null;
        const key = inputKey(item.id, o.id);
        const v = answers[key];
        return <Input key={key} {...o.input} value={typeof v === 'string' ? v : ''} onChange={(x) => onChange(key, x)} />;
      })}
    </View>
  );
}

type InputProps = {
  label: string;
  hideLabel?: boolean; // etykieta tylko dla czytnika ekranu (treść pytania jest już nad polem)
  a11yLabel?: string;
  unit?: string;
  numeric?: boolean;
  multiline?: boolean;
  value: string;
  onChange: (v: string) => void;
};

function Input({ label, hideLabel, a11yLabel, unit, numeric, multiline, value, onChange }: InputProps) {
  const accent = useAccent();
  return (
    <View style={{ gap: spacing.xs }}>
      {!hideLabel && <Text style={styles.inputLabel}>{label}</Text>}
      <View style={styles.inputRow}>
        <TextInput
          style={[styles.input, multiline && styles.multiline]}
          value={value}
          onChangeText={(v) => onChange(numeric ? cleanNumber(v) : v)}
          keyboardType={numeric ? 'decimal-pad' : 'default'}
          multiline={multiline}
          placeholderTextColor={colors.textSubtle}
          accessibilityLabel={a11yLabel ?? label}
          selectionColor={accent.line}
        />
        {unit && <Text style={styles.unit}>{unit}</Text>}
      </View>
    </View>
  );
}

/** Data z systemowego kalendarza, zapisywana jako RRRR-MM-DD. Błędną datę (np. z odczytu skanu) pokazuje do poprawy. */
function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const t = useT();
  const accent = useAccent();
  const valid = value === '' || isValidDate(value);
  const open = () =>
    DateTimePickerAndroid.open({
      value: value && valid ? fromDateKey(value) : new Date(),
      mode: 'date',
      onChange: (e, d) => {
        if (e.type === 'set' && d) onChange(toDateKey(d));
      },
    });
  return (
    <View style={{ gap: spacing.xs }}>
      <View style={styles.inputRow}>
        <Pressable
          onPress={open}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${value || t('surveys.datePick')}`}
          accessibilityHint={valid ? undefined : t('surveys.dateInvalid')}
          style={({ pressed }) => [styles.input, styles.date, !valid && { borderColor: colors.errorBorder }, pressed && { opacity: 0.8 }]}
        >
          <Ionicons name="calendar-outline" size={22} color={accent.accentText} />
          <Text style={[styles.dateText, !value && { color: colors.textSubtle }]}>{value || t('surveys.datePick')}</Text>
        </Pressable>
        {!!value && (
          <Pressable onPress={() => onChange('')} accessibilityRole="button" accessibilityLabel={t('surveys.dateClear')} style={styles.clear}>
            <Ionicons name="close" size={24} color={colors.textDim} />
          </Pressable>
        )}
      </View>
      {!valid && <Text style={styles.error}>{t('surveys.dateInvalid')}</Text>}
    </View>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');
const toDateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function fromDateKey(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Cyfry i jeden przecinek (kropka z klawiatury też działa). */
function cleanNumber(v: string): string {
  const [whole, ...rest] = v.replace(/\./g, ',').replace(/[^\d,]/g, '').split(',');
  return rest.length ? `${whole},${rest.join('')}` : whole;
}

const styles = StyleSheet.create({
  heading: { color: colors.text, fontSize: font.md, fontWeight: '800', lineHeight: 23, borderLeftWidth: 4, paddingLeft: spacing.md, marginTop: spacing.sm },
  note: { color: colors.textDim, fontSize: font.sm, lineHeight: 21, fontStyle: 'italic' },
  item: { gap: spacing.sm },
  nested: { borderLeftWidth: 2, paddingLeft: spacing.md },
  question: { color: colors.text, fontSize: font.md, fontWeight: '700', lineHeight: 23 },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, padding: spacing.md, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.border, borderRadius: radius.control },
  // Grubsza ramka zaznaczonej odpowiedzi; padding mniejszy o 1 px, żeby karta nie rosła.
  optionOn: { backgroundColor: colors.panelAlt, borderWidth: 2, padding: spacing.md - 1 },
  optionInline: { flexGrow: 1 },
  optionText: { color: colors.text, fontSize: font.md, lineHeight: 22 },
  optionTextOn: { fontWeight: '700' },
  mark: { width: 24, height: 24, borderWidth: 2, borderColor: colors.textDim, borderRadius: radius.badge, alignItems: 'center', justifyContent: 'center' },
  markRound: { borderRadius: radius.pill },
  markOn: { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' },
  dot: { width: 10, height: 10, borderRadius: radius.pill, backgroundColor: '#000000' },
  tableRow: { gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.card, backgroundColor: colors.panel },
  rowLabel: { color: colors.textDim, fontSize: font.xs, fontWeight: '700', letterSpacing: 1 },
  inputLabel: { color: colors.textDim, fontSize: font.sm },
  error: { color: colors.errorBorder, fontSize: font.sm },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: { flex: 1, minHeight: 48, color: colors.text, fontSize: font.md, paddingHorizontal: spacing.md, backgroundColor: colors.panelAlt, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.control },
  multiline: { minHeight: 96, paddingVertical: spacing.md, textAlignVertical: 'top' },
  unit: { color: colors.textDim, fontSize: font.md, minWidth: 28 },
  date: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  dateText: { color: colors.text, fontSize: font.md, fontWeight: '700' },
  clear: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
