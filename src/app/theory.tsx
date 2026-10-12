import { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SectionBar } from '../components/ui';
import { plansze } from '../data/plansze';
import { colors, font, radius, spacing } from '../theme/theme';

export default function Theory() {
  const [open, setOpen] = useState<number | null>(null);
  const { width, height } = useWindowDimensions();

  return (
    <>
      <ScrollView contentContainerStyle={{ padding: spacing.lg }}>
        <SectionBar title="Plansze teorii" />
        <Text style={styles.note}>Plansze testowe wygenerowane skryptem.</Text>
        {plansze.map((p, i) => (
          <Pressable key={p.title} style={styles.item} onPress={() => setOpen(i)}>
            <Text style={styles.itemText}>{p.title}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <Modal visible={open !== null} animationType="fade" onRequestClose={() => setOpen(null)}>
        <View style={{ flex: 1, backgroundColor: '#000' }}>
          <Pressable onPress={() => setOpen(null)} style={styles.close}>
            <Text style={{ color: colors.text, fontSize: 24 }}>✕</Text>
          </Pressable>
          {open !== null && <Image source={plansze[open].source} style={{ width, height: height - 60 }} resizeMode="contain" />}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  note: { color: colors.textDim, fontSize: font.xs, marginBottom: spacing.sm },
  item: { backgroundColor: colors.panel, borderColor: colors.border, borderWidth: 1, borderRadius: radius, padding: spacing.md, marginBottom: spacing.sm },
  itemText: { color: colors.text, fontSize: font.sm, fontWeight: '600' },
  close: { alignSelf: 'flex-end', padding: spacing.lg },
});
