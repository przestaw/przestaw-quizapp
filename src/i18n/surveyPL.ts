// Nazwy pól i kolumn polskiego formatu plików są niezależne od języka interfejsu.
export const fieldsPL = {
  parts: 'części', title: 'tytuł', optional: 'nieobowiązkowe', men: 'mężczyzn', ifYes: 'jeśli Tak',
  totalFrom: { 'z pytań': 'items', 'z podskal': 'subscales' } as Record<string, 'items' | 'subscales'>,
};

export const exportPL = {
  columns: { column: 'Kolumna', question: 'Pytanie', values: 'Wartości', text: 'Tekst', number: 'Liczba', checked: '1 = tak, 0 = nie' },
  missing: (label: string, scales: string, count: number) =>
    `${label}: brak wyniku ${scales} (brakuje odpowiedzi do wyniku: ${count})`,
  totalFromSubscales: ' z wyników podskal',
};
