import type { CSSProperties } from 'react';
import { Img, staticFile } from 'remotion';
import { ARCHETYPE_ACCENT, COLORS, FONTS } from '../theme';

export type TrailerArchetype = keyof typeof ARCHETYPE_ACCENT;

interface TrailerCardProps {
  title: string;
  cost: number;
  role: string;
  archetype: TrailerArchetype;
  image: string;
  effects: string[];
  rarity?: 'RARE' | 'UNCOMMON';
  width?: number;
  imageStyle?: CSSProperties;
  style?: CSSProperties;
}

export function TrailerCard({
  title,
  cost,
  role,
  archetype,
  image,
  effects,
  rarity,
  width = 330,
  imageStyle,
  style,
}: TrailerCardProps) {
  const accent = ARCHETYPE_ACCENT[archetype];
  const archLabel =
    archetype === 'CHAOS_GREMLIN'
      ? 'CHAOS'
      : archetype === 'SANCTION'
        ? 'CURSE'
        : archetype;

  return (
    <div
      style={{
        width,
        borderRadius: 18,
        padding: 9,
        background: '#171412',
        border: `3px solid ${accent}`,
        boxShadow: `0 26px 60px rgba(0,0,0,0.72), 0 0 36px ${accent}40`,
        fontFamily: FONTS.sans,
        ...style,
      }}
    >
      <div
        style={{
          borderRadius: 12,
          overflow: 'hidden',
          background: COLORS.cardStock,
          color: COLORS.cardInk,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Banner */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '10px 12px',
            background: '#171412',
            color: COLORS.textBright,
          }}
        >
          <span
            style={{
              width: 34,
              height: 34,
              borderRadius: '50%',
              background: accent,
              color: '#0b0d12',
              fontFamily: FONTS.mono,
              fontWeight: 800,
              fontSize: 19,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {cost}
          </span>
          <span
            style={{
              fontFamily: FONTS.display,
              fontWeight: 800,
              fontSize: Math.round(width * 0.062),
              lineHeight: 1.1,
              letterSpacing: '-0.02em',
            }}
          >
            {title}
          </span>
        </div>

        {/* Art */}
        <div style={{ position: 'relative', width: '100%', aspectRatio: '4 / 3', overflow: 'hidden' }}>
          <Img
            src={staticFile(image)}
            style={{ width: '100%', height: '100%', objectFit: 'cover', ...imageStyle }}
          />
          {rarity && (
            <span
              style={{
                position: 'absolute',
                top: 8,
                left: 8,
                padding: '3px 8px',
                borderRadius: 4,
                background: rarity === 'RARE' ? COLORS.gold : COLORS.stonewall,
                color: '#0b0d12',
                fontFamily: FONTS.mono,
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: '0.08em',
              }}
            >
              {rarity}
            </span>
          )}
          <span
            style={{
              position: 'absolute',
              top: 8,
              right: 8,
              padding: '3px 8px',
              borderRadius: 4,
              background: 'rgba(11,13,18,0.88)',
              color: COLORS.textBright,
              fontFamily: FONTS.mono,
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
            }}
          >
            {role}
          </span>
        </div>

        {/* Effects */}
        <div
          style={{
            padding: '12px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            background: `linear-gradient(180deg, ${COLORS.cardStock} 0%, ${COLORS.cardStockWarm} 100%)`,
          }}
        >
          {effects.map((fx) => (
            <div
              key={fx}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: Math.round(width * 0.052),
                fontWeight: 700,
                color: COLORS.cardInk,
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: accent,
                  flexShrink: 0,
                }}
              />
              <span>{fx}</span>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '6px 14px',
            borderTop: '1px solid rgba(25,22,18,0.14)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontFamily: FONTS.mono,
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: '0.08em',
            color: '#5a5042',
          }}
        >
          <span>{archLabel}</span>
          <span>MISTRIAL DEAL</span>
        </div>
      </div>
    </div>
  );
}
