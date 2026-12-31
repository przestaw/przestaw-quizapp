export const colors = {
  bg: '#101010',
  panel: '#141414',
  panelAlt: '#161616',
  border: '#ffffff14',
  borderStrong: '#ffffff26',
  text: '#dfdfdf',
  textDim: '#b5b5b5',
  textSubtle: '#8f8f8f',
  success: '#2B8A3E',
  successSoft: '#0F2A17',
  successBorder: '#69DB7C',
  error: '#C92A2A',
  errorSoft: '#2E1214',
  errorBorder: '#FF8787',
  gold: '#F59F00',
  goldSoft: '#2B2108',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };

const control = 7;
export const radius = {
  badge: 4,
  control,
  card: 12,
  // Współśrodkowe narożniki przycisku i otaczającej go karty.
  insetCard: control + spacing.sm + 1,
  pill: 9999,
};

export const font = { xs: 12, sm: 14, md: 16, lg: 20, xl: 26 };

// przestaw-reading.css: 1 rem = 20 dp. RN nie ma ch, przybliżamy szerokość cyfry przez 0,56 em.
const bodySize = 0.85 * 20;
const heading = { color: colors.text, fontWeight: '600' } as const;
export const reading = {
  measure: Math.round(75 * 0.56 * bodySize),
  title: { ...heading, fontSize: 28, lineHeight: 36, letterSpacing: -0.42 },
  heading: { ...heading, fontSize: font.lg, lineHeight: 28, letterSpacing: -0.3 },
  subheading: { ...heading, fontSize: font.md, lineHeight: 22, letterSpacing: -0.24 },
  body: { color: colors.text, fontSize: bodySize, lineHeight: 30 },
  inset: { color: colors.text, fontSize: font.md, lineHeight: 26 },
  meta: { color: colors.textDim, fontSize: font.sm, lineHeight: 21 },
};
