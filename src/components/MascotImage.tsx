import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { useDbImage } from '../db/images';
import { getMascotImageIds } from '../learning';
import { useSettings } from '../lib/settings';

/**
 * Sytuacje, w których aplikacja pokazuje maskotkę. Która grafika (poza) odpowiada sytuacji — decyduje baza
 * (`mascot_situations`); brak grafiki = puste miejsce o tym samym rozmiarze.
 */
export type MascotSituation =
  | 'default' | 'greet' | 'resume' | 'review_due' | 'streak' | 'streak_at_risk' | 'goal_complete' | 'goal_complete_alt' | 'daily_goal'
  | 'exam_intro' | 'score_top' | 'score_good' | 'score_mid' | 'score_low' | 'celebrate' | 'exam_passed' | 'exam_failed';

/** Id grafiki dla sytuacji u wybranej postaci (nieznana postać => pierwsza z bazy; brak sytuacji => `default`). */
function useMascotImageId(situation: MascotSituation): number | null {
  const [ids, setIds] = useState<Record<string, Record<string, number>> | null>(null);
  const { avatar } = useSettings();
  useEffect(() => {
    let alive = true;
    getMascotImageIds()
      .then((m) => alive && setIds(m))
      .catch(() => alive && setIds({}));
    return () => {
      alive = false;
    };
  }, []);
  const bySituation = ids ? ids[avatar] ?? Object.values(ids)[0] : null;
  return bySituation?.[situation] ?? bySituation?.default ?? null;
}

/** Maskotka z content.db; do czasu załadowania (lub gdy brak grafiki) rezerwuje miejsce, żeby układ nie skakał. */
export function MascotImage({ situation = 'default', size = 96 }: { situation?: MascotSituation; size?: number }) {
  const { image } = useDbImage(useMascotImageId(situation));
  if (!image || !('uri' in image)) return <View style={{ width: size, height: size }} />;
  return <Image source={{ uri: image.uri }} style={{ width: size, height: size }} resizeMode="contain" />;
}
