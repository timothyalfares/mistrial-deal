import type { CSSProperties } from 'react';
import { spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONTS } from '../theme';

interface RubberStampProps {
  text: string;
  color: string;
  bgColor?: string;
  delayFrames?: number;
  rotate?: number;
  fontSize?: number;
  style?: CSSProperties;
}

export function RubberStamp({
  text,
  color,
  bgColor = 'rgba(11,13,18,0.78)',
  delayFrames = 0,
  rotate = -7,
  fontSize = 54,
  style,
}: RubberStampProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (frame < delayFrames) return null;

  const progress = spring({
    frame: frame - delayFrames,
    fps,
    config: { damping: 12, stiffness: 260, mass: 0.7 },
  });

  const scale = 2.15 - progress * 1.15;
  const opacity = Math.min(1, (frame - delayFrames) / 3);

  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: `${Math.round(fontSize * 0.22)}px ${Math.round(fontSize * 0.5)}px`,
        border: `${Math.max(4, Math.round(fontSize * 0.11))}px solid ${color}`,
        borderRadius: 10,
        backgroundColor: bgColor,
        color,
        fontFamily: FONTS.mono,
        fontWeight: 800,
        fontSize,
        letterSpacing: '0.1em',
        textTransform: 'uppercase',
        transform: `rotate(${rotate}deg) scale(${scale})`,
        opacity,
        boxShadow: `0 18px 44px rgba(0,0,0,0.65), 0 0 28px ${color}45`,
        whiteSpace: 'nowrap',
        ...style,
      }}
    >
      {text}
    </div>
  );
}
