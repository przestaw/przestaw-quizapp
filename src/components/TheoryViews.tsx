// Widok karty Teorii (jeden układ dla wszystkich kart; różnice wynikają z danych: bloki body i opcje rozdziału)
// + stopka pagera. Używane przez ekrany card/[id] i related/[questionId].
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { stopSound } from '../audio/sounds';
import type { CardBlock, CardStep, ChapterOptions, TheoryFigure } from '../db/types';
import { useT } from '../i18n';
import { useAccent } from '../lib/settings';
import { replacesMainImage, selectBlocks } from '../lib/theory';
import { colors, font, radius, reading, spacing } from '@quiz/theme';
import { DbImage } from './DbImage';
import { TheoryWidget } from './TheoryWidgets';
import { Badge, Button, Panel } from './ui';

/** Stopka Poprzedni | Następny nad listą `count` pozycji. */
export function PagerFooter({ index, count, onGo }: { index: number; count: number; onGo: (i: number) => void }) {
  const t = useT();
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={[styles.footer, { paddingBottom: Math.max(spacing.lg, bottom + spacing.sm) }]}>
      <View style={{ flex: 1 }}>
        <Button label={t('pager.prev')} variant="outline" icon="chevron-back" disabled={index === 0} onPress={() => onGo(index - 1)} />
      </View>
      <View style={{ flex: 1 }}>
        <Button label={t('pager.next')} icon="chevron-forward" disabled={index === count - 1} onPress={() => onGo(index + 1)} />
      </View>
    </View>
  );
}

/** Numerowane kroki: podpis, pod nim ilustracja kroku (jeśli jest). */
function Steps({ steps, color, maxHeight, nested }: { steps: CardStep[]; color: string; maxHeight?: number; nested: boolean }) {
  const type = nested ? reading.inset : reading.body;
  return (
    <View style={{ gap: nested ? spacing.sm : spacing.md }}>
      {steps.map((s, i) => (
        <View key={i} style={{ gap: spacing.xs }}>
          <View style={styles.step}>
            <Text style={[type, { color, fontWeight: '600' }]}>{i + 1}.</Text>
            <Text style={[type, { flex: 1 }]}>{s.text}</Text>
          </View>
          {s.imageId != null && <DbImage imageId={s.imageId} alt={s.text} maxHeight={maxHeight} style={{ backgroundColor: 'transparent' }} />}
        </View>
      ))}
    </View>
  );
}

type Choice = NonNullable<CardBlock['choice']>;

function MatrixChoice({ matrix, options, index, onSelect }: {
  matrix: NonNullable<Choice['matrix']>; options: Choice['options']; index: number; onSelect: (i: number) => void;
}) {
  const accent = useAccent();
  const [expanded, setExpanded] = useState(false);
  const n = matrix.axis.length;
  const count = n * n;
  const select = (i: number) => { onSelect(i); setExpanded(false); };
  const cell = (i: number) => {
    const o = options[i];
    return (
      <Pressable key={i} accessibilityRole="button" accessibilityState={{ selected: i === index }}
        accessibilityLabel={o.label} onPress={() => select(i)}
        style={[styles.cell, { backgroundColor: o.color ?? colors.panelAlt, borderColor: i === index ? accent.accentText : colors.border }]}>
        <Text style={styles.cellText}>{i < count ? o.cell : o.label}</Text>
      </Pressable>
    );
  };
  return (
    <View style={{ gap: spacing.xs }}>
      <View style={styles.matrixRow}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)}
          style={[styles.choice, { borderColor: accent.line }]}>
          <Text style={styles.cellText}>{options[index].label} {expanded ? '▴' : '▾'}</Text>
        </Pressable>
        {index < count && (
          <Pressable accessibilityRole="button" accessibilityLabel={matrix.swap} style={styles.swap}
            onPress={() => select((index % n) * n + Math.floor(index / n))}>
            <Text style={{ color: accent.accentText, fontSize: font.lg }}>⇄</Text>
          </Pressable>
        )}
      </View>
      {expanded && <>
        <View style={styles.matrixRow}>
          {[matrix.corner, ...matrix.axis].map((label, i) => <Text key={i} style={styles.axis}>{label}</Text>)}
        </View>
        {matrix.axis.map((label, row) => (
          <View key={row} style={styles.matrixRow}>
            <Text style={styles.axis}>{label}</Text>
            {matrix.axis.map((_, col) => cell(row * n + col))}
          </View>
        ))}
        <Text style={styles.meta}>{matrix.legend}</Text>
        {options.length > count && <Text style={styles.panelTitle}>{matrix.examples}</Text>}
        {options.slice(count).map((_, i) => cell(count + i))}
      </>}
    </View>
  );
}

/**
 * Karta Teorii: nagłówek (tytuł, podtytuł, znacznik, linia działu), ilustracja główna, bloki treści, zoom ilustracji.
 * Odsłuch dźwięku kończy się przy zmianie karty i wyjściu z ekranu.
 * @param section tytuł działu/podrozdziału (linia pod tytułem, gdy `options.cardSection` nie jest wyłączone)
 * @param options opcje układu rozdziału z bazy
 */
export function CardView({ figure: f, section, options = {}, questionId }: {
  figure: TheoryFigure; section: string; options?: ChapterOptions; questionId?: string;
}) {
  const t = useT();
  const accent = useAccent();
  const insets = useSafeAreaInsets();
  const [zoom, setZoom] = useState<number | null>(null);
  const scroll = useRef<ScrollView>(null);
  const [choices, setChoices] = useState(new Map<string, number>());
  const { blocks, selected, title = f.title, ruleRef = f.ruleRef } = selectBlocks(f.body, choices, questionId);

  useEffect(() => () => stopSound(), [f.id]);

  const showHero = f.imageId != null && !blocks.some(replacesMainImage);

  const image = (imageId: number, caption: string | null | undefined, maxHeight?: number) => (
    <View style={{ gap: 4 }}>
      <Pressable onPress={() => setZoom(imageId)} accessibilityLabel={t('theory.zoom')}>
        <DbImage imageId={imageId} alt={caption ?? title} maxHeight={maxHeight} style={{ backgroundColor: 'transparent', alignSelf: 'center' }} />
      </Pressable>
      {caption ? <Text style={[styles.meta, { textAlign: 'center' }]}>{caption}</Text> : null}
    </View>
  );
  const switcher = ({ name, options, scrollToTop, matrix }: Choice) => {
    const select = (i: number) => {
      setChoices(prev => new Map(prev).set(name, i));
      if (scrollToTop) scroll.current?.scrollTo({ y: 0, animated: false });
    };
    if (matrix) return <MatrixChoice matrix={matrix} options={options} index={selected.get(name) ?? 0} onSelect={select} />;
    return (
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      {options.map(({ label }, i) => {
        const active = selected.get(name) === i;
        return (
          <Pressable key={i} accessibilityRole="button" accessibilityState={{ selected: active }}
            style={[styles.choice, { borderColor: active ? accent.fill : accent.line }, active && { backgroundColor: accent.fill }]}
            onPress={() => { if (!active) select(i); }}>
            <Text style={[styles.cellText, { color: active ? accent.onFill : accent.accentText }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
    );
  };
  const block = (b: CardBlock, key: number, nested = false) => (
    <View key={key} style={[{ gap: spacing.xs, marginTop: b.heading ? spacing.sm : 0 }, !!b.heading && !nested && styles.section]}>
      {b.placeholder ? (
        <Panel style={styles.placeholder}>
          <Text style={styles.meta}>{b.placeholder}</Text>
        </Panel>
      ) : null}
      {b.heading ? <Text accessibilityRole="header" style={nested ? reading.subheading : reading.heading}>{b.heading}</Text> : null}
      {b.text ? <Text style={[styles.measure, b.muted ? styles.meta : nested ? reading.inset : reading.body,
        !b.muted && options.justify !== false && styles.justify]}>{b.text}</Text> : null}
      {b.choice && switcher(b.choice)}
      {b.imageId != null ? image(b.imageId, b.caption, b.maxHeight) : null}
      {b.steps?.length ? <Steps steps={b.steps} color={accent.accentText} maxHeight={b.maxHeight} nested={nested} /> : null}
      {b.bullets?.length ? (
        <View style={{ gap: spacing.md }}>
          {b.bullets.map((m, i) => (
            <View key={i} style={styles.step}>
              <Text style={[nested ? reading.inset : reading.body, { color: accent.accentText }]}>•</Text>
              <Text style={[nested ? reading.inset : reading.body, { flex: 1 }]}>{m}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {b.gallery?.length ? <View style={{ gap: spacing.md }}>{b.gallery.map((g) => <View key={g.imageId}>{image(g.imageId, g.caption, b.maxHeight)}</View>)}</View> : null}
      {b.widget === 'unavailable' ? (
        <Text style={styles.meta} accessibilityRole="alert">{t('widget.unavailable')}</Text>
      ) : b.widget ? <TheoryWidget kind={b.widget} params={b.params} /> : null}
      {b.panel ? (
        <Panel style={{ gap: spacing.sm, backgroundColor: colors.panelAlt, borderLeftColor: accent.line, borderLeftWidth: 3 }}>
          {b.panel.title ? (
            <View style={{ gap: 2 }}>
              <Text accessibilityRole="header" style={styles.panelTitle}>{b.panel.title}</Text>
              {b.panel.subtitle ? <Text style={styles.meta}>{b.panel.subtitle}</Text> : null}
            </View>
          ) : null}
          {b.panel.blocks.map((inner, i) => block(inner, i, true))}
        </Panel>
      ) : null}
    </View>
  );
  // Kolejne obrazy oznaczone `grid` układamy po dwa w rzędzie (jak przykłady sygnałów w podglądzie HTML).
  const rows: (CardBlock | CardBlock[])[] = [];
  for (const b of blocks) {
    const last = rows[rows.length - 1];
    if (b.grid && b.imageId != null) {
      if (Array.isArray(last) && last.length < 2) last.push(b);
      else rows.push([b]);
    } else rows.push(b);
  }
  const content = rows.map((r, i) =>
    Array.isArray(r) ? (
      <View key={`grid-${i}`} style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
        {r.map((b, j) => (
          <View key={j} style={{ flex: 1 }}>
            {image(b.imageId as number, b.caption, 360)}
          </View>
        ))}
        {r.length === 1 && <View style={{ flex: 1 }} />}
      </View>
    ) : (
      block(r, f.body.indexOf(r))
    ),
  );
  const extras = f.extraImages.map((e) => <View key={e.imageId}>{image(e.imageId, e.caption, 260)}</View>);

  return (
    <>
      <ScrollView ref={scroll} key={f.id} contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
        <View style={{ gap: 4 }}>
          <Text accessibilityRole="header" style={reading.title}>{title}</Text>
          {f.subtitle ? <Text style={styles.meta}>{f.subtitle}</Text> : null}
          {f.tag ? <Badge label={f.tag.label} tone={f.tag.tone} style={styles.tag} /> : null}
          {options.cardSection !== false && (
            <Text style={[styles.meta, { color: accent.accentText }]}>
              {section}
              {ruleRef ? ` · ${ruleRef}` : ''}
            </Text>
          )}
        </View>
        {showHero && (
          <Pressable onPress={() => setZoom(f.imageId)} accessibilityLabel={t('theory.zoom')}>
            <DbImage imageId={f.imageId} alt={f.alt} style={{ backgroundColor: 'transparent', alignSelf: 'center' }} />
          </Pressable>
        )}
        {showHero && f.alt && <Text style={styles.meta}>{f.alt}</Text>}
        {content.slice(0, 1)}
        {extras}
        {content.slice(1)}
        {f.body.length === 0 && <Text style={styles.meta}>{t('theory.noText')}</Text>}
      </ScrollView>

      <Modal visible={zoom != null} animationType="fade" onRequestClose={() => setZoom(null)}>
        <View style={{ flex: 1, backgroundColor: colors.bg }}>
          <View style={[styles.modalHead, { paddingTop: insets.top + spacing.md }]}>
            <Text style={[reading.subheading, { flex: 1 }]} numberOfLines={2}>
              {title}
            </Text>
            <Pressable onPress={() => setZoom(null)} hitSlop={12} accessibilityLabel={t('theory.close')}>
              <Text style={{ color: colors.text, fontSize: 26 }}>✕</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: spacing.sm }}>
            <DbImage imageId={zoom} alt={f.alt} maxHeight={100000} />
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  matrixRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  axis: { flex: 1, textAlign: 'center', color: colors.textDim, fontSize: font.xs },
  cell: { flexGrow: 1, flexBasis: 0, minHeight: 46, justifyContent: 'center', borderWidth: 2, borderRadius: radius.control },
  cellText: { color: colors.text, textAlign: 'center', fontSize: font.sm, fontWeight: '600' },
  swap: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  choice: { flex: 1, minHeight: 48, justifyContent: 'center', padding: spacing.sm, borderWidth: 1, borderRadius: radius.control },
  meta: reading.meta,
  measure: { maxWidth: reading.measure },
  justify: { textAlign: 'justify' },
  section: { borderTopColor: colors.border, borderTopWidth: 1, paddingTop: spacing.xl },
  tag: { alignSelf: 'flex-start', marginTop: 4 },
  step: { flexDirection: 'row', gap: spacing.sm, maxWidth: reading.measure },
  panelTitle: reading.subheading,
  placeholder: { alignItems: 'center', paddingVertical: spacing.xl, backgroundColor: colors.panelAlt },
  footer: { flexDirection: 'row', gap: spacing.sm, padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bg },
  modalHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, borderRadius: radius.card },
});
