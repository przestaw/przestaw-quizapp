// Tryb egzaminu — czysta logika (bez expo/react). Parametry egzaminu (liczba pytań, czas, próg) są w bazie per kurs.

export type ExamPick = { questionId: string; moduleId: string };

/** Kwoty na moduły: min. 1 na niepusty moduł (gdy się mieści), reszta proporcjonalnie do wielkości puli (największe reszty). */
export function allocateQuotas(poolSizes: number[], total: number): number[] {
  const sum = poolSizes.reduce((a, b) => a + b, 0);
  const target = Math.min(total, sum);
  const quotas = poolSizes.map(() => 0);
  if (target <= 0) return quotas;

  const nonEmpty = poolSizes.map((n, i) => (n > 0 ? i : -1)).filter((i) => i >= 0);
  let left = target;
  if (target >= nonEmpty.length) {
    for (const i of nonEmpty) quotas[i] = 1;
    left -= nonEmpty.length;
  }
  // Reszta proporcjonalnie do wolnej pojemności, z poprawką na limit puli.
  while (left > 0) {
    const room = poolSizes.map((n, i) => n - quotas[i]);
    const roomSum = room.reduce((a, b) => a + b, 0);
    if (roomSum <= 0) break;
    const raw = room.map((r) => (r * left) / roomSum);
    const floors = raw.map((x, i) => Math.min(Math.floor(x), room[i]));
    floors.forEach((f, i) => (quotas[i] += f));
    left -= floors.reduce((a, b) => a + b, 0);
    if (left <= 0) break;
    const order = raw
      .map((x, i) => ({ i, frac: x - Math.floor(x) }))
      .filter(({ i }) => quotas[i] < poolSizes[i])
      .sort((a, b) => b.frac - a.frac || poolSizes[b.i] - poolSizes[a.i]);
    for (const { i } of order) {
      if (left <= 0) break;
      quotas[i] += 1;
      left -= 1;
    }
  }
  return quotas;
}

/**
 * Losowanie egzaminu rozłożone na moduły (warstwowe): każdy moduł dostaje swoją kwotę, a pytanie z kilku modułów (M:N) trafia
 * do egzaminu najwyżej raz. Gdy duplikaty uniemożliwiają wypełnienie kwoty, braki uzupełniają pozostałe moduły.
 */
export function pickExam(idsByModule: { moduleId: string; ids: string[] }[], total: number, rng: () => number = Math.random): ExamPick[] {
  const pools = idsByModule.map((m) => shuffled(Array.from(new Set(m.ids)), rng));
  const quotas = allocateQuotas(
    pools.map((p) => p.length),
    total,
  );
  const used = new Set<string>();
  const picks: ExamPick[] = [];
  const take = (mi: number, n: number) => {
    let taken = 0;
    for (const id of pools[mi]) {
      if (taken >= n) break;
      if (used.has(id)) continue;
      used.add(id);
      picks.push({ questionId: id, moduleId: idsByModule[mi].moduleId });
      taken++;
    }
    return taken;
  };
  let missing = 0;
  quotas.forEach((q, mi) => (missing += q - take(mi, q)));
  // Uzupełnienie braków po duplikatach: moduły o największej wolnej puli.
  while (missing > 0) {
    const free = pools.map((p) => p.filter((id) => !used.has(id)).length);
    const mi = free.indexOf(Math.max(...free));
    if (mi < 0 || free[mi] === 0) break;
    missing -= take(mi, 1);
  }
  return shuffled(picks, rng);
}

/** Zaliczenie: co najmniej `passPercent`% poprawnych (pusty egzamin nie jest zaliczony). */
export function examPassed(correct: number, total: number, passPercent: number): boolean {
  return total > 0 && correct * 100 >= passPercent * total;
}

function shuffled<T>(arr: T[], rng: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
