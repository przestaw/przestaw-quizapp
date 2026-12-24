import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useT } from '../i18n';
import { getAvatars, getProfile, setDisplayName, useUserDataVersion } from '../learning';
import { updateSettings, useAccent, useSettings } from '../lib/settings';
import { useAsync } from '../lib/useAsync';
import { colors, font, radius, spacing } from '@quiz/theme';
import { DbImage } from './DbImage';
import { MascotImage } from './MascotImage';
import { Button, Panel } from './ui';

/** Karta profilu: imię (edytowalne), ranga, poziom i pasek XP, statystyki. */
export function ProfileCard() {
  const t = useT();
  const accent = useAccent();
  const version = useUserDataVersion();
  const { data } = useAsync(getProfile, [version], { keepPrevious: true });
  const [name, setName] = useState('');
  const { avatar: avatarId } = useSettings();
  const { data: avatars } = useAsync(getAvatars, []);
  const current = avatars?.find((a) => a.id === avatarId) ?? avatars?.[0];
  const saved = data?.stats.displayName ?? '';

  // Pole tekstowe synchronizujemy z zapisanym imieniem tylko, gdy zapis się zmienił (nie nadpisujemy edycji w toku).
  useEffect(() => setName(saved), [saved]);

  if (!data) return null;
  const { stats, counts, goal } = data;
  const shownName = saved || t('profile.defaultName');
  const dirty = name.trim() !== saved;

  const stat = (label: string, value: string | number) => (
    <View style={styles.stat} key={label}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );

  return (
    <Panel style={{ gap: spacing.md }}>
      <View style={styles.head}>
        {current ? <DbImage imageId={current.imageId} alt={current.alt} fixedSize={72} style={styles.avatar} /> : <MascotImage size={72} />}
        <View style={{ flex: 1 }}>
          <Text style={styles.name} numberOfLines={1}>
            {stats.rankId ? `${t(`rank.${stats.rankId}`)} ` : ''}
            {shownName}
          </Text>
          <Text style={[styles.level, { color: accent.accentText }]}>{t('home.level', { n: stats.level, into: stats.xpIntoLevel, per: stats.xpPerLevel })}</Text>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${(stats.xpIntoLevel / stats.xpPerLevel) * 100}%`, backgroundColor: accent.line }]} />
          </View>
        </View>
      </View>

      <View style={styles.row}>
        {stat(t('profile.streak'), stats.streakDays)}
        {stat(t('profile.bestRun'), stats.bestRun)}
        {stat(t('profile.mastered'), counts.mastered)}
        {stat(t('profile.answered'), counts.seen)}
      </View>
      <Text style={styles.hint}>
        {goal.completed ? t('goal.done') : t('goal.progress', { done: goal.done.length, target: goal.target })} · {t('profile.attempts')}: {counts.attempts}
      </Text>

      <Text style={styles.label}>{t('profile.avatar')}</Text>
      <View style={styles.avatars}>
        {(avatars ?? []).map((a) => (
          <Pressable key={a.id} onPress={() => updateSettings({ avatar: a.id })} accessibilityRole="button" accessibilityState={{selected: current?.id === a.id}} accessibilityLabel={a.name} style={[styles.avatarItem, current?.id === a.id && { borderColor: accent.accentText }]}>
            <DbImage imageId={a.imageId} alt={a.name} fixedSize={56} style={styles.avatar} />
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>{t('profile.name')}</Text>
      <View style={styles.nameRow}>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={t('profile.namePlaceholder')}
          placeholderTextColor={colors.textDim}
          maxLength={24}
          style={styles.input}
          returnKeyType="done"
          onSubmitEditing={() => dirty && setDisplayName(name)}
        />
        <View style={{ width: 110 }}>
          <Button label={t('profile.save')} disabled={!dirty} onPress={() => setDisplayName(name)} />
        </View>
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  avatar: { backgroundColor: 'transparent', borderWidth: 0, borderRadius: radius.pill },
  avatars: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  avatarItem: { borderWidth: 2, borderColor: colors.border, borderRadius: radius.pill, padding: 2 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  name: { color: colors.text, fontSize: font.lg, fontWeight: '800' },
  level: { fontSize: font.xs, marginTop: 2, marginBottom: 6 },
  track: { height: 8, backgroundColor: colors.border, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: 8 },
  row: { flexDirection: 'row', gap: spacing.sm },
  stat: { flex: 1, backgroundColor: colors.panelAlt, borderRadius: radius.card, padding: spacing.sm, alignItems: 'center' },
  statValue: { color: colors.text, fontSize: font.lg, fontWeight: '800', fontVariant: ['tabular-nums'] },
  statLabel: { color: colors.textDim, fontSize: 10, marginTop: 2, textAlign: 'center' },
  hint: { color: colors.textDim, fontSize: font.xs },
  label: { color: colors.text, fontSize: font.sm, fontWeight: '700' },
  nameRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  input: { flex: 1, minHeight: 48, color: colors.text, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.control, paddingHorizontal: spacing.md, paddingVertical: 10, fontSize: font.md },
});
