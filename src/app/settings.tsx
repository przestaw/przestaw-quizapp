import { Alert, ScrollView, Text } from 'react-native';
import { Button, Panel, SectionBar } from '../components/ui';
import { resetProgress } from '../lib/progress';
import { colors, font, spacing } from '../theme/theme';

export default function Settings() {
  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg }}>
      <SectionBar title="Dane" />
      <Panel style={{ gap: spacing.md }}>
        <Text style={{ color: colors.textDim, fontSize: font.sm }}>
          Źródło pytań: baza treści (pytania opublikowane).
        </Text>
        <Button
          label="Wyzeruj postępy"
          variant="ghost"
          onPress={() =>
            Alert.alert('Wyzerować postępy?', 'Tej operacji nie można cofnąć.', [
              { text: 'Anuluj', style: 'cancel' },
              { text: 'Wyzeruj', style: 'destructive', onPress: resetProgress },
            ])
          }
        />
      </Panel>
      <SectionBar title="O aplikacji" />
      <Panel>
        <Text style={{ color: colors.textDim, fontSize: font.sm }}>Przestaw QuizApp · prototyp v0.0.1</Text>
      </Panel>
    </ScrollView>
  );
}
