import type { CSSProperties } from 'react';
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { COLORS } from '../theme';

interface CourtroomBgProps {
  tint?: string;
  tintOpacity?: number;
  zoomFrom?: number;
  zoomTo?: number;
  durationFrames?: number;
}

export function CourtroomBg({
  tint = COLORS.gold,
  tintOpacity = 0.08,
  zoomFrom = 1.03,
  zoomTo = 1.1,
  durationFrames = 90,
}: CourtroomBgProps) {
  const frame = useCurrentFrame();
  const scale = interpolate(frame, [0, durationFrames], [zoomFrom, zoomTo], {
    extrapolateRight: 'clamp',
  });

  const bgStyle: CSSProperties = {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    transform: `scale(${scale})`,
    filter: 'brightness(0.42) contrast(1.1) saturate(0.85)',
  };

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.obsidian, overflow: 'hidden' }}>
      <Img src={staticFile('assets/courtroom_bg.jpg')} style={bgStyle} />
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse at 50% 42%, ${tint}${Math.round(tintOpacity * 255)
            .toString(16)
            .padStart(2, '0')} 0%, rgba(11,13,18,0.68) 60%, rgba(11,13,18,0.96) 100%)`,
        }}
      />
      <AbsoluteFill
        style={{
          backgroundImage:
            'radial-gradient(rgba(255,255,255,0.035) 1px, transparent 1px)',
          backgroundSize: '18px 18px',
          opacity: 0.55,
        }}
      />
    </AbsoluteFill>
  );
}
