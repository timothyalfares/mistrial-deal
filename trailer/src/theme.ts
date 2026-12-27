export const COLORS = {
  obsidian: '#0b0d12',
  surface: '#13161f',
  surfaceElevated: '#1a1e2a',
  cardStock: '#f1e7d3',
  cardStockWarm: '#e8dac0',
  cardInk: '#191612',
  textBright: '#f5f1e8',
  textSoft: '#b6bccb',
  textDim: '#7b8294',
  verdict: '#20b476',
  crimson: '#e63946',
  gold: '#e8aa24',
  goldBright: '#f6c95e',
  drama: '#f2642a',
  stonewall: '#3b88cc',
  chaos: '#9f55ed',
} as const;

export const FONTS = {
  display: "'Fraunces', Georgia, 'Times New Roman', serif",
  sans: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
} as const;

export const ARCHETYPE_ACCENT = {
  INVESTIGATOR: COLORS.gold,
  SHOWMAN: COLORS.drama,
  STONEWALL: COLORS.stonewall,
  CHAOS_GREMLIN: COLORS.chaos,
  SANCTION: COLORS.crimson,
} as const;

export function shakeOffset(frame: number, hitFrame: number, intensity = 14): { x: number; y: number } {
  const dt = frame - hitFrame;
  if (dt < 0 || dt > 6) return { x: 0, y: 0 };
  const decay = 1 - dt / 7;
  const x = Math.sin(dt * 19.7) * intensity * decay;
  const y = Math.cos(dt * 23.3) * intensity * 0.65 * decay;
  return { x, y };
}
