import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DbImage } from '../components/DbImage';
import { SectionBar } from '../components/ui';
import { getTheory } from '../db/repo';
import type { TheoryChapter, TheoryFigure } from '../db/types';
import { useT } from '../i18n';
import { useAccent } from '../lib/settings';
import { useAsync } from '../lib/useAsync';
import { colors, font, radius, spacing } from '../theme/theme';

export default function Theory() {
  const t = useT();
  const accent = useAccent();
  const insets = useSafeAreaInsets();
  const { data, error } = useAsync(getTheory, []);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [open, setOpen] = useState<TheoryFigure | null>(null);

  if (error) return <Text style={styles.err}>{error}</Text>;
  if (!data) return <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.primary} />;
  if (data.length === 0) return <Text style={styles.note}>{t('theory.empty')}</Text>;

  const renderChapter = (ch: TheoryChapter) => {
    const isOpen = !!expanded[ch.id];
    return (
      <View key={ch.id} style={styles.chapter}>
        <Pressable onPress={() => setExpanded((e) => ({ ...e, [ch.id]: !e[ch.id] }))} style={styles.chapterHead}>
          <View style={{ flex: 1 }}>
            <Text style={styles.chapterTitle}>{ch.title}</Text>
            <Text style={[styles.meta, { color: accent.line }]}>{t('theory.count', { n: ch.figures.length })}</Text>
          </View>
          <Text style={styles.chevron}>{isOpen ? '▾' : '▸'}</Text>
        </Pressable>
        {isOpen &&
          ch.figures.map((f) => (
            <Pressable key={f.id} style={styles.figure} onPress={() => setOpen(f)}>
              <Text style={styles.figureTitle}>{f.title}</Text>
              {f.ruleRef && <Text style={styles.ruleRef}>{f.ruleRef}</Text>}
            </Pressable>
          ))}
      </View>
    );
  };

  return (
    <>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xl * 2 }}>
        <Text style={styles.note}>{t('theory.note')}</Text>
        {data.map((group) => (
          <View key={group.id}>
            <SectionBar title={group.title} />
            {group.description && <Text style={styles.note}>{group.description}</Text>}
            {group.children.map(renderChapter)}
            {group.figures.length > 0 && renderChapter(group)}
          </View>
        ))}
      </ScrollView>

      <Modal visible={open !== null} animationType="fade" onRequestClose={() => setOpen(null)}>
        <View style={{ flex: 1, backgroundColor: colors.bg }}>
          <View style={[styles.modalHead, { paddingTop: insets.top + spacing.md }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.figureTitle} numberOfLines={2}>
                {open?.title}
              </Text>
              {open?.ruleRef && <Text style={styles.ruleRef}>{open.ruleRef}</Text>}
            </View>
            <Pressable onPress={() => setOpen(null)} hitSlop={12} accessibilityLabel={t('theory.close')}>
              <Text style={{ color: colors.text, fontSize: 26 }}>✕</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: spacing.sm }}>
            {open && <DbImage imageId={open.imageId} alt={open.alt} maxHeight={100000} />}
            {open?.alt && <Text style={[styles.note, { padding: spacing.sm }]}>{open.alt}</Text>}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  err: { color: colors.errorBorder, padding: spacing.lg },
  note: { color: colors.textDim, fontSize: font.xs, marginBottom: spacing.sm, lineHeight: 17 },
  chapter: { backgroundColor: colors.panel, borderColor: colors.border, borderWidth: 1, borderRadius: radius, marginBottom: spacing.sm },
  chapterHead: { flexDirection: 'row', alignItems: 'center', padding: spacing.md, gap: spacing.md },
  chapterTitle: { color: colors.text, fontSize: font.md, fontWeight: '700' },
  meta: { fontSize: font.xs, marginTop: 2 },
  chevron: { color: colors.textDim, fontSize: font.lg },
  figure: { paddingVertical: spacing.md, paddingHorizontal: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border },
  figureTitle: { color: colors.text, fontSize: font.sm, fontWeight: '600' },
  ruleRef: { color: colors.textDim, fontSize: font.xs, marginTop: 2 },
  modalHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border },
});
