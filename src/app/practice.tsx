import { router } from 'expo-router';
import { ScrollView, Text } from 'react-native';
import { Button, Panel, SectionBar } from '../components/ui';
import { RANDOM_ID } from '../db/repo';
import { colors, font, spacing } from '../theme/theme';

export default function Practice() {
  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg }}>
      <SectionBar title="Wyzwanie mieszane" />
      <Panel style={{ gap: spacing.md }}>
        <Text style={{ color: colors.text, fontSize: font.sm }}>
          20 losowych pytań ze wszystkich kursów. Poprawne odpowiedzi dają +10 XP i budują passę.
        </Text>
        <Button label="Start" onPress={() => router.push(`/quiz/${RANDOM_ID}`)} />
      </Panel>
      <SectionBar title="Wkrótce" />
      <Panel>
        <Text style={{ color: colors.textDim, fontSize: font.sm }}>
          Powtórki (SRS), tryb egzaminu na czas i minigra — do zaprojektowania.
        </Text>
      </Panel>
    </ScrollView>
  );
}
